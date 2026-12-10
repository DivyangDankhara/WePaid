import { describe, expect, it } from "vitest";
import { MAX_AMOUNT_MINOR, currencySymbol, formatMoney, parseMinor, toInputValue, toMinor } from "./money";

describe("toMinor is strict", () => {
  // [input, currency, expected minor units]
  const valid: [string, string, number][] = [
    // INR — plain, Indian and western grouping, symbols either side
    ["1500", "INR", 150000],
    ["1,50,000.50", "INR", 15000050],
    ["12,34,567", "INR", 123456700],
    ["1,00,00,000", "INR", 1000000000],
    ["150,000.50", "INR", 15000050],
    ["₹1,500", "INR", 150000],
    ["₹ 1500.5", "INR", 150050],
    ["Rs. 500", "INR", 50000],
    ["Rs500", "INR", 50000],
    ["rs 500", "INR", 50000],
    ["₨ 20", "INR", 2000],
    ["500 INR", "INR", 50000],
    ["INR 500", "INR", 50000],
    ["\t 99 \n", "INR", 9900],
    ["5.", "INR", 500],
    ["007", "INR", 700],
    ["12,50", "INR", 1250], // decimal comma
    // USD
    ["$1,234.56", "USD", 123456],
    ["US$ 20", "USD", 2000],
    ["20 USD", "USD", 2000],
    ["1,000,000", "USD", 100000000],
    ["0.99", "USD", 99],
    // EUR — decimal comma, trailing symbol (with the no-break space de-DE uses)
    ["12,50", "EUR", 1250],
    ["12,5", "EUR", 1250],
    ["12,50 €", "EUR", 1250],
    ["12,50 €", "EUR", 1250],
    ["€12.50", "EUR", 1250],
    ["1,234", "EUR", 123400], // three digits after a comma is always grouping
    ["EUR 3", "EUR", 300],
    // JPY — no minor unit
    ["1500", "JPY", 1500],
    ["¥1,500", "JPY", 1500],
    ["1500円", "JPY", 1500],
    ["￥ 2,000", "JPY", 2000],
    ["JPY 7", "JPY", 7],
  ];
  it.each(valid)("%j (%s) → %d", (input, currency, minor) => {
    expect(toMinor(input, currency)).toBe(minor);
  });

  // [input, currency, why]
  const invalid: [string, string, string][] = [
    ["1e3", "INR", "format"],
    ["1E3", "USD", "format"],
    ["5e2", "INR", "format"],
    ["0x10", "INR", "format"],
    ["12abc34", "INR", "format"],
    ["10/2", "INR", "format"],
    ["100 200", "INR", "format"],
    ["1 000", "EUR", "format"],
    ["1_000", "USD", "format"],
    ["1.2.3", "INR", "format"],
    ["1,2,3", "INR", "format"],
    ["1,000,00", "INR", "format"],
    ["1,5,000", "INR", "format"],
    ["123,45,678", "INR", "format"],
    ["1,234,56", "EUR", "format"], // only a single comma can be a decimal comma
    ["1.234,56", "USD", "format"], // dotted grouping only where the currency is written that way
    ["12,50.5", "EUR", "format"],
    ["12,", "INR", "format"],
    [",50", "EUR", "format"],
    ["--5", "INR", "format"],
    ["+5", "INR", "format"],
    ["5-", "INR", "format"],
    [".", "INR", "format"],
    ["₹", "INR", "format"],
    ["Rs.", "INR", "format"],
    ["₹500 INR", "INR", "format"], // one mark only
    ["₹5₹", "INR", "format"],
    ["５００", "INR", "format"], // full-width digits
    ["١٢٣", "INR", "format"], // Arabic-Indic digits
    ["1​000", "INR", "format"], // zero-width space
    ["1.5k", "INR", "format"],
    ["NaN", "USD", "format"],
    ["Infinity", "USD", "format"],
    ["-5", "INR", "negative"],
    ["₹ -1,200", "INR", "negative"],
    ["−3", "USD", "negative"],
    ["-€3", "EUR", "negative"],
    ["", "INR", "empty"],
    ["   ", "INR", "empty"],
    ["1.234", "INR", "precision"],
    ["150000.567", "USD", "precision"],
    ["12,5", "JPY", "precision"],
    ["1500.5", "JPY", "precision"],
    ["1500.00", "JPY", "precision"],
    ["4111 1111 1111 1111", "INR", "format"], // a pasted card number
    ["4111111111111111", "INR", "tooLarge"],
    ["90071992547410", "INR", "tooLarge"],
    ["99999999999999999999999999", "USD", "tooLarge"],
    ["1,00,00,00,000.01", "INR", "tooLarge"],
    ["100000000001", "JPY", "tooLarge"],
  ];
  it.each(invalid)("%j (%s) is rejected as %s", (input, currency, problem) => {
    expect(toMinor(input, currency)).toBeNull();
    expect(parseMinor(input, currency)).toEqual({ ok: false, problem });
  });

  it("accepts exactly the cap and nothing above it", () => {
    expect(toMinor("1,00,00,00,000", "INR")).toBe(MAX_AMOUNT_MINOR);
    expect(toMinor("1,000,000,000.00", "USD")).toBe(MAX_AMOUNT_MINOR);
    expect(toMinor("100,000,000,000", "JPY")).toBe(MAX_AMOUNT_MINOR);
    expect(toMinor("1000000000.01", "USD")).toBeNull();
  });
});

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

describe("parseMinor on hostile input", () => {
  it("rejects very long input quickly instead of scanning it", () => {
    for (const input of ["1" + " ".repeat(100_000) + "1", " ".repeat(100_000) + "₹", "1".repeat(100_000)]) {
      const start = performance.now();
      expect(parseMinor(input).ok).toBe(false);
      expect(performance.now() - start).toBeLessThan(50);
    }
  });

  it("still strips a trailing mark after spaces", () => {
    expect(parseMinor("12,50  €", "EUR")).toEqual({ ok: true, minor: 1250 });
    expect(parseMinor("1500 Rs.")).toEqual({ ok: true, minor: 150000 });
    expect(parseMinor("1500₹")).toEqual({ ok: true, minor: 150000 });
  });
});

describe("amounts written the ledger's way, and only in its currency", () => {
  it("takes euros as they are shown: 1.234,56 and 45.000", () => {
    expect(parseMinor("1.234,56", "EUR")).toEqual({ ok: true, minor: 123456 });
    expect(parseMinor("1.234,56 €", "EUR")).toEqual({ ok: true, minor: 123456 });
    expect(parseMinor("45.000", "EUR")).toEqual({ ok: true, minor: 4500000 });
    expect(parseMinor("12,", "EUR")).toEqual({ ok: true, minor: 1200 });
    // The international way still works where it is unambiguous.
    expect(parseMinor("12.50", "EUR")).toEqual({ ok: true, minor: 1250 });
    // Round trip: anything WePaid prints in euros can be typed back in.
    for (const minor of [1, 99, 123456, 4500000, 66229417579]) expect(toMinor(formatMoney(minor, "EUR", { trimZeros: false }), "EUR")).toBe(minor);
  });

  it("refuses another currency's sign instead of relabelling it", () => {
    expect(parseMinor("$20", "INR")).toEqual({ ok: false, problem: "currency" });
    expect(parseMinor("€12", "USD")).toEqual({ ok: false, problem: "currency" });
    expect(parseMinor("1500円", "USD")).toEqual({ ok: false, problem: "currency" });
    expect(parseMinor("JPY 7", "EUR")).toEqual({ ok: false, problem: "currency" });
    expect(parseMinor("$20", "AUD")).toEqual({ ok: true, minor: 2000 }); // "$" is any dollar
    expect(parseMinor("Rs. 500", "INR")).toEqual({ ok: true, minor: 50000 });
    // Before the currency is known (validation), any sign passes; the use case checks it.
    expect(parseMinor("$20").ok).toBe(true);
  });
});

describe("which dollar", () => {
  it("never prints another dollar as a bare $", () => {
    expect(formatMoney(150000, "USD")).toBe("$1,500");
    expect(formatMoney(150000, "AUD")).toBe("A$1,500");
    expect(formatMoney(150050, "CAD")).toBe("CA$1,500.50");
    expect(formatMoney(150000, "SGD")).toBe("S$1,500");
    expect(currencySymbol("AUD")).toBe("A$");
    // And they still parse back in their own currency.
    expect(toMinor(formatMoney(150050, "CAD", { trimZeros: false }), "CAD")).toBe(150050);
  });
});

describe("rounding and signs", () => {
  it("rounds negatives the same way as positives, and never prints -0", async () => {
    const { formatMoney, roundMinor } = await import("./money");
    expect(roundMinor(250, "INR")).toBe(300);
    expect(roundMinor(-250, "INR")).toBe(-300);
    expect(Object.is(roundMinor(-30, "INR"), -0)).toBe(false);
    expect(formatMoney(-30, "INR", { round: true })).toBe("-₹0.30"); // never rounded away to "₹0"
    expect(formatMoney(5, "USD", { round: true })).toBe("$0.05");
    expect(formatMoney(-0, "INR")).toBe("₹0");
    expect(formatMoney(-250, "INR", { round: true })).toBe("-₹3");
  });
  it("JPY's cap is ¥100bn (1e11 minor units), not the rupee cap seen through yen", async () => {
    const { toMinor, MAX_AMOUNT_MINOR } = await import("./money");
    expect(toMinor("100,000,000,000", "JPY")).toBe(MAX_AMOUNT_MINOR);
    expect(toMinor("100,000,000,001", "JPY")).toBeNull();
  });
});
