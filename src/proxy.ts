import { NextResponse, type NextRequest } from "next/server";
import { REQUEST_PATH_HEADER } from "@/interface/web/request-path";

/**
 * Runs before routing, for two things the app can't do for itself:
 *
 * - Pages: tell the server components which page is being rendered (REQUEST_PATH_HEADER), so a
 *   signed-out visit to /items/abc goes to /login?next=/items/abc and comes back after sign-in.
 * - /api/v1: a path with broken percent-encoding (`/api/v1/expenses/%E0%A4`) gets the API's JSON
 *   error instead of Next.js's plain-text 400.
 *
 * Nothing here reads the session or the database; authorization stays in the use cases.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    try {
      decodeURIComponent(pathname);
    } catch {
      return NextResponse.json(
        { error: { code: "invalid_url", message: "The URL's percent-encoding is invalid" } },
        { status: 400 },
      );
    }
    return NextResponse.next();
  }

  const headers = new Headers(request.headers);
  headers.set(REQUEST_PATH_HEADER, pathname + search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    // The API under /api/v1 (Better Auth's /api/auth handles its own URLs).
    "/api/v1/:path*",
    // Pages: everything except the rest of /api, Next's assets and files with an extension (icons, sw.js…).
    "/((?!api/|_next/static|_next/image|.*\\.[\\w]+$).*)",
  ],
};
