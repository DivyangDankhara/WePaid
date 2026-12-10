import { describe, expect, it } from "vitest";
import type { MemberWithHousehold } from "@wepaid/core/application/ports/repositories";
import { ledgerHousehold } from "./personal";

const stay = (id: string, joined: string, left: string | null) =>
  ({ id, joinedAt: new Date(joined), leftAt: left ? new Date(left) : null, household: { id: `h-${id}`, timeZone: "Asia/Kolkata", currency: "INR" } }) as unknown as MemberWithHousehold;

describe("ledgerHousehold", () => {
  it("is the household you are in", () => {
    expect(ledgerHousehold([stay("a", "2025-01-01", "2025-06-01"), stay("b", "2025-07-01", null)])?.id).toBe("b");
  });
  it("is the one you left last, even when you first joined it long ago", () => {
    // Joined A in 2024, B in 2025, left B, rejoined and then left A: A is the last one you were in.
    const memberships = [stay("a", "2024-01-01", "2026-08-01"), stay("b", "2025-01-01", "2025-12-01")];
    expect(ledgerHousehold(memberships)?.id).toBe("a");
    expect(ledgerHousehold([...memberships].reverse())?.id).toBe("a");
  });
  it("is none when you were never in one", () => {
    expect(ledgerHousehold([])).toBeNull();
  });
});
