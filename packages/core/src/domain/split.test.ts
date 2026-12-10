import { describe, expect, it } from "vitest";
import { checkShares, remainderOrder, shareOf, splitEqually, splitEquallyBy } from "./split";

describe("splitEqually", () => {
  it("divides evenly when it can", () => {
    expect(splitEqually(90000, 3)).toEqual([30000, 30000, 30000]);
  });

  it("never loses or invents a paisa", () => {
    for (const [total, n] of [
      [100000, 3],
      [1, 2],
      [7, 3],
      [999999, 7],
      [1250, 4],
    ] as const) {
      const parts = splitEqually(total, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("hands the remainder to the front, at most one unit each", () => {
    expect(splitEqually(100000, 3)).toEqual([33334, 33333, 33333]);
    expect(splitEqually(7, 3)).toEqual([3, 2, 2]);
  });

  it("gives a single person the whole amount", () => {
    expect(splitEqually(2500, 1)).toEqual([2500]);
  });

  it("returns nothing for nobody rather than dividing by zero", () => {
    expect(splitEqually(1000, 0)).toEqual([]);
  });

  it("is deterministic across calls", () => {
    expect(splitEqually(100, 7)).toEqual(splitEqually(100, 7));
  });

  it("keys parts by id, preserving order", () => {
    expect(splitEquallyBy(1000, ["a", "b", "c"])).toEqual({ a: 334, b: 333, c: 333 });
  });
});

describe("checkShares", () => {
  const total = 240000;

  it("accepts shares that add to the total", () => {
    expect(checkShares(total, [{ userId: "a", shareMinor: 140000 }, { userId: "b", shareMinor: 100000 }])).toEqual({ ok: true });
  });

  it("reports how far off an under-assignment is", () => {
    const r = checkShares(total, [{ userId: "a", shareMinor: 100000 }, { userId: "b", shareMinor: 100000 }]);
    expect(r).toEqual({ ok: false, reason: "mismatch", difference: -40000 });
  });

  it("reports an over-assignment with a positive difference", () => {
    const r = checkShares(total, [{ userId: "a", shareMinor: 200000 }, { userId: "b", shareMinor: 100000 }]);
    expect(r).toEqual({ ok: false, reason: "mismatch", difference: 60000 });
  });

  it("rejects an empty participant list", () => {
    expect(checkShares(total, [])).toEqual({ ok: false, reason: "empty", difference: -total });
  });

  it("rejects negative shares", () => {
    const r = checkShares(total, [{ userId: "a", shareMinor: 300000 }, { userId: "b", shareMinor: -60000 }]);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.reason).toBe("negative");
  });

  it("allows a zero share — someone present who owes nothing", () => {
    expect(checkShares(total, [{ userId: "a", shareMinor: 240000 }, { userId: "b", shareMinor: 0 }])).toEqual({ ok: true });
  });
});

describe("shareOf", () => {
  const shares = [{ userId: "a", shareMinor: 500 }, { userId: "b", shareMinor: 300 }];
  it("finds a participant's share", () => expect(shareOf(shares, "b")).toBe(300));
  it("treats a non-participant as zero", () => expect(shareOf(shares, "zz")).toBe(0));
});

describe("split edge cases", () => {
  it("mirrors a negative total exactly, with no -0 parts", () => {
    expect(splitEqually(-100, 3)).toEqual([-34, -33, -33]);
    expect(splitEqually(0, 2).map((p) => Object.is(p, -0))).toEqual([false, false]);
  });
  it("refuses a fractional total or count, and duplicate ids", () => {
    expect(() => splitEqually(10.5, 2)).toThrow(RangeError);
    expect(() => splitEqually(10, 1.5)).toThrow(RangeError);
    expect(() => splitEquallyBy(10, ["a", "a"])).toThrow(RangeError);
  });
});

describe("remainderOrder", () => {
  it("puts the payer first and the rest in a fixed order, whatever order they came in", () => {
    expect(remainderOrder(["c", "a", "p", "b"], "p")).toEqual(["p", "a", "b", "c"]);
    expect(remainderOrder(["b", "p", "a", "c"], "p")).toEqual(["p", "a", "b", "c"]);
  });
  it("so re-saving an equal split never moves the odd paisa", () => {
    const first = splitEquallyBy(1000, remainderOrder(["x", "me", "y"], "me"));
    const again = splitEquallyBy(1000, remainderOrder(["y", "x", "me"], "me"));
    expect(again).toEqual(first);
    expect(first.me).toBe(334);
  });
});
