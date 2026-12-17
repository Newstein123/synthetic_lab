import "server-only";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { UnauthorizedError } from "@/lib/errors";
import { createClient, type Db } from "@/lib/supabase/server";

export interface Session {
  db: Db;
  userId: string;
  email: string;
}

async function readSession(): Promise<Session | null> {
  // The Supabase client reads the clock (token expiry); keep that out of prerendering.
  await io();
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { db, userId: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };
}

/** For pages: the signed-in session, or a redirect to /login. */
export async function requireSession(): Promise<Session> {
  const session = await readSession();
  if (!session) redirect("/login");
  return session;
}

/** For route handlers: the signed-in session, or a 401. */
export async function requireApiSession(): Promise<Session> {
  const session = await readSession();
  if (!session) throw new UnauthorizedError("Sign in required");
  return session;
}
