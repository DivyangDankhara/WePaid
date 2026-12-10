import type { ApiErrorBody } from "./types";

/** Where the bearer token lives. Back it with SecureStore / Keychain in the app. */
export interface TokenStore {
  get(): Promise<string | null> | string | null;
  set(token: string | null): Promise<void> | void;
}

/** In-memory store — fine for tests and quick prototypes, not for a shipped app. */
export function memoryTokenStore(initial: string | null = null): TokenStore {
  let token = initial;
  return { get: () => token, set: (t) => void (token = t) };
}

/** Thrown for any non-2xx response. `code` mirrors the server's error codes (docs/api.md). */
export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiClientError";
  }
  get isUnauthenticated() {
    return this.status === 401;
  }
  /** The request never got an answer: offline, DNS, TLS, server down. Safe to retry. */
  get isNetworkError() {
    return this.status === 0;
  }
  get needsHousehold() {
    return this.code === "no_household";
  }
}

export type HttpConfig = {
  /** e.g. "https://wepaid.example.com" (a trailing slash is ignored). */
  baseUrl: string;
  tokens: TokenStore;
  fetch?: typeof fetch;
  /**
   * Give up on a request after this long (ms), as a `network_error`. React Native has no timeout of
   * its own (Android waits forever, iOS until the OS gives up), so a stalled network would otherwise
   * leave the app on its splash screen. Defaults: 10 s for reads, 15 s for writes; 0 turns it off.
   */
  timeoutMs?: { read?: number; write?: number };
};

const DEFAULT_TIMEOUT = { read: 10_000, write: 15_000 };

export type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Skip the Authorization header (sign-in, /meta, /health). */
  anonymous?: boolean;
};

export type HttpResponse<T> = { data: T; headers: Headers };

/**
 * `baseUrl` + `path` + query string, built by hand: React Native's `URL` / `URLSearchParams`
 * are partial (no `searchParams.set`), and this runs there unchanged.
 */
export function buildUrl(baseUrl: string, path: string, query: RequestOptions["query"] = {}) {
  const params = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return `${baseUrl.replace(/\/+$/, "")}${path}${params.length ? `?${params.join("&")}` : ""}`;
}

export function createHttp(config: HttpConfig) {
  const doFetch = config.fetch ?? fetch;

  async function request<T>(path: string, opts: RequestOptions = {}): Promise<HttpResponse<T>> {
    const url = buildUrl(config.baseUrl, path, opts.query);

    const headers: Record<string, string> = { Accept: "application/json" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (!opts.anonymous) {
      const token = await config.tokens.get();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
    const limit = method === "GET" ? (config.timeoutMs?.read ?? DEFAULT_TIMEOUT.read) : (config.timeoutMs?.write ?? DEFAULT_TIMEOUT.write);
    const controller = limit > 0 && typeof AbortController === "function" ? new AbortController() : null;
    let timedOut = false;
    const timer = controller
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, limit)
      : null;
    const offline = (cause: unknown) => {
      const err = new ApiClientError(
        0,
        "network_error",
        timedOut
          ? method === "GET"
            ? "WePaid is taking too long to answer. Check your connection and try again."
            : "WePaid didn't answer in time. Check whether it was saved before trying again."
          : "Can't reach WePaid. Check your connection and try again.",
      );
      (err as Error & { cause?: unknown }).cause = cause;
      return err;
    };

    let res: Response;
    let text: string;
    try {
      res = await doFetch(url, {
        method,
        headers,
        signal: controller?.signal,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        // Bearer token only, never cookies. React Native keeps and replays cookies by default (iOS
        // URLSession, Android OkHttp); a sign-in cookie sent back without an Origin (native apps have
        // none) makes Better Auth refuse the next sign-in or sign-out with 403 MISSING_OR_NULL_ORIGIN.
        credentials: "omit",
      });
      // The body counts towards the limit too: a response can stall halfway.
      text = res.status === 204 ? "" : await res.text();
    } catch (cause) {
      // fetch only rejects when there is no HTTP response at all (React Native: "Network request failed"),
      // or when the timeout above aborted it.
      throw offline(cause);
    } finally {
      if (timer) clearTimeout(timer);
    }

    // Better Auth's bearer plugin hands out / refreshes the token in this header.
    const issued = res.headers.get("set-auth-token");
    if (issued) await config.tokens.set(issued);

    if (res.status === 204) return { data: undefined as T, headers: res.headers };

    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* non-JSON body — handled below */
    }

    if (!res.ok) {
      // /api/v1 errors are { error: { code, message } }; Better Auth's (/api/auth/*) are a bare { code?, message }.
      const body = json as (Partial<ApiErrorBody> & { code?: string; message?: string }) | null;
      const err = body?.error ?? { code: body?.code, message: body?.message, fieldErrors: undefined };
      const code = err.code ?? (res.status === 429 ? "rate_limited" : "http_error");
      throw new ApiClientError(res.status, code, err.message ?? res.statusText, err.fieldErrors);
    }

    // /api/v1 wraps in { data }, /api/auth returns bare objects.
    const payload = json && typeof json === "object" && "data" in (json as object) ? (json as { data: T }).data : (json as T);
    return { data: payload, headers: res.headers };
  }

  return {
    request,
    get: <T>(path: string, query?: RequestOptions["query"], anonymous = false) => request<T>(path, { query, anonymous }),
    post: <T>(path: string, body?: unknown, anonymous = false) => request<T>(path, { method: "POST", body: body ?? {}, anonymous }),
    patch: <T>(path: string, body: unknown) => request<T>(path, { method: "PATCH", body }),
    del: (path: string) => request<void>(path, { method: "DELETE" }),
  };
}

export type Http = ReturnType<typeof createHttp>;
