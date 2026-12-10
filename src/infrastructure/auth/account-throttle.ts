import { sql } from "drizzle-orm";
import { db } from "@/infrastructure/db/client";

/**
 * A rate limit keyed on the *account*, not the client IP: an address can be rotated (on a self-hosted
 * server reached directly, X-Forwarded-For is whatever the client sends), an account name cannot. One
 * atomic upsert in the same `rate_limit` table Better Auth uses, so it holds across instances.
 *
 * Returns true when this attempt is allowed. The window starts at the first attempt and resets once
 * it has passed.
 */
export async function allowAccountAttempt(key: string, { windowMs, max }: { windowMs: number; max: number }): Promise<boolean> {
  const now = Date.now();
  const rows = await db.all<{ count: number }>(sql`
    insert into rate_limit (id, key, count, last_request) values (${crypto.randomUUID()}, ${key}, 1, ${now})
    on conflict(key) do update set
      count = case when ${now} - rate_limit.last_request > ${windowMs} then 1 else rate_limit.count + 1 end,
      last_request = case when ${now} - rate_limit.last_request > ${windowMs} then ${now} else rate_limit.last_request end
    returning count
  `);
  return (rows[0]?.count ?? 1) <= max;
}
