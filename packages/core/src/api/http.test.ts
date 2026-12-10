import { describe, expect, it } from "vitest";
import { ApiClientError, buildUrl, createHttp, memoryTokenStore } from "./http";

/** A fetch that records what it was sent and answers with `respond`. */
function fakeFetch(respond: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    return respond(url, init ?? {});
  }) as typeof fetch;
  return { fn, calls };
}

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { ...init, headers: { "content-type": "application/json", ...init.headers } });

describe("buildUrl", () => {
  it("joins base and path, drops empty query values and encodes the rest", () => {
    expect(buildUrl("https://w.example/", "/api/v1/expenses", { month: "2026-09", q: "petrol & oil", item: undefined, label: "", limit: 0 })).toBe(
      "https://w.example/api/v1/expenses?month=2026-09&q=petrol%20%26%20oil&limit=0",
    );
    expect(buildUrl("https://w.example", "/api/v1/me")).toBe("https://w.example/api/v1/me");
  });
});

describe("createHttp", () => {
  it("sends the bearer token and stores a token the server issues", async () => {
    const tokens = memoryTokenStore("old.sig");
    const { fn, calls } = fakeFetch(() => json({ data: { ok: true } }, { headers: { "set-auth-token": "new.sig" } }));
    const http = createHttp({ baseUrl: "https://w.example", tokens, fetch: fn });
    expect((await http.get("/api/v1/me")).data).toEqual({ ok: true });
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer old.sig");
    expect(await tokens.get()).toBe("new.sig");
  });

  it("never sends or keeps cookies: the bearer token is the only credential", async () => {
    // React Native replays a stored sign-in cookie, with no Origin, and Better Auth then refuses
    // the next sign-in (403 MISSING_OR_NULL_ORIGIN). `omit` switches React Native's cookie jar off.
    const { fn, calls } = fakeFetch(() => json({ data: { ok: true } }));
    const http = createHttp({ baseUrl: "https://w.example", tokens: memoryTokenStore("t.sig"), fetch: fn });
    await http.post("/api/auth/sign-in/email", { email: "a@b.c", password: "x" }, true);
    await http.get("/api/v1/me");
    expect(calls.map((c) => c.init.credentials)).toEqual(["omit", "omit"]);
  });

  it("works with an async token store (SecureStore-style)", async () => {
    let saved: string | null = "t.sig";
    const tokens = { get: async () => saved, set: async (t: string | null) => void (saved = t) };
    const { fn, calls } = fakeFetch(() => json({ data: [] }));
    await createHttp({ baseUrl: "https://w.example", tokens, fetch: fn }).get("/api/v1/items");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer t.sig");
  });

  it("maps both error shapes to ApiClientError", async () => {
    const v1 = fakeFetch(() => json({ error: { code: "validation_error", message: "Check the fields", fieldErrors: { amount: ["Too big"] } } }, { status: 400 }));
    await expect(createHttp({ baseUrl: "https://w.example", tokens: memoryTokenStore(), fetch: v1.fn }).post("/api/v1/expenses", {})).rejects.toMatchObject({
      status: 400,
      code: "validation_error",
      fieldErrors: { amount: ["Too big"] },
    });
    const auth = fakeFetch(() => json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, { status: 401 }));
    const err = await createHttp({ baseUrl: "https://w.example", tokens: memoryTokenStore(), fetch: auth.fn })
      .post("/api/auth/sign-in/email", {}, true)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ status: 401, code: "INVALID_EMAIL_OR_PASSWORD", isUnauthenticated: true, isNetworkError: false });
  });

  it("turns a fetch that never got a response into a network error", async () => {
    const offline = fakeFetch(() => Promise.reject(new TypeError("Network request failed")));
    const err = await createHttp({ baseUrl: "https://w.example", tokens: memoryTokenStore(), fetch: offline.fn })
      .get("/api/v1/me")
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ status: 0, code: "network_error", isNetworkError: true });
    expect((err as Error & { cause?: unknown }).cause).toBeInstanceOf(TypeError);
  });

  it("gives up on a request that never answers, as a network error", async () => {
    const stalled = ((_: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as typeof fetch;
    const http = createHttp({ baseUrl: "https://w.example", tokens: memoryTokenStore(), fetch: stalled, timeoutMs: { read: 20, write: 20 } });
    const read = await http.get("/api/v1/me").catch((e: unknown) => e);
    expect(read).toMatchObject({ status: 0, code: "network_error", isNetworkError: true });
    expect((read as Error).message).toMatch(/taking too long/);
    const write = await http.post("/api/v1/expenses", {}).catch((e: unknown) => e);
    // A write that timed out may still have been saved: the message says to check first.
    expect((write as Error).message).toMatch(/check whether it was saved/i);
  });

  it("returns undefined data for 204", async () => {
    const { fn } = fakeFetch(() => new Response(null, { status: 204 }));
    expect((await createHttp({ baseUrl: "https://w.example", tokens: memoryTokenStore(), fetch: fn }).del("/api/v1/expenses/x")).data).toBeUndefined();
  });
});
