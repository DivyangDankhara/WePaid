/**
 * Migrations against data. A migration that rebuilds a table (SQLite's only way to change a foreign
 * key) drops the old table; if foreign keys were still enforced at that moment, every `cascade`
 * pointing at it would silently delete rows in other tables. So: migrate an older schema, fill it,
 * apply the rest, and check that nothing was lost.
 */
import { cpSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});
vi.mock("server-only", () => ({}));

import { migrate } from "drizzle-orm/libsql/migrator";
import { sql } from "drizzle-orm";
import { configureDatabase, db } from "@/infrastructure/db/client";

const FULL = resolve(process.cwd(), "drizzle");

/** A copy of the migrations folder holding only migrations up to `lastIdx`. */
function migrationsUpTo(lastIdx: number) {
  const dir = mkdtempSync(join(tmpdir(), "wepaid-migrations-"));
  mkdirSync(join(dir, "meta"));
  const journal = JSON.parse(readFileSync(join(FULL, "meta/_journal.json"), "utf8"));
  const entries = journal.entries.filter((e: { idx: number }) => e.idx <= lastIdx);
  for (const e of entries) cpSync(join(FULL, `${e.tag}.sql`), join(dir, `${e.tag}.sql`));
  writeFileSync(join(dir, "meta/_journal.json"), JSON.stringify({ ...journal, entries }));
  return dir;
}

const run = (statement: string) => db.run(sql.raw(statement));
const rows = async (statement: string) => (await db.all(sql.raw(statement))) as Record<string, unknown>[];
const count = async (table: string) => Number((await rows(`select count(*) as n from ${table}`))[0].n);

describe("migrations keep existing data", () => {
  it("rebuilding friend_groups (0008) loses no group, member, shared expense or share", async () => {
    await configureDatabase();
    await migrate(db, { migrationsFolder: migrationsUpTo(7) });
    await run("insert into user (id, name, email, email_verified, created_at, updated_at) values ('u1','A','a@x',0,0,0), ('u2','B','b@x',0,0,0)");
    await run("insert into friend_groups (id, name, emoji, currency, created_by_user_id, created_at) values ('g1','Goa','🏖️','INR','u1',0)");
    await run("insert into friend_group_members (group_id, user_id, joined_at) values ('g1','u1',0), ('g1','u2',0)");
    await run(
      "insert into shared_expenses (id, group_id, paid_by_user_id, amount_minor, currency, date, split_mode, created_by_user_id, created_at, updated_at) values ('e1','g1','u1',1000,'INR','2026-09-01','equal','u1',0,0)",
    );
    await run("insert into shared_expense_shares (expense_id, user_id, share_minor) values ('e1','u1',500), ('e1','u2',500)");
    // A member on the old orange (#eb6834), which 0010 moves to the burnt orange.
    await run("insert into households (id, name, currency, time_zone, invite_code, created_at) values ('h1','Home','INR','Asia/Kolkata','ABCD2345',0)");
    await run("insert into members (id, household_id, user_id, role, display_name, color, joined_at) values ('m1','h1','u1','owner','A','#EB6834',0), ('m2','h1','u2','member','B','#2a78d6',0)");
    const tables = ["friend_groups", "friend_group_members", "shared_expenses", "shared_expense_shares", "members"];
    const before = await Promise.all(tables.map(count));

    await migrate(db, { migrationsFolder: FULL });

    expect(await rows("select id, color from members order by id")).toEqual([
      { id: "m1", color: "#b9480f" },
      { id: "m2", color: "#2a78d6" },
    ]);

    expect(await Promise.all(tables.map(count))).toEqual(before);
    expect(await rows("PRAGMA foreign_key_check")).toEqual([]);
    expect(Number((await rows("PRAGMA foreign_keys"))[0].foreign_keys)).toBe(1);
  });
});
