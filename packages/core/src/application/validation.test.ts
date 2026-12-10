import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import {
  accountNameInput,
  categoryInput,
  changePasswordInput,
  expenseInput,
  householdInput,
  inviteCodeInput,
  itemInput,
  normalizeInviteCode,
  memberSinceInput,
  personalBudgetInput,
  personalExpenseInput,
  profileInput,
  settlementInput,
  sharedExpenseInput,
  signUpInput,
} from "./validation";

/** The first message zod reports for `field`, or undefined when the input is valid. */
function errorFor(schema: z.ZodType, input: unknown, field: string): string | undefined {
  const r = schema.safeParse(input);
  if (r.success) return undefined;
  return r.error.issues.find((i) => i.path[0] === field)?.message;
}

const expense = { itemId: "i1", paidByMemberId: "m1", amount: "100", date: "2026-09-20" };

describe("amount fields", () => {
  it.each(["1500", " 1,500.50 ", "₹1,50,000", "12,50", "$20", "12,50 €", "¥1,500", "1,00,00,00,000"])("accepts %j", (amount) => {
    expect(errorFor(expenseInput, { ...expense, amount }, "amount")).toBeUndefined();
  });

  it.each([
    ["", "Enter an amount"],
    ["1e3", "Use numbers only, like 1,250.50"],
    ["12abc34", "Use numbers only, like 1,250.50"],
    ["10/2", "Use numbers only, like 1,250.50"],
    ["100 200", "Use numbers only, like 1,250.50"],
    ["0", "Enter an amount above zero"],
    ["-5", "Enter an amount above zero"],
  ])("rejects %j with %j", (amount, message) => {
    expect(errorFor(expenseInput, { ...expense, amount }, "amount")).toBe(message);
  });

  // Decimals and the cap depend on the currency (¥ has no decimals, and its cap is 100× the rupee
  // figure), so the schema leaves them to the use case, which parses in the household's currency.
  it.each(["150000.567", "4111111111111111", "90071992547410"])("leaves %j to the currency check", (amount) => {
    expect(errorFor(expenseInput, { ...expense, amount }, "amount")).toBeUndefined();
  });

  it("optional amounts: blank means none, zero and junk are errors", () => {
    const item = { name: "Car", category: "vehicle", emoji: "🚗" };
    for (const purchasePrice of [undefined, null, "", "  ", "5,00,000"]) {
      expect(errorFor(itemInput, { ...item, purchasePrice }, "purchasePrice")).toBeUndefined();
    }
    expect(errorFor(itemInput, { ...item, purchasePrice: "5e5" }, "purchasePrice")).toBe("Use numbers only, like 1,250.50");
    expect(errorFor(itemInput, { ...item, purchasePrice: "99999999999999" }, "purchasePrice")).toBeUndefined(); // the cap is the use case's
    expect(errorFor(categoryInput, { name: "Food", emoji: "🍽️", monthlyBudget: "0" }, "monthlyBudget")).toBe(
      "Enter an amount above zero, or leave it blank",
    );
    expect(errorFor(personalBudgetInput, { monthlyBudget: "30,000", currency: "INR" }, "monthlyBudget")).toBeUndefined();
    expect(errorFor(personalBudgetInput, { monthlyBudget: "-1", currency: "INR" }, "monthlyBudget")).toBe(
      "Enter an amount above zero",
    );
  });
});

describe("date fields", () => {
  // Pin "today" to 23 Sep 2026, 10:00 local, so tomorrow is 2026-09-24.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 23, 10, 0));
  });
  afterEach(() => vi.useRealTimers());

  const entrySchemas: [string, z.ZodType, Record<string, unknown>][] = [
    ["household expense", expenseInput, expense],
    ["personal expense", personalExpenseInput, { categoryId: "c1", amount: "100" }],
    [
      "shared expense",
      sharedExpenseInput,
      { paidByUserId: "u1", amount: "100", currency: "INR", splitMode: "equal", participants: [{ userId: "u1" }, { userId: "u2" }] },
    ],
    ["settlement", settlementInput, { otherUserId: "u2", direction: "theyPaidMe", amount: "100", currency: "INR" }],
  ];

  describe.each(entrySchemas)("%s", (_name, schema, base) => {
    it.each(["2000-01-01", "2026-09-23", "2026-09-24"])("accepts %s", (date) => {
      expect(errorFor(schema, { ...base, date }, "date")).toBeUndefined();
    });
    it.each([
      ["1999-12-31", "Pick a date in 2000 or later"],
      ["1000-01-01", "Pick a date in 2000 or later"],
      // The schema's bound is loose (UTC's today + 2, the latest any zone allows); the household's
      // own tomorrow is checked in the use case.
      ["2026-09-26", "That date is in the future"],
      ["9999-12-31", "That date is in the future"],
      ["2026-02-30", "Enter a valid date"],
      ["23-09-2026", "Enter a valid date"],
      ["", "Enter a valid date"],
    ])("rejects %s with %j", (date, message) => {
      expect(errorFor(schema, { ...base, date }, "date")).toBe(message);
    });
  });

  it("moves the upper bound with the clock, not module load", () => {
    expect(errorFor(expenseInput, { ...expense, date: "2026-09-26" }, "date")).toBe("That date is in the future");
    vi.setSystemTime(new Date(2026, 8, 24, 9, 0));
    expect(errorFor(expenseInput, { ...expense, date: "2026-09-26" }, "date")).toBeUndefined();
  });

  it("member since uses the expense-date window", () => {
    for (const memberSince of ["2000-01-01", "2025-06-01", "2026-09-24"]) {
      expect(errorFor(memberSinceInput, { memberSince }, "memberSince")).toBeUndefined();
    }
    expect(errorFor(memberSinceInput, { memberSince: "1999-12-31" }, "memberSince")).toBe("Pick a date in 2000 or later");
    expect(errorFor(memberSinceInput, { memberSince: "2026-09-26" }, "memberSince")).toBe("That date is in the future");
    expect(errorFor(memberSinceInput, { memberSince: "2026-02-30" }, "memberSince")).toBe("Enter a valid date");
    expect(errorFor(memberSinceInput, {}, "memberSince")).toBeDefined();
  });

  it("purchase dates go back to 1950 and are optional", () => {
    const item = { name: "Car", category: "vehicle", emoji: "🚗" };
    for (const purchaseDate of [undefined, null, "", "1950-01-01", "1987-06-15", "2026-09-24"]) {
      expect(errorFor(itemInput, { ...item, purchaseDate }, "purchaseDate")).toBeUndefined();
    }
    expect(errorFor(itemInput, { ...item, purchaseDate: "1949-12-31" }, "purchaseDate")).toBe("Pick a date in 1950 or later");
    expect(errorFor(itemInput, { ...item, purchaseDate: "2027-01-01" }, "purchaseDate")).toBe("That date is in the future");
    expect(errorFor(itemInput, { ...item, purchaseDate: "2026-13-01" }, "purchaseDate")).toBe("Enter a valid date");
  });
});

describe("names and passwords", () => {
  const signUp = { name: "Asha", email: "asha@example.com", password: "correct horse" };

  it("trims names and keeps them to 1–60 characters with friendly messages", () => {
    const ok = signUpInput.safeParse({ ...signUp, name: "  Asha Rao  " });
    expect(ok.success && ok.data.name).toBe("Asha Rao");
    expect(errorFor(signUpInput, { ...signUp, name: "x".repeat(60) }, "name")).toBeUndefined();
    expect(errorFor(signUpInput, { ...signUp, name: "   " }, "name")).toBe("What should we call you?");
    expect(errorFor(signUpInput, { ...signUp, name: "x".repeat(61) }, "name")).toBe("Keep it under 60 characters");
    expect(errorFor(signUpInput, { ...signUp, name: "N".repeat(10_000) }, "name")).toBe("Keep it under 60 characters");

    const profile = { color: "#2a78d6" };
    const trimmed = profileInput.safeParse({ ...profile, displayName: "  Sam  " });
    expect(trimmed.success && trimmed.data.displayName).toBe("Sam");
    expect(errorFor(profileInput, { ...profile, displayName: "x".repeat(60) }, "displayName")).toBeUndefined();
    expect(errorFor(profileInput, { ...profile, displayName: "" }, "displayName")).toBe("Enter a name");
    expect(errorFor(profileInput, { ...profile, displayName: "x".repeat(61) }, "displayName")).toBe("Keep it under 60 characters");
  });

  it.each(["abcdefgh", "correct horse", " pass word 1 ", "x".repeat(128)])("accepts password %j", (password) => {
    expect(errorFor(signUpInput, { ...signUp, password }, "password")).toBeUndefined();
  });

  it.each([
    ["", "At least 8 characters"],
    ["short", "At least 8 characters"],
    ["        ", "At least 8 characters, not counting spaces"],
    ["\t\t\t\t\n\n\n\n", "At least 8 characters, not counting spaces"],
    ["a b c d e f g", "At least 8 characters, not counting spaces"],
    ["x".repeat(129), "Keep it under 128 characters"],
  ])("rejects password %j with %j", (password, message) => {
    expect(errorFor(signUpInput, { ...signUp, password }, "password")).toBe(message);
  });
});

describe("account forms", () => {
  it("renames with the same name rules", () => {
    const ok = accountNameInput.safeParse({ name: "  Asha  " });
    expect(ok.success && ok.data.name).toBe("Asha");
    expect(errorFor(accountNameInput, { name: " " }, "name")).toBe("Enter a name");
    expect(errorFor(accountNameInput, { name: "x".repeat(61) }, "name")).toBe("Keep it under 60 characters");
  });

  it("changes password with the same password rules and a matching confirmation", () => {
    const base = { currentPassword: "old secret", newPassword: "new secret", confirm: "new secret" };
    expect(changePasswordInput.safeParse(base).success).toBe(true);
    expect(errorFor(changePasswordInput, { ...base, currentPassword: "" }, "currentPassword")).toBe("Enter your current password");
    expect(errorFor(changePasswordInput, { ...base, newPassword: " ".repeat(8), confirm: " ".repeat(8) }, "newPassword")).toBe(
      "At least 8 characters, not counting spaces",
    );
    expect(errorFor(changePasswordInput, { ...base, confirm: "new secreT" }, "confirm")).toBe("Passwords do not match");
  });
});

describe("invite codes", () => {
  it.each([
    ["GB3RUY6Y", "GB3RUY6Y"],
    ["gb3ruy6y", "GB3RUY6Y"],
    [" GB3RUY6Y ", "GB3RUY6Y"],
    ["GB3R UY6Y", "GB3RUY6Y"],
    ["GB3R-UY6Y", "GB3RUY6Y"],
    ["gb3r – uy6y", "GB3RUY6Y"], // en dash with spaces
    ["GB3R\u2014UY6Y", "GB3RUY6Y"], // em dash
    ["GB3R\u2011UY6Y", "GB3RUY6Y"], // non-breaking hyphen
    ["GB3R\u200bUY6Y", "GB3RUY6Y"], // zero-width space
    ["G B 3 R - U Y 6 Y", "GB3RUY6Y"],
    ["\tGB3R\nUY6Y\u00a0", "GB3RUY6Y"],
  ])("normalises %j to %s", (code, expected) => {
    const r = inviteCodeInput.safeParse({ code });
    expect(r.success && r.data.code).toBe(expected);
  });

  it.each([
    ["", "Enter the invite code"],
    [" - ", "Enter the invite code"],
    ["GB3RUY6", "Codes are 8 characters"],
    ["GB3R-UY6", "Codes are 8 characters"],
    ["GB3RUY6YZ", "Codes are 8 characters"],
    ["GB3R.UY6Y", "Codes use only letters and numbers"],
    ["GB3R_UY6Y", "Codes use only letters and numbers"],
    ["ＧＢ３ＲＵＹ６Ｙ", "Codes use only letters and numbers"], // full-width
  ])("rejects %j with %j", (code, message) => {
    expect(errorFor(inviteCodeInput, { code }, "code")).toBe(message);
  });

  it("cleans a code the same way outside the schema (the phone's code boxes use this)", () => {
    expect(normalizeInviteCode(" gb3r–uy6y ")).toBe("GB3RUY6Y");
  });
});

describe("household time zone", () => {
  const household = (timeZone?: string) => householdInput.safeParse({ name: "Home", currency: "INR", timeZone });

  it("stores the current name when a device reports an old one", () => {
    // Chrome and Edge on Windows report India as Asia/Calcutta.
    const r = household("Asia/Calcutta");
    expect(r.success && r.data.timeZone).toBe("Asia/Kolkata");
  });

  it("keeps other zones, leaves it out when not sent, and rejects made-up ones", () => {
    const london = household("Europe/London");
    expect(london.success && london.data.timeZone).toBe("Europe/London");
    const none = household();
    expect(none.success && none.data.timeZone).toBeUndefined();
    expect(errorFor(householdInput, { name: "Home", currency: "INR", timeZone: "Mars/Olympus" }, "timeZone")).toMatch(/real time zone/);
  });
});

describe("amounts the schema leaves to the currency", () => {
  it("lets ¥100bn through the schema; the use case checks it in the household's currency", async () => {
    const { expenseInput } = await import("./validation");
    const base = { itemId: "i", paidByMemberId: "m", date: "2026-09-01" };
    expect(expenseInput.safeParse({ ...base, amount: "100,000,000,000" }).success).toBe(true);
    expect(expenseInput.safeParse({ ...base, amount: "abc" }).success).toBe(false);
    expect(expenseInput.safeParse({ ...base, amount: "0" }).success).toBe(false);
  });
});
