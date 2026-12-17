import { readFile } from "node:fs/promises";
import path from "node:path";
import { config } from "@/lib/config";
import { db } from "@/lib/db";
import { handler, NotFoundError } from "@/lib/http";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/screenshots/[id]">) => {
  const store = await db();
  const shot = await store.get("screenshots", (await ctx.params).id);
  if (!shot) throw new NotFoundError("Screenshot not found");
  const root = path.join(config.dataDir, "screenshots");
  const file = path.resolve(root, shot.storage_path);
  if (!file.startsWith(root + path.sep)) throw new NotFoundError("Screenshot not found");
  const data = await readFile(file).catch(() => null);
  if (!data) throw new NotFoundError("Screenshot file missing");
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" },
  });
});
