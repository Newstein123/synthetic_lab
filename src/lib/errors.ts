export class InputError extends Error {}
export class NotFoundError extends Error {}
export class ConflictError extends Error {}
export class UnauthorizedError extends Error {}
export class LimitError extends Error {}

/** Thrown when no AI provider is configured; API routes map it to 503 + demo-mode messaging. */
export class AiUnavailableError extends Error {
  constructor() {
    super("Gemini is not configured. Set GEMINI_API_KEY on the server to enable AI features.");
  }
}

/** The model returned output that failed validation after all corrective retries. */
export class AiResponseError extends Error {}

/** The AI provider rejected the request or failed (bad request, quota, outage). */
export class AiServiceError extends Error {}
