/**
 * Where to go after signing in: the `?next=` a signed-out visitor was sent to
 * /login with. Only a path on this site is accepted — never "//evil.example",
 * "/\evil.example", "https://…" or "javascript:" — so the parameter can't be
 * used to bounce someone to another site. The auth pages and the API are
 * refused too (no loops, nothing to render).
 */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  const base = "http://next.invalid";
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.origin !== base) return null;
  // Check the path after normalisation too: dot segments can turn "/.//host" into "//host", which a
  // browser reads as another site.
  if (url.pathname.startsWith("//") || url.pathname.includes("\\")) return null;
  if (/^\/(?:login|signup|api)(?:\/|$)/.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}

/** `href` with `?next=` (or `&next=`) appended when there is somewhere to return to. */
export function withNext(href: string, next: string | null | undefined): string {
  if (!next) return href;
  return `${href}${href.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}`;
}
