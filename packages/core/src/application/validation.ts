import { cleanText, isEmoji } from "@wepaid/core/domain/text";
import { z } from "zod";
import { amountProblemMessage } from "@wepaid/core/application/amount";

import {
  CURRENCIES,
  EARLIEST_ENTRY_DATE,
  EARLIEST_PURCHASE_DATE,
  INVITE_CODE_LENGTH,
  ITEM_CATEGORIES,
  SPLIT_MODES,
} from "@wepaid/core/domain/constants";
import { canonicalTimeZone, isValidISODate, isValidMonthKey, isValidTimeZone, latestEntryDateISO } from "@wepaid/core/domain/dates";
import { MAX_AMOUNT_INPUT_LENGTH, parseMinor } from "@wepaid/core/domain/money";

/**
 * What is wrong with a YYYY-MM-DD date, or null. The upper bound is read at
 * validation time (not module load), so a long-running server keeps moving it.
 */
function dateIssue(v: string, earliest: string): string | null {
  if (!isValidISODate(v)) return "Enter a valid date";
  if (v < earliest) return `Pick a date in ${earliest.slice(0, 4)} or later`;
  if (v > latestEntryDateISO()) return "That date is in the future";
  return null;
}

/** When money changed hands: 2000-01-01 … tomorrow. */
const entryDate = z.string().superRefine((v, ctx) => {
  const message = dateIssue(v, EARLIEST_ENTRY_DATE);
  if (message) ctx.addIssue({ code: "custom", message });
});

/**
 * What is wrong with money typed as free text, or null. Checks the format and
 * the cap only: the currency is not known yet, so the use case parses again with
 * `parseAmountOrThrow` in the real currency (e.g. no decimals for JPY).
 */
function amountIssue(v: string, { optional = false } = {}): string | null {
  if (optional && v === "") return null;
  const parsed = parseMinor(v);
  // The cap and the decimals depend on the currency, which isn't known here: "100,000,000,000" is over
  // the cap in rupees but fine in yen. The use case checks both in the real currency.
  if (!parsed.ok && (parsed.problem === "tooLarge" || parsed.problem === "precision")) return null;
  if (!parsed.ok) return amountProblemMessage(parsed.problem);
  if (parsed.minor === 0) return optional ? "Enter an amount above zero, or leave it blank" : amountProblemMessage("zero");
  return null;
}

/** Free-text money as typed; converted to minor units in the use case. */
const amountString = z
  .string()
  .max(MAX_AMOUNT_INPUT_LENGTH, "That doesn't look like an amount")
  .trim()
  .superRefine((v, ctx) => {
    const message = amountIssue(v);
    if (message) ctx.addIssue({ code: "custom", message });
  });

/** Optional money (budgets, purchase prices): blank or missing means "none". */
const optionalAmount = z
  .string()
  .max(MAX_AMOUNT_INPUT_LENGTH, "That doesn't look like an amount")
  .trim()
  .nullish()
  .superRefine((v, ctx) => {
    const message = amountIssue(v ?? "", { optional: true });
    if (message) ctx.addIssue({ code: "custom", message });
  });

/**
 * The length limits, one place: the schemas below and the inputs' `maxLength` (so a field stops at
 * the limit instead of failing on submit). Labels are 60 in every ledger.
 */
export const TEXT_LIMITS = { name: 60, categoryName: 40, label: 60, note: 500, settlementNote: 200 } as const;

/** Text as typed, cleaned first (NFC, no invisible or control characters; see domain/text). */
const text = (opts?: { multiline?: boolean }) => z.string().overwrite((v) => cleanText(v, opts));

/** Optional free text. Empty strings are normalised to null in the action layer. Notes keep line breaks. */
const optionalText = (max: number, opts?: { multiline?: boolean }) => text(opts).trim().max(max, `Keep it under ${max} characters`).nullish();

/** An icon: one emoji, not letters. */
const emojiField = text().trim().min(1, "Pick an emoji").max(16, "Pick a single emoji").refine(isEmoji, "Pick an emoji, not letters");

export const expenseInput = z.object({
  itemId: z.string().min(1, "Pick an item"),
  paidByMemberId: z.string().min(1, "Who paid?"),
  amount: amountString,
  date: entryDate,
  label: optionalText(TEXT_LIMITS.label),
  note: optionalText(TEXT_LIMITS.note, { multiline: true }),
  /**
   * Who the expense was for. Omit (or send every active member) for the normal
   * case — the whole household — which stores no participant rows.
   */
  participantMemberIds: z.array(z.string().min(1).max(64)).max(200, "That is a lot of people").optional(),
});
export type ExpenseInput = z.input<typeof expenseInput>;

export const itemInput = z.object({
  name: text().trim().min(1, "Give it a name").max(60, "Keep it under 60 characters"),
  category: z.enum(ITEM_CATEGORIES),
  emoji: emojiField,
  purchasePrice: optionalAmount,
  purchaseDate: z
    .string()
    .trim()
    .nullish()
    .superRefine((v, ctx) => {
      const message = v ? dateIssue(v, EARLIEST_PURCHASE_DATE) : null;
      if (message) ctx.addIssue({ code: "custom", message });
    }),
  notes: optionalText(TEXT_LIMITS.note, { multiline: true }),
});
export type ItemInput = z.input<typeof itemInput>;

export const currencyCode = z.enum(CURRENCIES.map((c) => c.code) as [string, ...string[]]);

export const householdInput = z.object({
  name: text().trim().min(1, "Name your household").max(60, "Keep it under 60 characters"),
  currency: currencyCode,
  /**
   * IANA zone for "today" and "this month". Optional: on create it defaults to
   * India time (the web form sends the browser's zone); on update, leaving it
   * out keeps the current one.
   */
  // Stored under its current name: "Asia/Calcutta" (what Windows browsers report) becomes "Asia/Kolkata".
  timeZone: z.string().trim().refine(isValidTimeZone, "Pick a real time zone, e.g. Asia/Kolkata").transform(canonicalTimeZone).optional(),
});
export type HouseholdInput = z.input<typeof householdInput>;

/**
 * An invite code as typed or pasted, cleaned the way the server reads it. Codes get pasted from chat:
 * " gb3r uy6y", "GB3R-UY6Y", "GB3R–UY6Y" (a phone's en dash), stray zero-width spaces.
 * Spacing and dashes go, letters are uppercased.
 */
export function normalizeInviteCode(input: string): string {
  return input.replace(/[\s\p{Pd}−​-‍⁠﻿]/gu, "").toUpperCase();
}

export const inviteCodeInput = z.object({
  code: z
    .string()
    .transform(normalizeInviteCode)
    .pipe(
      z
        .string()
        .min(1, "Enter the invite code")
        .regex(/^[A-Z0-9]*$/, "Codes use only letters and numbers")
        .length(INVITE_CODE_LENGTH, `Codes are ${INVITE_CODE_LENGTH} characters`),
    ),
});
export type InviteCodeInput = z.input<typeof inviteCodeInput>;

/** A person's name as housemates and friends see it. */
const personName = (whenEmpty: string) =>
  text().trim().min(1, whenEmpty).max(60, "Keep it under 60 characters");

export const profileInput = z.object({
  displayName: personName("Enter a name"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour"),
});
export type ProfileInput = z.input<typeof profileInput>;

/** Deleting your account: typing your email is the confirmation. */
export const deleteAccountInput = z.object({ confirmEmail: z.string().trim().toLowerCase().max(320) });
export type DeleteAccountInput = z.input<typeof deleteAccountInput>;

/** When a member started sharing the household's costs (owner-editable). Same window as an expense date. */
export const memberSinceInput = z.object({ memberSince: entryDate });
export type MemberSinceInput = z.input<typeof memberSinceInput>;

/** A new password. Spaces are fine inside a passphrase, but eight of them are not a password. */
const newPassword = z
  .string()
  .min(8, "At least 8 characters")
  .refine((v) => v.replace(/\s/g, "").length >= 8, "At least 8 characters, not counting spaces")
  .max(128, "Keep it under 128 characters"); // Better Auth's own limit

export const signUpInput = z.object({
  name: personName("What should we call you?"),
  email: z.email("Enter a valid email"),
  password: newPassword,
});
export type SignUpInput = z.input<typeof signUpInput>;

/** Renaming your account (the name friends see). */
export const accountNameInput = z.object({ name: personName("Enter a name") });
export type AccountNameInput = z.input<typeof accountNameInput>;

export const changePasswordInput = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], error: "Passwords do not match" });
export type ChangePasswordInput = z.input<typeof changePasswordInput>;

export const signInInput = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
export type SignInInput = z.input<typeof signInInput>;

/** Shape every server action returns so forms can handle them uniformly. */
export type { FieldErrors } from "@wepaid/core/application/errors";
import type { FieldErrors } from "@wepaid/core/application/errors";
export type ActionFailure = { ok: false; error: string; fieldErrors?: FieldErrors };
export type ActionResult<T = void> = { ok: true; data: T } | ActionFailure;

// --- Personal spending -----------------------------------------------------------

export const personalExpenseInput = z.object({
  categoryId: z.string().min(1, "Pick a category"),
  amount: amountString,
  date: entryDate,
  label: optionalText(TEXT_LIMITS.label),
  note: optionalText(TEXT_LIMITS.note, { multiline: true }),
});
export type PersonalExpenseInput = z.input<typeof personalExpenseInput>;

export const categoryInput = z.object({
  name: text().trim().min(1, "Give it a name").max(40, "Keep it under 40 characters"),
  emoji: emojiField,
  monthlyBudget: optionalAmount,
});
export type CategoryInput = z.input<typeof categoryInput>;

export const personalBudgetInput = z.object({
  monthlyBudget: optionalAmount,
  currency: currencyCode,
  /** Optional: your device's zone, for "today" when you are in no household. */
  timeZone: z.string().trim().refine(isValidTimeZone, "Pick a real time zone, e.g. Asia/Kolkata").transform(canonicalTimeZone).optional(),
});
export type PersonalBudgetInput = z.input<typeof personalBudgetInput>;

// --- Friends & shared expenses ---------------------------------------------------

export const friendRequestInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
});
export type FriendRequestInput = z.input<typeof friendRequestInput>;

export const groupInput = z.object({
  name: text().trim().min(1, "Give the group a name").max(60, "Keep it under 60 characters"),
  emoji: emojiField,
  currency: currencyCode,
  /** Everyone except you; you are always a member of a group you create. */
  memberIds: z.array(z.string().min(1).max(64)).max(50, "That is a lot of people"),
});
export type GroupInput = z.input<typeof groupInput>;

/**
 * A participant on a shared expense. `amount` is only read when the expense
 * splits by exact amounts; in equal mode the server computes every share so a
 * client can never post shares that do not add up.
 */
export const participantInput = z.object({
  userId: z.string().min(1),
  amount: z.string().max(MAX_AMOUNT_INPUT_LENGTH, "That doesn't look like an amount").trim().nullish(),
});

export const sharedExpenseInput = z.object({
  groupId: z.string().nullish(),
  paidByUserId: z.string().min(1, "Who paid?"),
  amount: amountString,
  currency: currencyCode,
  date: entryDate,
  label: optionalText(TEXT_LIMITS.label),
  note: optionalText(TEXT_LIMITS.note, { multiline: true }),
  splitMode: z.enum(SPLIT_MODES),
  participants: z.array(participantInput).min(2, "Pick at least one other person").max(50, "That is a lot of people"),
});
export type SharedExpenseInput = z.input<typeof sharedExpenseInput>;

export const settlementInput = z.object({
  groupId: z.string().nullish(),
  /** The other party. Direction says whether you are paying or being paid. */
  otherUserId: z.string().min(1, "Who is this with?"),
  direction: z.enum(["theyPaidMe", "iPaidThem"]),
  amount: amountString,
  currency: currencyCode,
  date: entryDate,
  note: optionalText(TEXT_LIMITS.settlementNote, { multiline: true }),
});
export type SettlementInput = z.input<typeof settlementInput>;

/** The amount error messages, for forms that check an amount against their currency before sending. */
export { amountProblemMessage } from "@wepaid/core/application/amount";

// --- Query strings and small bodies (shared by the HTTP API and anything else that lists) ---------

const monthKeyParam = z.string().refine(isValidMonthKey, "Use a month like 2026-09");
/** `?limit=&offset=`, as every list takes them. */
const page = (defaultLimit: number) => ({
  limit: z.coerce.number().int().min(1).max(500).default(defaultLimit),
  offset: z.coerce.number().int().min(0).default(0),
});

export const monthQuery = z.object({ month: monthKeyParam.optional() });
export const expenseListQuery = z.object({
  item: z.string().optional(),
  member: z.string().optional(),
  month: monthKeyParam.optional(),
  year: z.string().regex(/^\d{4}$/, "Use a year like 2026").optional(),
  label: z.string().optional(),
  q: z.string().optional(),
  ...page(100),
});
export const personalExpenseListQuery = z.object({ category: z.string().optional(), month: monthKeyParam.optional(), q: z.string().optional(), ...page(100) });
export const sharedExpenseListQuery = z.object({ group: z.string().optional(), with: z.string().optional(), month: monthKeyParam.optional(), q: z.string().optional(), ...page(100) });
/** A ledger or group view: that many expenses and settlements each. */
export const historyQuery = z.object(page(50));
export const settlementListQuery = z.object({ group: z.string().optional(), with: z.string().optional(), ...page(100) });
export const peopleRangeQuery = z.object({ range: z.enum(["month", "year", "all"]).default("year") });
export const archivedInput = z.object({ archived: z.boolean() });
export const respondInput = z.object({ accept: z.boolean() });
