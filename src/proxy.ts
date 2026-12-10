import { NextResponse, type NextRequest } from "next/server";
import { REQUEST_PATH_HEADER } from "@/interface/web/request-path";

/**
 * Runs before routing, for two things the app can't do for itself:
 *
 * - Pages: tell the server components which page is being rendered (REQUEST_PATH_HEADER), so a
 *   signed-out visit to /items/abc goes to /login?next=/items/abc and comes back after sign-in.
 * - Broken percent-encoding (`/api/v1/expenses/%E0%A4`, `/items/%E0%A4`): the API (v1 and auth)
 *   answers with its JSON error, pages with a plain 400, instead of the 500 Next.js produces itself.
 *   Answering here also means the response carries the security headers from next.config.ts.
 *
 * - The landing page: someone with a session cookie goes straight to /home, so `/` itself can be
 *   a static page (cached, no per-request render). Only the cookie's presence is looked at: /home
 *   checks it properly and sends a stale one to sign-in, and someone without a household on to
 *   onboarding.
 *
 * Nothing here validates the session or reads the database; authorization stays in the use cases.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  let decodable = true;
  try {
    decodeURIComponent(pathname);
  } catch {
    decodable = false;
  }

  if (pathname.startsWith("/api/")) {
    if (!decodable) {
      return NextResponse.json({ error: { code: "invalid_url", message: "The URL's percent-encoding is invalid" } }, { status: 400 });
    }
    return NextResponse.next();
  }
  if (!decodable) {
    return new NextResponse("Bad request: this address has invalid percent-encoding.", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  // Better Auth's cookie, with the __Secure- prefix it gets over HTTPS.
  if (pathname === "/" && request.cookies.getAll().some((c) => c.name.endsWith("better-auth.session_token") && c.value)) {
    return NextResponse.redirect(new URL("/home", request.url));
  }

  const headers = new Headers(request.headers);
  headers.set(REQUEST_PATH_HEADER, pathname + search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    // The API: our /api/v1 and Better Auth's /api/auth.
    "/api/v1/:path*",
    "/api/auth/:path*",
    // Pages: everything except the rest of /api, Next's assets and files with an extension (icons, sw.js…).
    "/((?!api/|_next/static|_next/image|.*\\.[\\w]+$).*)",
  ],
};
