import "server-only";
import type { Session } from "@/lib/auth";
import { must } from "@/lib/db/util";
import { ConflictError, InputError, LimitError } from "@/lib/errors";
import type { Db } from "@/lib/supabase/server";

export const STIMULI_BUCKET = "stimuli";
export const MAX_STIMULI = 6;
export const MAX_STIMULUS_BYTES = 5 * 1024 * 1024;
const SIGNED_URL_TTL = 60 * 60;

export type StimulusMime = "image/png" | "image/jpeg" | "image/webp";

/** Detects the image type from its first bytes; the browser-supplied type is not trusted. */
export function detectImageType(bytes: Uint8Array): StimulusMime | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

const EXT: Record<StimulusMime, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export interface StimulusView {
  id: string;
  caption: string;
  position: number;
  mime_type: string;
  url: string | null;
}

/** Signed, short-lived URLs for private stimulus images, keyed by storage path. */
export async function signedUrls(db: Db, paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  const { data } = await db.storage.from(STIMULI_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL);
  const urls = new Map<string, string>();
  for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  return urls;
}

export async function listStimuli(db: Db, experimentId: string): Promise<StimulusView[]> {
  const rows = must(
    await db.from("experiment_stimuli").select("*").eq("experiment_id", experimentId).order("position").order("created_at"),
    "stimuli",
  );
  const urls = await signedUrls(db, rows.map((r) => r.storage_path));
  return rows.map((r) => ({ id: r.id, caption: r.caption, position: r.position, mime_type: r.mime_type, url: urls.get(r.storage_path) ?? null }));
}

async function assertEditable(db: Db, experimentId: string) {
  const { count } = await db.from("simulation_runs").select("id", { count: "exact", head: true }).eq("experiment_id", experimentId);
  if ((count ?? 0) > 0) throw new ConflictError("This experiment has already been run. Duplicate it to change its screens.");
}

export async function addStimulus({ db, userId }: Session, experimentId: string, file: File, caption: string) {
  must(await db.from("research_experiments").select("id").eq("id", experimentId).single(), "experiment");
  await assertEditable(db, experimentId);
  const { count } = await db.from("experiment_stimuli").select("id", { count: "exact", head: true }).eq("experiment_id", experimentId);
  if ((count ?? 0) >= MAX_STIMULI) throw new LimitError(`An experiment can have at most ${MAX_STIMULI} screens`);
  if (file.size === 0 || file.size > MAX_STIMULUS_BYTES) throw new InputError("Images must be between 1 byte and 5 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectImageType(bytes);
  if (!mime) throw new InputError("Only PNG, JPEG and WebP images are supported");

  const path = `${userId}/${experimentId}/${crypto.randomUUID()}.${EXT[mime]}`;
  const upload = await db.storage.from(STIMULI_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (upload.error) throw new Error(`Upload failed: ${upload.error.message}`);
  const inserted = await db
    .from("experiment_stimuli")
    .insert({ experiment_id: experimentId, caption, storage_path: path, mime_type: mime, size_bytes: bytes.length, position: count ?? 0 })
    .select()
    .single();
  if (inserted.error) {
    await db.storage.from(STIMULI_BUCKET).remove([path]);
    throw new Error(`Could not save the screen: ${inserted.error.message}`);
  }
  return inserted.data;
}

export async function updateStimulusCaption({ db }: Session, experimentId: string, stimulusId: string, caption: string) {
  await assertEditable(db, experimentId);
  return must(
    await db.from("experiment_stimuli").update({ caption }).eq("id", stimulusId).eq("experiment_id", experimentId).select().single(),
    "screen",
  );
}

export async function deleteStimulus({ db }: Session, experimentId: string, stimulusId: string) {
  await assertEditable(db, experimentId);
  const row = must(
    await db.from("experiment_stimuli").delete().eq("id", stimulusId).eq("experiment_id", experimentId).select().single(),
    "screen",
  );
  await db.storage.from(STIMULI_BUCKET).remove([row.storage_path]);
}

/** Copies an experiment's screens to another experiment (used by "Duplicate to edit"). */
export async function copyStimuli({ db, userId }: Session, fromExperimentId: string, toExperimentId: string) {
  const rows = must(await db.from("experiment_stimuli").select("*").eq("experiment_id", fromExperimentId).order("position"), "stimuli");
  for (const r of rows) {
    const path = `${userId}/${toExperimentId}/${crypto.randomUUID()}.${EXT[r.mime_type as StimulusMime]}`;
    const copied = await db.storage.from(STIMULI_BUCKET).copy(r.storage_path, path);
    if (copied.error) continue;
    await db.from("experiment_stimuli").insert({
      experiment_id: toExperimentId,
      caption: r.caption,
      storage_path: path,
      mime_type: r.mime_type,
      size_bytes: r.size_bytes,
      position: r.position,
    });
  }
}

/** Removes stored files for experiments that are about to be deleted (rows cascade, files do not). */
export async function removeStimuliFiles(db: Db, filter: { experimentId?: string; projectId?: string; demoOnly?: boolean }) {
  let q = db.from("experiment_stimuli").select("storage_path, research_experiments!inner(project_id, is_demo)");
  if (filter.experimentId) q = q.eq("experiment_id", filter.experimentId);
  if (filter.projectId) q = q.eq("research_experiments.project_id", filter.projectId);
  if (filter.demoOnly) q = q.eq("research_experiments.is_demo", true);
  const { data } = await q;
  const paths = (data ?? []).map((r) => r.storage_path);
  if (paths.length) await db.storage.from(STIMULI_BUCKET).remove(paths);
}
