/**
 * Runs once when the Next.js server boots. Applying migrations here means
 * `next dev`, `next start` and the Docker image all self-initialise the DB.
 *
 * Not on Vercel: there `npm run vercel-build` migrates once per deploy (see
 * docs/deploy.md), the ./drizzle folder is not bundled into the functions, and
 * every cold start would otherwise pay for the check.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.SKIP_MIGRATIONS === "1" || process.env.VERCEL) return;
  const { runMigrations } = await import("./infrastructure/db/migrate");
  await runMigrations();
}
