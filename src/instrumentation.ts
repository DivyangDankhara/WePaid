/**
 * Runs once when the Next.js server boots. Applying migrations here means
 * `next dev`, `next start` and the Docker image all self-initialise the DB.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.SKIP_MIGRATIONS === "1") return;
  const { runMigrations } = await import("./infrastructure/db/migrate");
  await runMigrations();
}
