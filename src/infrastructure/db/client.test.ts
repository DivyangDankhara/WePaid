/**
 * The database client lets only one interactive transaction run at a time in
 * this process, and makes everything else wait for it instead of failing.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});

import { eq } from "drizzle-orm";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  await runMigrations();
});

describe("db client", () => {
  it("queues a write and a second transaction behind an open transaction", async () => {
    const order: string[] = [];
    const first = db.transaction(async (tx) => {
      await tx.insert(schema.households).values({ name: "First", inviteCode: "FIRST001" });
      await pause(50);
      order.push("first");
    });
    const write = db
      .insert(schema.households)
      .values({ name: "Plain", inviteCode: "PLAIN001" })
      .then(() => order.push("write"));
    const second = db.transaction(async (tx) => {
      await tx.update(schema.households).set({ name: "Second" }).where(eq(schema.households.inviteCode, "FIRST001"));
      order.push("second");
    });
    await Promise.all([first, write, second]);
    expect(order).toEqual(["first", "write", "second"]);
    const rows = await db.select({ name: schema.households.name }).from(schema.households);
    expect(rows.map((r) => r.name).sort()).toEqual(["Plain", "Second"]);
  });

  it("releases the lock when a transaction rolls back", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.insert(schema.households).values({ name: "Doomed", inviteCode: "DOOMED01" });
        throw new Error("nope");
      }),
    ).rejects.toThrow("nope");
    const rows = await db.select().from(schema.households).where(eq(schema.households.inviteCode, "DOOMED01"));
    expect(rows).toEqual([]);
  });
});
