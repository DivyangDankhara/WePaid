import "server-only";

import { sql } from "drizzle-orm";
// The migrations folder sits beside src/, outside every alias: the one path the layer rules can't name.
// eslint-disable-next-line no-restricted-imports
import journal from "../../../drizzle/meta/_journal.json";
import { db } from "./client";

/** The newest migration this build ships (drizzle records its `when` as the applied row's created_at). */
const LATEST_MIGRATION = Math.max(...journal.entries.map((e) => e.when));

export type HealthReport = { ok: boolean; database: boolean; schema: boolean; config: boolean };

/**
 * Ready to serve, not just reachable: the database answers, every migration this build expects has
 * been applied (an empty or half-migrated database used to report ok and then fail every request),
 * and the settings every request needs are present.
 */
export async function checkHealth(): Promise<HealthReport> {
  let database = false;
  let schema = false;
  try {
    const rows = await db.all<{ latest: number | null }>(sql`select max(created_at) as latest from __drizzle_migrations`);
    database = true;
    schema = Number(rows[0]?.latest ?? 0) >= LATEST_MIGRATION;
  } catch (e) {
    console.error("[health]", e);
    // No migrations table: reachable but never migrated.
    database = await db.run(sql`select 1`).then(() => true, () => false);
  }
  // Without the auth secret every page and API call fails, while the server itself looks fine.
  const config = !!process.env.BETTER_AUTH_SECRET;
  return { ok: database && schema && config, database, schema, config };
}

/** Kept for callers that only care whether the database answers. */
export async function checkDatabase(): Promise<boolean> {
  return (await checkHealth()).database;
}
