import "server-only";

import { sql } from "drizzle-orm";
import { db } from "./client";

/** Cheap round-trip to prove the database is reachable. */
export async function checkDatabase(): Promise<boolean> {
  try {
    await db.run(sql`select 1`);
    return true;
  } catch (e) {
    console.error("[health]", e);
    return false;
  }
}
