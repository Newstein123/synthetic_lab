import { InputError } from "@/lib/errors";

/** Reads a multipart upload with a Playwright storage-state JSON "file" (max 1 MB). */
export async function readSessionFile(req: Request) {
  const form = await req.formData().catch(() => {
    throw new InputError("Expected a multipart form with a JSON file");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new InputError("Choose a storage-state JSON file");
  if (file.size > 1024 * 1024) throw new InputError("The file must be 1 MB or smaller");
  try {
    return { fields: form, state: JSON.parse(await file.text()) as unknown };
  } catch {
    throw new InputError("The file is not valid JSON");
  }
}
