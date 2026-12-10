import { drizzleLimits } from "@/infrastructure/repositories/drizzle-limits";

/**
 * A rate limit keyed on the *account*, not the client IP: an address can be rotated (on a self-hosted
 * server reached directly, X-Forwarded-For is whatever the client sends), an account name cannot.
 * One atomic upsert in the same `rate_limit` table Better Auth uses, so it holds across instances.
 *
 * Returns true when this attempt is allowed.
 */
export function allowAccountAttempt(key: string, window: { windowMs: number; max: number }): Promise<boolean> {
  return drizzleLimits.hit(key, window);
}
