import { ConflictError, InputError, NotFoundError } from "@/lib/errors";

interface PgError {
  code?: string;
  message: string;
}

/** Converts a Postgres/PostgREST error into an app error with a safe message. */
export function dbError(error: PgError, what = "record"): Error {
  switch (error.code) {
    case "23505":
      return new ConflictError(`This ${what} already exists`);
    case "23503":
      return new InputError(`The referenced ${what} does not exist or is not yours`);
    case "23514":
    case "22P02":
      return new InputError(`Invalid value for ${what}`);
    case "PGRST116":
      return new NotFoundError(`${what[0].toUpperCase()}${what.slice(1)} not found`);
    default:
      return new Error(`Database error (${error.code ?? "unknown"}): ${error.message}`);
  }
}

/** Returns data or throws a mapped error. */
export function must<R extends { data: unknown; error: PgError | null }>(result: R, what?: string): NonNullable<R["data"]> {
  if (result.error) throw dbError(result.error, what);
  if (result.data === null || result.data === undefined) throw new NotFoundError(`${what ?? "Record"} not found`);
  return result.data as NonNullable<R["data"]>;
}

/** Like must(), but a missing row becomes null instead of an error. */
export function maybe<R extends { data: unknown; error: PgError | null }>(result: R, what?: string): NonNullable<R["data"]> | null {
  if (result.error && result.error.code !== "PGRST116") throw dbError(result.error, what);
  return (result.data ?? null) as NonNullable<R["data"]> | null;
}

/** For pages: a missing (or not-owned) record renders the 404 page instead of an error. */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof NotFoundError || (err instanceof InputError && /Invalid value/.test(err.message))) {
      const { notFound } = await import("next/navigation");
      notFound();
    }
    throw err;
  }
}
