import { requireApiSession } from "@/lib/auth";
import { hasDemoProject, removeDemoData, seedDemo } from "@/lib/demo/seed";
import { ConflictError } from "@/lib/errors";
import { handler, json } from "@/lib/http";

/** Loads the labelled InvoicePro demo project into the signed-in user's workspace. */
export const POST = handler(async () => {
  const session = await requireApiSession();
  if (await hasDemoProject(session)) throw new ConflictError("The demo project is already loaded.");
  const project = await seedDemo(session);
  return json({ project }, 201);
});

/** Removes all demo data (projects marked is_demo and everything under them). */
export const DELETE = handler(async () => {
  const session = await requireApiSession();
  await removeDemoData(session);
  return json({ ok: true });
});
