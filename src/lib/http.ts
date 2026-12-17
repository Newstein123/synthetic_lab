import "server-only";
import { ZodError, z } from "zod";
import {
  AiResponseError,
  AiServiceError,
  AiUnavailableError,
  ConflictError,
  InputError,
  LimitError,
  NotFoundError,
  UnauthorizedError,
} from "@/lib/errors";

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

/**
 * Wraps a route handler and maps known errors to HTTP responses. Unknown errors
 * are logged by type and message only (no request bodies or AI content) and
 * returned to the client as a generic message.
 */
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
      if (err instanceof UnauthorizedError) return json({ error: err.message }, 401);
      if (err instanceof NotFoundError) return json({ error: err.message || "Not found" }, 404);
      if (err instanceof ConflictError) return json({ error: err.message }, 409);
      if (err instanceof LimitError) return json({ error: err.message }, 429);
      if (err instanceof AiUnavailableError) return json({ error: err.message, demo_mode: true }, 503);
      if (err instanceof AiServiceError) {
        console.error("[api] AI service error:", err.message.slice(0, 500));
        return json({ error: "The AI service returned an error. Please try again in a moment." }, 502);
      }
      if (err instanceof AiResponseError) {
        return json({ error: "The AI returned a response that failed validation. Please try again." }, 502);
      }
      console.error("[api]", err instanceof Error ? `${err.name}: ${err.message}` : "unknown error");
      return json({ error: "Something went wrong on the server. Please try again." }, 500);
    }
  };
}
