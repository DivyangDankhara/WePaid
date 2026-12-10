import { sql } from "drizzle-orm";
import type { AttemptLimiter, AttemptWindow } from "@wepaid/core/application/ports/limits";
import { db } from "@/infrastructure/db/client";

/**
 * Attempt counters in the `rate_limit` table Better Auth also uses (keys never collide: ours are
 * prefixed by purpose), so they hold across serverless instances and restarts. A window starts at
 * the first attempt and resets once it has passed.
 */
async function row(key: string) {
  const rows = await db.all<{ count: number; last_request: number }>(sql`select count, last_request from rate_limit where key = ${key}`);
  return rows[0] ?? null;
}

export const drizzleLimits: AttemptLimiter = {
  async blocked(key: string, { windowMs, max }: AttemptWindow) {
    const r = await row(key);
    return !!r && Date.now() - r.last_request <= windowMs && r.count >= max;
  },

  async hit(key: string, { windowMs, max }: AttemptWindow) {
    const now = Date.now();
    const rows = await db.all<{ count: number }>(sql`
      insert into rate_limit (id, key, count, last_request) values (${crypto.randomUUID()}, ${key}, 1, ${now})
      on conflict(key) do update set
        count = case when ${now} - rate_limit.last_request > ${windowMs} then 1 else rate_limit.count + 1 end,
        last_request = case when ${now} - rate_limit.last_request > ${windowMs} then ${now} else rate_limit.last_request end
      returning count
    `);
    return (rows[0]?.count ?? 1) <= max;
  },

  async retryAfterSeconds(key: string, { windowMs }: AttemptWindow) {
    const r = await row(key);
    if (!r) return 0;
    return Math.max(0, Math.ceil((r.last_request + windowMs - Date.now()) / 1000));
  },
};
