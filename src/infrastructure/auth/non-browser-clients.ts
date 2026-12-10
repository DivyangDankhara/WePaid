/**
 * Lets `fetch`-based clients that aren't browsers sign in: Node, Bun and Deno scripts, test runners,
 * `createApi()` running under Node.
 *
 * Why they got 403: sign-in and sign-up have no session yet, so Better Auth guards them against
 * login CSRF with Fetch Metadata (`formCsrfMiddleware`). If a request carries any `Sec-Fetch-*`
 * header, Better Auth treats it as a browser and requires an `Origin` (or `Referer`) from
 * `trustedOrigins`, else `403 MISSING_OR_NULL_ORIGIN`. Node's fetch (undici) implements the Fetch
 * standard's "append `Sec-Fetch-Mode`" step, so every request says `Sec-Fetch-Mode: cors`. But it
 * sends no `Origin` and no `Sec-Fetch-Site`, because it isn't a browser. curl, OkHttp, URLSession
 * and React Native send no `Sec-Fetch-*` at all, so Better Auth already lets them through.
 *
 * Why this is safe: login CSRF needs a victim's *browser*. Browsers attach `Origin` to every
 * non-GET request, even a cross-site form post ("null" when privacy rules hide it). Every browser
 * that sends Fetch Metadata also sends `Sec-Fetch-Site`. So a POST with no `Origin`, no `Referer`,
 * no `Sec-Fetch-Site` and no cookie did not come from a browser. For such requests we drop the
 * stray metadata so Better Auth handles them like curl. Browser requests are passed through
 * untouched and keep the full Origin and Fetch Metadata checks.
 */
const STRAY_METADATA = ["sec-fetch-mode", "sec-fetch-dest", "sec-fetch-user"];

export async function forNonBrowserClients(req: Request): Promise<Request> {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return req;
  const h = req.headers;
  if (h.has("origin") || h.has("referer") || h.has("sec-fetch-site") || h.has("cookie")) return req;
  if (!STRAY_METADATA.some((name) => h.has(name))) return req;
  const headers = new Headers(h);
  for (const name of STRAY_METADATA) headers.delete(name);
  // Rebuilt from its parts, not `new Request(req, …)`: copying the incoming request object throws in
  // the production server ("Cannot read private member #state"), which turned every such sign-in
  // into an empty 500. The body is small (credentials), so reading it here is fine.
  return new Request(req.url, { method: req.method, headers, body: await req.arrayBuffer() });
}
