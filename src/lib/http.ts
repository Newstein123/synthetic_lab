import { ZodError, z } from "zod";
import { AiResponseError, AiUnavailableError } from "@/lib/ai/gemini";
import { ConflictError, InputError, NotFoundError } from "@/lib/errors";

export { ConflictError, InputError, NotFoundError };

export function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export async function readJson(req: Request) {
  try {
    return await req.json();
  } catch {
    throw new InputError("Request body must be valid JSON");
  }
}

/** Wraps a route handler and maps known errors to HTTP responses. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof ZodError) {
        const first = err.issues[0];
        return json(
          { error: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input", details: z.treeifyError(err) },
          400,
        );
      }
      if (err instanceof InputError) return json({ error: err.message }, 400);
      if (err instanceof NotFoundError) return json({ error: err.message || "Not found" }, 404);
      if (err instanceof ConflictError) return json({ error: err.message }, 409);
      if (err instanceof AiUnavailableError) return json({ error: err.message, demo_mode: true }, 503);
      if (err instanceof AiResponseError) return json({ error: err.message }, 502);
      console.error("[api]", err);
      return json({ error: err instanceof Error ? err.message : "Internal error" }, 500);
    }
  };
}
