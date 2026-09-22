import "server-only";

import type { z } from "zod";
import type { MemberContext, UserContext } from "@/application/context";
import { ApiError, noHousehold, unauthorized } from "@/application/errors";
import type { PersonalContext } from "@/application/use-cases/personal";
import { resolveMember, resolvePersonal, resolveUser } from "@/interface/context";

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
    "Access-Control-Expose-Headers": "set-auth-token",
    Vary: "Origin",
  };
}

export function preflight(req: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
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
    return Response.json(
      { error: { code: err.code, message: err.message, ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}) } },
      { status: err.status, headers: corsHeaders(req) },
    );
  }
  console.error("[api] unhandled", err);
  return Response.json({ error: { code: "internal", message: "Something went wrong" } }, { status: 500, headers: corsHeaders(req) });
}

// --- Handlers --------------------------------------------------------------------------------

type Params = Record<string, string>;
type RouteArgs = { params: Promise<Params> };
type Handler<C> = (ctx: C, req: Request, params: Params) => Promise<Response>;

function wrap<C>(resolve: (req: Request) => Promise<C>, handler: Handler<C>) {
  return async (req: Request, args?: RouteArgs): Promise<Response> => {
    try {
      const ctx = await resolve(req);
      const params = args?.params ? await args.params : {};
      return await handler(ctx, req, params);
    } catch (err) {
      return errorResponse(req, err);
    }
  };
}

/** Any signed-in user (onboarding, personal ledger). */
export const withUser = (handler: Handler<UserContext>) =>
  wrap(async (req) => {
    const user = await resolveUser(req.headers);
    if (!user) throw unauthorized();
    return user;
  }, handler);

/** Signed-in user with an active household membership. */
export const withMember = (handler: Handler<MemberContext>) =>
  wrap(async (req) => {
    if (!(await resolveUser(req.headers))) throw unauthorized();
    const member = await resolveMember(req.headers);
    if (!member) throw noHousehold();
    return member;
  }, handler);

/** Signed-in user plus their personal ledger (no household required). */
export const withPersonalCtx = (handler: Handler<PersonalContext>) =>
  wrap(async (req) => {
    const ctx = await resolvePersonal(req.headers);
    if (!ctx) throw unauthorized();
    return ctx;
  }, handler);

// --- Input ---------------------------------------------------------------------------------

/** Body as JSON; an empty or invalid body becomes {} so zod reports the real problem. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    const text = await req.text();
    return text ? JSON.parse(text) : {};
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
