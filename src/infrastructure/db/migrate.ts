import { migrate } from "drizzle-orm/libsql/migrator";
import { resolve } from "node:path";
import { db } from "./client";

/** Applies pending SQL migrations from ./drizzle. Idempotent; safe on every boot. */
export async function runMigrations() {
  await migrate(db, { migrationsFolder: resolve(process.cwd(), "drizzle") });
}
