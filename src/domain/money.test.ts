import { describe, expect, it } from "vitest";
import { formatMoney, toInputValue, toMinor } from "./money";

describe("toMinor", () => {
  it("parses plain integers and decimals", () => {
    expect(toMinor("1500")).toBe(150000);
    expect(toMinor("1500.5")).toBe(150050);
    expect(toMinor("1500.50")).toBe(150050);
    expect(toMinor("0.99")).toBe(99);
    expect(toMinor(".5")).toBe(50);
  });
  it("ignores grouping, symbols and whitespace", () => {
    expect(toMinor(" ₹ 1,50,000 ")).toBe(15000000);
    expect(toMinor("$1,234.56", "USD")).toBe(123456);
  });
  it("rejects junk and over-precision", () => {
    expect(toMinor("")).toBeNull();
    expect(toMinor("abc")).toBeNull();
    expect(toMinor("1.2.3")).toBeNull();
    expect(toMinor("1.234")).toBeNull();
  });
  it("rejects negatives instead of stripping the sign", () => {
    expect(toMinor("-5")).toBeNull();
    expect(toMinor("₹ -1,200")).toBeNull();
    expect(toMinor("−3")).toBeNull();
  });
  it("treats zero as zero (caller decides if that is allowed)", () => {
    expect(toMinor("0")).toBe(0);
    expect(toMinor("0.00")).toBe(0);
  });
  it("handles zero-decimal currencies", () => {
    expect(toMinor("1500", "JPY")).toBe(1500);
    expect(toMinor("1500.5", "JPY")).toBeNull();
  });
  it("never suffers float drift", () => {
    expect(toMinor("0.1")).toBe(10);
    expect(toMinor("0.2")).toBe(20);
    expect(toMinor("1.1")).toBe(110);
    expect(toMinor("4.35")).toBe(435);
  });
});

describe("formatMoney", () => {
  it("formats INR with lakh grouping and trims whole values", () => {
    expect(formatMoney(15000000)).toBe("₹1,50,000");
    expect(formatMoney(150050)).toBe("₹1,500.50");
  });
  it("formats other currencies", () => {
    expect(formatMoney(123456, "USD")).toBe("$1,234.56");
    expect(formatMoney(1500, "JPY")).toMatch(/1,500/);
  });
  it("signs deltas", () => {
    expect(formatMoney(120000, "INR", { signed: true })).toBe("+₹1,200");
    expect(formatMoney(-120000, "INR", { signed: true })).toBe("-₹1,200");
    expect(formatMoney(0, "INR", { signed: true })).toBe("₹0");
  });
  it("compacts for tiles", () => {
    expect(formatMoney(12300000, "INR", { notation: "compact" })).toBe("₹1.2L");
    expect(formatMoney(4500000, "INR", { notation: "compact" })).toBe("₹45K");
  });
});

describe("toInputValue", () => {
  it("round-trips with toMinor", () => {
    for (const s of ["1500", "1500.5", "0.99", "12"]) {
      expect(toInputValue(toMinor(s)!)).toBe(s);
    }
    expect(toInputValue(150050)).toBe("1500.5");
    expect(toInputValue(150000)).toBe("1500");
  });
});
