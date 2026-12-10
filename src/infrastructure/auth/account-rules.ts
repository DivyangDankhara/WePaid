import { APIError, createAuthMiddleware } from "better-auth/api";
import type { z } from "zod";
import { accountNameInput, signUpInput } from "@wepaid/core/application/validation";
import { allowAccountAttempt } from "@/infrastructure/auth/account-throttle";

/**
 * The app's account rules, enforced on Better Auth's own endpoints — the web
 * forms check them too, but /api/auth/* is reachable directly. Same zod
 * schemas as the forms, so the messages match:
 *   name: trimmed, 1–60 characters (stored trimmed)
 *   new password: 8+ characters that aren't all whitespace, at most 128
 *   image: nothing reads it yet, so only null or an https:// URL of at most 2,048 characters (no
 *   `javascript:` waiting for the first avatar, no megabytes sent back on every get-session)
 */
const MAX_IMAGE_URL = 2048;

function checkImage(value: unknown) {
  if (value === undefined || value === null) return;
  let ok = typeof value === "string" && value.length <= MAX_IMAGE_URL;
  if (ok) {
    try {
      ok = new URL(value as string).protocol === "https:";
    } catch {
      ok = false;
    }
  }
  if (!ok) throw APIError.from("BAD_REQUEST", { code: "INVALID_IMAGE", message: `The image must be an https:// address of at most ${MAX_IMAGE_URL} characters` });
}
const signUpName = signUpInput.shape.name;
const accountName = accountNameInput.shape.name;
const newPassword = signUpInput.shape.password;

function check<T extends z.ZodTypeAny>(schema: T, value: unknown, code: string): z.output<T> {
  const r = schema.safeParse(value);
  if (!r.success) throw APIError.from("BAD_REQUEST", { code, message: r.error.issues[0]?.message ?? "Check this field" });
  return r.data;
}

/**
 * Sign-in attempts per account: 20 in 15 minutes, on top of the per-IP limit. A guesser who rotates
 * addresses (or forges X-Forwarded-For on a server reached directly) still gets 20 tries an hour at
 * one account; a person who forgot their password is not stopped.
 */
const SIGN_IN_PER_ACCOUNT = { windowMs: 15 * 60 * 1000, max: 20 };

/** Built with whether rate limits are on (production, or AUTH_RATE_LIMIT=on), like Better Auth's own. */
export const accountRulesFor = (rateLimitEnabled: boolean) =>
  createAuthMiddleware(async (ctx) => {
    if (rateLimitEnabled && ctx.path === "/sign-in/email") {
      const email = (ctx.body as Record<string, unknown> | undefined)?.email;
      if (typeof email === "string" && email.trim()) {
        const allowed = await allowAccountAttempt(`account-sign-in:${email.trim().toLowerCase()}`, SIGN_IN_PER_ACCOUNT);
        if (!allowed) {
          throw APIError.from("TOO_MANY_REQUESTS", {
            code: "TOO_MANY_ATTEMPTS",
            message: "Too many sign-in attempts for this account. Try again in a few minutes.",
          });
        }
      }
    }
    return applyAccountRules(ctx);
  });

/** The rules without the per-account sign-in limit (tests, and anything that builds its own auth). */
export const accountRules = createAuthMiddleware(async (ctx) => applyAccountRules(ctx));

type HookContext = { path: string; body?: unknown };

async function applyAccountRules(ctx: HookContext) {
  const body = ctx.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== "object") return;
  switch (ctx.path) {
    case "/sign-up/email": {
      checkImage(body.image);
      const name = check(signUpName, body.name, "INVALID_NAME");
      check(newPassword, body.password, "INVALID_PASSWORD");
      return { context: { body: { ...body, name } } };
    }
    case "/update-user": {
      checkImage(body.image);
      if (body.name === undefined) return;
      const name = check(accountName, body.name, "INVALID_NAME");
      return { context: { body: { ...body, name } } };
    }
    case "/change-password":
    case "/reset-password":
      check(newPassword, body.newPassword, "INVALID_PASSWORD");
      return;
  }
}
