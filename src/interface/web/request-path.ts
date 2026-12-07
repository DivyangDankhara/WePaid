/**
 * Request header carrying the path of the page being rendered (`/items/abc?x=1`). Server components
 * can't see their own URL, so `src/proxy.ts` sets it on every page request (overwriting whatever a
 * client sent); the sign-in redirect then names it as `?next=`, which /login validates as a
 * same-site path. Its own module, free of server code, so the proxy doesn't load the app.
 */
export const REQUEST_PATH_HEADER = "x-wepaid-path";
