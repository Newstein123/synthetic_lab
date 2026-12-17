import { db } from "@/lib/db";
import { seedDemo } from "@/lib/db/seed";
import { handler, json } from "@/lib/http";
import { deleteProject } from "@/lib/repo/projects";

/** Removes demo-flagged projects (with everything under them) and re-seeds InvoicePro. */
export const POST = handler(async () => {
  const store = await db();
  for (const p of await store.list("projects", { is_demo: true })) await deleteProject(p.id);
  await store.remove("synthetic_users", { is_demo: true });
  await seedDemo(store);
  return json({ ok: true });
});
