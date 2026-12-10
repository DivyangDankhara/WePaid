/**
 * The address people open WePaid at, for absolute links in page metadata (the social preview image).
 * BETTER_AUTH_URL wins; on Vercel without it, the production domain; locally, localhost.
 */
export function publicUrl(): URL {
  const configured =
    process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined);
  try {
    if (configured) return new URL(configured);
  } catch {
    // A malformed value: fall through to the local default rather than failing every page.
  }
  return new URL(`http://localhost:${process.env.PORT ?? 3000}`);
}
