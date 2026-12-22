import type { Messages } from "./messages";

/** Supabase Auth returns English messages; show ours where we know them. */
export function authErrorMessage(t: Messages["auth"], message: string, status?: number) {
  if (status === 429 || /rate limit|security purposes/i.test(message)) return t.rateLimited;
  return t.errors[message] ?? message;
}
