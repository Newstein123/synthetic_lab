import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for saved test sessions. The key comes from SYNTHETICLAB_SESSION_KEY
 * (32 bytes, base64) and exists only on the server and the browser worker.
 * Format: v1.<iv>.<auth tag>.<ciphertext>, each part base64url.
 */

export class SessionKeyMissingError extends Error {
  constructor() {
    super("Saved test logins need SYNTHETICLAB_SESSION_KEY (32 random bytes, base64) on the server and the worker.");
  }
}

function key() {
  const raw = process.env.SYNTHETICLAB_SESSION_KEY;
  if (!raw) throw new SessionKeyMissingError();
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new SessionKeyMissingError();
  return buf;
}

export function sessionKeyConfigured() {
  try {
    key();
    return true;
  } catch {
    return false;
  }
}

export function encryptSession(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptSession(payload: string): string {
  const [version, iv, tag, data] = payload.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unrecognized session format");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
