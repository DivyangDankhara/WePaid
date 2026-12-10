import { z } from "zod";
/** Per-field messages, keyed by input name. Here, not in validation.ts, so errors ↔ validation isn't a cycle. */
export type FieldErrors = Record<string, string[] | undefined>;

/**
 * The one error type the service layer throws. Transports map it:
 *   HTTP  → status + { error: { code, message, fieldErrors } }
 *   Next.js server actions → { ok: false, error, fieldErrors }
 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors?: FieldErrors,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const unauthorized = (message = "Sign in required") => new ApiError(401, "unauthenticated", message);
export const forbidden = (message = "Not allowed") => new ApiError(403, "forbidden", message);
export const noHousehold = () => new ApiError(403, "no_household", "You are not in a household yet");
export const notFound = (what = "Resource") => new ApiError(404, "not_found", `${what} not found`);
export const conflict = (message: string) => new ApiError(409, "conflict", message);
/** Too many attempts: 429, with how long to wait (sent as `X-Retry-After`, in seconds). */
export class RateLimitError extends ApiError {
  constructor(
    message: string,
    public readonly retryAfterSeconds: number,
  ) {
    super(429, "rate_limited", message);
    this.name = "RateLimitError";
  }
}
export const tooManyAttempts = (message: string, retryAfterSeconds: number) => new RateLimitError(message, retryAfterSeconds);
export const badRequest = (message: string, fieldErrors?: FieldErrors) =>
  new ApiError(400, "validation_error", message, fieldErrors);

/** Turn a zod failure into a 400 with per-field messages. */
export function fromZod(err: z.ZodError): ApiError {
  const flat = z.flattenError(err);
  const fieldErrors = flat.fieldErrors as FieldErrors;
  const first = Object.values(fieldErrors).flat().find((m): m is string => typeof m === "string") ?? flat.formErrors[0];
  return badRequest(first ?? "Check the form", fieldErrors);
}

/** Parse with a zod schema or throw a 400. */
export function parseOrThrow<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw fromZod(r.error);
  return r.data;
}
