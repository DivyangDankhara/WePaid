/**
 * Transport conventions of /api/v1 that no single controller owns: JSON for
 * unknown routes and methods, JSON-only bodies, one session lookup per request.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
  process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-1234";
  process.env.BETTER_AUTH_URL = "http://test.local";
  process.env.TRUSTED_ORIGINS = "capacitor://localhost";
});
vi.mock("server-only", () => ({}));

import { runMigrations } from "@/infrastructure/db/migrate";
import { auth } from "@/infrastructure/auth/better-auth";
import { sessionGateway } from "@/infrastructure/container";
import { methodNotAllowed } from "@/interface/http/handlers";
import * as unknown from "@/app/api/v1/[...path]/route";
import * as household from "@/app/api/v1/household/route";
import * as summary from "@/app/api/v1/summary/route";
import * as meSummary from "@/app/api/v1/me/summary/route";
import * as me from "@/app/api/v1/me/route";

type Handler = (req: Request, args?: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;

async function call(handler: Handler, method: string, path: string, init: { headers?: Record<string, string>; body?: string } = {}) {
  const res = await handler(new Request(`http://test.local${path}`, { method, headers: init.headers, body: init.body }), {
    params: Promise.resolve({}),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, contentType: res.headers.get("content-type"), body: text ? JSON.parse(text) : null };
}

let token: string;
const bearer = () => ({ authorization: `Bearer ${token}` });

beforeAll(async () => {
  await runMigrations();
  await auth.api.signUpEmail({ body: { name: "Tara", email: "tara@handlers.test", password: "password-123" } });
  const res = await auth.api.signInEmail({ body: { email: "tara@handlers.test", password: "password-123" }, asResponse: true });
  token = res.headers.get("set-auth-token")!;
});

describe("unknown routes and methods", () => {
  it("answers any method on an unknown /api/v1 path with a JSON 404", async () => {
    for (const [handler, method] of [
      [unknown.GET, "GET"],
      [unknown.POST, "POST"],
      [unknown.PUT, "PUT"],
      [unknown.PATCH, "PATCH"],
      [unknown.DELETE, "DELETE"],
    ] as const) {
      const r = await call(handler, method, "/api/v1/does-not-exist/42");
      expect(r.status).toBe(404);
      expect(r.contentType).toContain("application/json");
      expect(r.body).toEqual({ error: { code: "not_found", message: `No such endpoint: ${method} /api/v1/does-not-exist/42` } });
    }
  });

  it("answers CORS preflight on unknown paths, so a browser client can read the 404", async () => {
    const r = await call(unknown.OPTIONS, "OPTIONS", "/api/v1/nope", { headers: { origin: "capacitor://localhost" } });
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-origin")).toBe("capacitor://localhost");
  });

  it("has a JSON 405 for route files to export under unsupported methods", async () => {
    const r = await call(methodNotAllowed, "PUT", "/api/v1/expenses");
    expect(r.status).toBe(405);
    expect(r.body).toEqual({ error: { code: "method_not_allowed", message: "PUT is not supported on /api/v1/expenses" } });
  });
});

describe("request bodies", () => {
  const create = (headers: Record<string, string>, body: string) => call(household.POST, "POST", "/api/v1/household", { headers: { ...bearer(), ...headers }, body });

  it("refuses a body that isn't sent as JSON with 415", async () => {
    // What an HTML form on another site can send: text/plain with JSON-looking content.
    const form = await create({ "content-type": "text/plain" }, JSON.stringify({ name: "Forged", currency: "INR" }));
    expect(form.status).toBe(415);
    expect(form.body.error.code).toBe("unsupported_media_type");
    const none = await create({}, JSON.stringify({ name: "Forged", currency: "INR" }));
    expect(none.status).toBe(415);
    const urlencoded = await create({ "content-type": "application/x-www-form-urlencoded" }, "name=Forged&currency=INR");
    expect(urlencoded.status).toBe(415);
  });

  it("treats an empty body as {} and reports broken JSON as 400", async () => {
    const empty = await create({}, "");
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("validation_error");
    const broken = await create({ "content-type": "application/json" }, "{name:");
    expect(broken.status).toBe(400);
    expect(broken.body.error.code).toBe("invalid_json");
  });

  it("accepts application/json with parameters", async () => {
    const ok = await create({ "content-type": "application/json; charset=utf-8" }, JSON.stringify({ name: "Tara's", currency: "INR" }));
    expect(ok.status).toBe(201);
  });
});

describe("session resolution", () => {
  it("looks the session up once per request", async () => {
    const spy = vi.spyOn(sessionGateway, "resolveUser");
    try {
      for (const [handler, path] of [
        [summary.GET, "/api/v1/summary"],
        [meSummary.GET, "/api/v1/me/summary"],
        [me.GET, "/api/v1/me"],
      ] as const) {
        spy.mockClear();
        expect((await call(handler, "GET", path, { headers: bearer() })).status).toBe(200);
        expect(spy, path).toHaveBeenCalledTimes(1);
      }
    } finally {
      spy.mockRestore();
    }
  });
});

describe("cross-site writes with the session cookie", () => {
  const cookie = () => ({ cookie: `better-auth.session_token=${encodeURIComponent(token)}` });
  const create = (headers: Record<string, string>) =>
    call(household.POST, "POST", "/api/v1/household", { headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ name: "Home", currency: "INR" }) });

  it("refuses a cookie-authenticated write from another origin, even with no body", async () => {
    const res = await create({ ...cookie(), origin: "http://evil.example" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
    // A body-less form post (what an auto-submitted <form> sends) is refused the same way.
    const bare = await call(household.POST, "POST", "/api/v1/household", {
      headers: { ...cookie(), origin: "http://evil.example", "content-type": "application/x-www-form-urlencoded" },
    });
    expect(bare.status).toBe(403);
    expect((await create({ ...cookie(), "sec-fetch-site": "cross-site" })).status).toBe(403);
  });

  it("accepts the app's own origin, trusted shells, bearer clients and clients that send no Origin", async () => {
    for (const headers of [
      { ...cookie(), origin: "http://test.local" },
      { ...cookie(), origin: "capacitor://localhost" },
      { ...cookie() },
      { ...bearer(), origin: "http://evil.example" },
    ]) {
      expect((await create(headers)).status, JSON.stringify(Object.keys(headers))).not.toBe(403);
    }
  });

  it("never blocks reads", async () => {
    expect((await call(me.GET, "GET", "/api/v1/me", { headers: { ...cookie(), origin: "http://evil.example" } })).status).toBe(200);
  });
});
