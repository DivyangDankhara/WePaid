import { ApiError } from "@wepaid/core/application/errors";
import type { ActionResult } from "@wepaid/core/application/validation";

/**
 * Adapter for Next.js server actions: run a service call and translate an
 * ApiError into the { ok: false } shape the web forms understand. Anything
 * else is a genuine bug and is rethrown. `redirect()` must be called by the
 * caller *after* this returns — it throws, and must not be swallowed here.
 */
export async function toActionResult<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message, fieldErrors: e.fieldErrors };
    throw e;
  }
}
