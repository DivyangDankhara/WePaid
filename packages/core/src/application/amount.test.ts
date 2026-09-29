import { describe, expect, it } from "vitest";
import { ApiError } from "@wepaid/core/application/errors";
import { MAX_AMOUNT_MINOR } from "@wepaid/core/domain/money";
import { parseAmountOrThrow, parseOptionalAmountOrThrow } from "./amount";

/** Run `fn`, expecting a 400; returns { message, field message }. */
function rejection(fn: () => unknown, field = "amount") {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    const err = e as ApiError;
    expect(err.status).toBe(400);
    return { message: err.message, field: err.fieldErrors?.[field]?.[0] };
  }
  throw new Error("expected a rejection");
}

describe("parseAmountOrThrow", () => {
  const valid: [string, string, number][] = [
    ["1,500.50", "INR", 150050],
    ["₹1,50,000", "INR", 15000000],
    ["$20", "USD", 2000],
    ["12,50 €", "EUR", 1250],
    ["¥1,500", "JPY", 1500],
  ];
  it.each(valid)("%j (%s) → %d", (input, currency, minor) => {
    expect(parseAmountOrThrow(input, currency)).toBe(minor);
  });

  // [input, currency, field message]
  const invalid: [string, string, string][] = [
    ["", "INR", "Enter an amount"],
    ["1e3", "INR", "Use numbers only, like 1,250.50"],
    ["12abc34", "USD", "Use numbers only, like 1,250.50"],
    ["100 200", "EUR", "Use numbers only, like 1,250.50"],
    ["-5", "INR", "Enter an amount above zero"],
    ["0", "INR", "Enter an amount above zero"],
    ["0.00", "USD", "Enter an amount above zero"],
    ["1.234", "INR", "Use at most 2 decimal places"],
    ["150000.567", "USD", "Use at most 2 decimal places"],
    ["12,50", "JPY", "JPY amounts have no decimals"],
    ["90071992547410", "INR", "The most you can enter is ₹1,00,00,00,000"],
    ["1000000000.01", "USD", "The most you can enter is $1,000,000,000"],
  ];
  it.each(invalid)("%j (%s) → %s", (input, currency, fieldMessage) => {
    expect(rejection(() => parseAmountOrThrow(input, currency)).field).toBe(fieldMessage);
  });

  it("says 'too large' rather than 'not a number' for over-cap amounts", () => {
    const r = rejection(() => parseAmountOrThrow("4111111111111111", "INR"));
    expect(r.message).toBe("That is more than ₹1,00,00,00,000 — check the amount");
  });

  it("files the error under the given field", () => {
    expect(rejection(() => parseAmountOrThrow("abc", "INR", "monthlyBudget"), "monthlyBudget").field).toBe(
      "Use numbers only, like 1,250.50",
    );
  });

  it("allows zero only when asked", () => {
    expect(parseAmountOrThrow("0", "INR", "amount", { allowZero: true })).toBe(0);
    expect(rejection(() => parseAmountOrThrow("-1", "INR", "amount", { allowZero: true })).field).toBe(
      "Enter an amount above zero",
    );
  });

  it("accepts exactly the cap", () => {
    expect(parseAmountOrThrow("1,00,00,00,000", "INR")).toBe(MAX_AMOUNT_MINOR);
  });
});

describe("parseOptionalAmountOrThrow", () => {
  it("treats blank as no value", () => {
    for (const blank of [null, undefined, "", "   "]) expect(parseOptionalAmountOrThrow(blank, "INR", "price")).toBeNull();
  });
  it("parses in the given currency and rejects junk and zero", () => {
    expect(parseOptionalAmountOrThrow("20000", "JPY", "monthlyBudget")).toBe(20000);
    expect(rejection(() => parseOptionalAmountOrThrow("20000.50", "JPY", "monthlyBudget"), "monthlyBudget").field).toBe(
      "JPY amounts have no decimals",
    );
    expect(rejection(() => parseOptionalAmountOrThrow("1e3", "INR", "price"), "price").field).toBe(
      "Use numbers only, like 1,250.50",
    );
    expect(rejection(() => parseOptionalAmountOrThrow("0", "INR", "price"), "price").field).toBe("Enter an amount above zero");
  });
});
