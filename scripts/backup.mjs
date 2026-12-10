// A consistent copy of a local SQLite database, safe while WePaid is running.
//
//   npm run db:backup [-- /path/to/backup.db]                      (from a checkout)
//   docker compose exec wepaid node scripts/backup.mjs             (inside the container)
//
// Copying wepaid.db by hand is not a backup: with WAL on, recent writes live in wepaid.db-wal until
// a checkpoint, so the copy can miss them or be torn. `VACUUM INTO` writes a complete, compacted
// snapshot through SQLite itself. Plain JavaScript on purpose: the Docker image has no TypeScript
// tooling, only the app's own @libsql/client.
import { createClient } from "@libsql/client";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const url = process.env.DATABASE_URL ?? "file:./data/wepaid.db";
if (!url.startsWith("file:")) {
  console.error("✗ DATABASE_URL is not a local file. Turso keeps its own history: back it up from the Turso dashboard or CLI.");
  process.exit(1);
}
const dbPath = resolve(url.slice("file:".length));
if (!existsSync(dbPath)) {
  console.error(`✗ No database at ${dbPath}.`);
  process.exit(1);
}

const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
const target = resolve(process.argv[2] ?? join(dirname(dbPath), "backups", `wepaid-${stamp}.db`));
if (existsSync(target)) {
  console.error(`✗ ${target} already exists; pick another name.`);
  process.exit(1);
}
mkdirSync(dirname(target), { recursive: true });

const client = createClient({ url: `file:${dbPath}` });
try {
  await client.execute("PRAGMA busy_timeout=5000");
  await client.execute({ sql: "VACUUM INTO ?", args: [target] });
  console.log(`✓ Backed up to ${target}`);
} catch (error) {
  console.error(`✗ Backup failed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  client.close();
}
