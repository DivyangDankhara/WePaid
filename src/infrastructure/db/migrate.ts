import { migrate } from "drizzle-orm/libsql/migrator";
import { resolve } from "node:path";
import { configureDatabase, db } from "./client";

/**
 * Sets the database pragmas (WAL, busy timeout), then applies pending SQL migrations from ./drizzle.
 * Idempotent; safe on every boot.
 *
 * Several instances booting at once can race: drizzle reads the last applied migration before
 * applying the rest, so the loser tries to create what the winner just created. A failed attempt is
 * retried after a pause, by when the winner has finished and there is nothing left to do.
 */
export async function runMigrations({ attempts = 3, pauseMs = 1500 }: { attempts?: number; pauseMs?: number } = {}) {
  await configureDatabase();
  for (let attempt = 1; ; attempt++) {
    try {
      await migrate(db, { migrationsFolder: resolve(process.cwd(), "drizzle") });
      return;
    } catch (error) {
      if (attempt >= attempts) throw error;
      console.warn(`[migrate] attempt ${attempt} failed, retrying (another instance may be migrating)`, error);
      await new Promise((r) => setTimeout(r, pauseMs * attempt));
    }
  }
}
