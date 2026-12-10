import { headers } from "next/headers";

/**
 * Where a form was opened from, so saving goes back there instead of always to Home: the page the
 * browser names in Referer, if it is on this site and one of `allowed`; otherwise `fallback`.
 */
export async function openerPath(allowed: string[], fallback: string): Promise<string> {
  const h = await headers();
  try {
    const referer = new URL(h.get("referer") ?? "");
    if (referer.host !== h.get("host")) return fallback;
    return allowed.includes(referer.pathname) ? referer.pathname + referer.search : fallback;
  } catch {
    return fallback;
  }
}
