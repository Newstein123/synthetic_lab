import { requireApiSession } from "@/lib/auth";
import { hasDemoProject, removeDemoData, seedDemo } from "@/lib/demo/seed";
import { seedUsabilityDemo } from "@/lib/demo/usability-demo";
import { config } from "@/lib/config";
import { ConflictError } from "@/lib/errors";
import { handler, json } from "@/lib/http";

/**
 * Loads the labelled demo projects into the signed-in user's workspace: a recorded usability
 * test (opened first), plus the pre-written InvoicePro interview study when interview types are on.
 */
export const POST = handler(async () => {
  const session = await requireApiSession();
  if (await hasDemoProject(session)) throw new ConflictError("The demo projects are already loaded.");
  if (config.researchTypes) await seedDemo(session);
  const project = await seedUsabilityDemo(session);
  return json({ project }, 201);
});

/** Removes all demo data (projects marked is_demo and everything under them). */
export const DELETE = handler(async () => {
  const session = await requireApiSession();
  await removeDemoData(session);
  return json({ ok: true });
});
