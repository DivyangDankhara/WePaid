import { migrate } from "drizzle-orm/libsql/migrator";
import { resolve } from "node:path";
import { configureDatabase, db } from "./client";

/** Sets the database pragmas (WAL, busy timeout), then applies pending SQL migrations from ./drizzle. Idempotent; safe on every boot. */
export async function runMigrations() {
  await configureDatabase();
  await migrate(db, { migrationsFolder: resolve(process.cwd(), "drizzle") });
}
