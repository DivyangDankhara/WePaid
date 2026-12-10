import "server-only";

import type { z } from "zod";
import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import { ApiError, RateLimitError, forbidden, noHousehold, unauthorized } from "@wepaid/core/application/errors";
import type { PersonalContext } from "@wepaid/core/application/use-cases/personal";
import { memberOf, personalOf, resolveUser } from "@/interface/context";

/**
 * JSON API conventions (see docs/api.md). Controllers live in ./controllers;
 * Next.js route files under src/app/api/v1 only re-export them.
 *
 *   success → 2xx  { data: ... }
 *   failure → 4xx/5xx { error: { code, message, fieldErrors? } }
 * Auth: session cookie (web) or `Authorization: Bearer <token>` (native apps).
 */

// --- CORS ----------------------------------------------------------------------------

function allowedOrigins(): Set<string> {
  const list = (process.env.TRUSTED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (process.env.BETTER_AUTH_URL) {
    try {
      list.push(new URL(process.env.BETTER_AUTH_URL).origin);
    } catch {}
  }
  return new Set(list);
}

/** Native apps send no Origin and need no CORS; browsers on other origins must be trusted. */
export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  if (!origin || !allowedOrigins().has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization,Content-Type",
    // Browser code can only read the headers listed here: the bearer token, paging, and rate-limit waits.
    "Access-Control-Expose-Headers": "set-auth-token,X-Has-More,X-Retry-After",
    Vary: "Origin",
  };
}

export function preflight(req: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

/** CORS for a response made elsewhere: Better Auth's /api/auth handler, so browser shells can sign in. */
export function withCors(handler: (req: Request) => Response | Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const res = await handler(req);
    const cors = corsHeaders(req);
    if (Object.keys(cors).length === 0) return res;
    const headers = new Headers(res.headers);
    for (const [name, value] of Object.entries(cors)) headers.set(name, value);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  };
}

// --- Responses --------------------------------------------------------------------------

export function json<T>(req: Request, data: T, init: ResponseInit = {}): Response {
  return Response.json({ data }, { ...init, headers: { ...corsHeaders(req), ...(init.headers ?? {}) } });
}

export function noContent(req: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export function errorResponse(req: Request, err: unknown): Response {
  if (err instanceof ApiError) {
    const retry: Record<string, string> = err instanceof RateLimitError ? { "X-Retry-After": String(err.retryAfterSeconds), "Retry-After": String(err.retryAfterSeconds) } : {};
    return Response.json(
      { error: { code: err.code, message: err.message, ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}) } },
      { status: err.status, headers: { ...corsHeaders(req), ...retry } },
    );
  }
  console.error("[api] unhandled", err);
  return Response.json({ error: { code: "internal", message: "Something went wrong" } }, { status: 500, headers: corsHeaders(req) });
}

// --- Handlers --------------------------------------------------------------------------------

type Params = Record<string, string>;
type RouteArgs = { params: Promise<Params> };
type Handler<C> = (ctx: C, req: Request, params: Params) => Promise<Response>;

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Cross-site request forgery: a page on another site can make the browser send a form POST with the
 * session cookie (SameSite=Lax stops that only across sites, not from a sibling subdomain or another
 * port on localhost). So a cookie-authenticated write must come from WePaid's own origin or a trusted
 * one. Bearer clients (the mobile app, scripts) send no cookie and are not affected, nor are requests
 * with no Origin header at all, which a browser never sends on a cross-origin POST.
 */
function assertTrustedWrite(req: Request) {
  if (SAFE_METHODS.has(req.method)) return;
  if (req.headers.get("authorization")) return;
  if (!/(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=/.test(req.headers.get("cookie") ?? "")) return;
  const origin = req.headers.get("origin");
  if (origin === null) {
    if (req.headers.get("sec-fetch-site") === "cross-site") throw forbidden("Cross-site requests are not accepted");
    return;
  }
  if (origin === new URL(req.url).origin || allowedOrigins().has(origin)) return;
  throw forbidden("Requests from other sites are not accepted");
}

function wrap<C>(resolve: (req: Request) => Promise<C>, handler: Handler<C>) {
  return async (req: Request, args?: RouteArgs): Promise<Response> => {
    try {
      assertTrustedWrite(req);
      const ctx = await resolve(req);
      const params = args?.params ? await args.params : {};
      return await handler(ctx, req, params);
    } catch (err) {
      return errorResponse(req, err);
    }
  };
}

/** The caller, or 401. Each request resolves its session exactly once. */
async function requireUser(req: Request): Promise<UserContext> {
  const user = await resolveUser(req.headers);
  if (!user) throw unauthorized();
  return user;
}

/** Any signed-in user (onboarding, personal ledger). */
export const withUser = (handler: Handler<UserContext>) => wrap(requireUser, handler);

/** Signed-in user with an active household membership. */
export const withMember = (handler: Handler<MemberContext>) =>
  wrap(async (req) => {
    const member = await memberOf(await requireUser(req));
    if (!member) throw noHousehold();
    return member;
  }, handler);

/** Signed-in user plus their personal ledger (no household required). */
export const withPersonalCtx = (handler: Handler<PersonalContext>) => wrap(async (req) => personalOf(await requireUser(req)), handler);

// --- Unknown routes and methods --------------------------------------------------------------

/** Every method of the catch-all route (src/app/api/v1/[...path]): JSON, not Next's HTML 404 page. */
export async function apiNotFound(req: Request): Promise<Response> {
  return errorResponse(req, new ApiError(404, "not_found", `No such endpoint: ${req.method} ${new URL(req.url).pathname}`));
}

/**
 * For a route file to export under the methods it doesn't support, e.g.
 * `export { methodNotAllowed as PUT, methodNotAllowed as DELETE } from "@/interface/http/handlers"`.
 * Without it Next.js answers with an empty 405.
 */
export async function methodNotAllowed(req: Request): Promise<Response> {
  return errorResponse(req, new ApiError(405, "method_not_allowed", `${req.method} is not supported on ${new URL(req.url).pathname}`));
}

// --- Input ---------------------------------------------------------------------------------

/** The largest JSON body any endpoint accepts. */
export const MAX_JSON_BODY_BYTES = 64 * 1024;
const tooLarge = () => new ApiError(413, "payload_too_large", `Request bodies are limited to ${MAX_JSON_BODY_BYTES / 1024} KB`);

/** `application/json` or any `application/*+json`, with or without parameters (charset…). */
const JSON_MEDIA_TYPE = /^application\/(?:[\w.-]+\+)?json\s*(?:;|$)/i;

/**
 * Body as JSON. An empty body becomes {} so zod reports the real problem. A
 * body must be sent as `Content-Type: application/json` (else 415): an HTML
 * form can't set that header, so another site can't post one for a signed-in
 * visitor.
 */
export async function readJson(req: Request): Promise<unknown> {
  // Nothing the API takes comes near this; refuse more before reading it. Content-Length is checked
  // first: the proxy buffers at most proxyClientMaxBodySize (next.config.ts) and cuts the rest off,
  // so a larger body would otherwise arrive truncated and fail as "invalid JSON".
  const declared = Number(req.headers.get("content-length"));
  if (declared > MAX_JSON_BODY_BYTES) throw tooLarge();
  let text: string;
  try {
    text = await req.text();
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must be JSON");
  }
  if (text.length > MAX_JSON_BODY_BYTES) throw tooLarge();
  if (!text.trim()) return {};
  if (!JSON_MEDIA_TYPE.test(req.headers.get("content-type") ?? "")) {
    throw new ApiError(415, "unsupported_media_type", "Send the body as JSON, with Content-Type: application/json");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must be JSON");
  }
}

export function query(req: Request): Record<string, string> {
  return Object.fromEntries(new URL(req.url).searchParams.entries());
}

export function parseQuery<T extends z.ZodTypeAny>(req: Request, schema: T): z.output<T> {
  const r = schema.safeParse(query(req));
  if (!r.success) {
    const first = r.error.issues[0];
    throw new ApiError(400, "validation_error", `${first.path.join(".") || "query"}: ${first.message}`);
  }
  return r.data;
}
