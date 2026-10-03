import "dotenv/config";

/**
 * On Vercel this is the first build step (`npm run vercel-build`). A missing setting fails the deploy
 * here, saying what to set, instead of shipping a site that cannot reach its database or sign anyone in.
 */
function checkVercelSettings() {
  if (!process.env.VERCEL) return;
  const url = process.env.DATABASE_URL ?? "";
  const problems = [
    !url && "DATABASE_URL is not set (the libsql://… URL of the Turso database)",
    url.startsWith("file:") && "DATABASE_URL points at a local file; Vercel discards files, so use the Turso libsql://… URL",
    url.startsWith("libsql://") && !process.env.DATABASE_AUTH_TOKEN && "DATABASE_AUTH_TOKEN is not set (a Turso database token)",
    !process.env.BETTER_AUTH_SECRET && "BETTER_AUTH_SECRET is not set (32+ random characters)",
  ].filter(Boolean);
  if (problems.length === 0) return;
  console.error(
    `✗ Not deploying: ${problems.join("; ")}.\n  Add them in Vercel → Project → Settings → Environment Variables (Production), then redeploy. See docs/deploy.md.`,
  );
  process.exit(1);
}

checkVercelSettings();

// Imported only after the check: opening the database client creates a local file for file: URLs.
(async () => {
  const { databaseUrl } = await import("../src/infrastructure/db/client");
  const { runMigrations } = await import("../src/infrastructure/db/migrate");
  await runMigrations();
  // The URL only, never the token.
  console.log(`✓ migrations applied to ${databaseUrl()}`);
  process.exit(0);
})().catch((err) => {
  console.error("✗ migration failed", err);
  process.exit(1);
});
