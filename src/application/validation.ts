import { z } from "zod";
import { CURRENCIES, INVITE_CODE_LENGTH, ITEM_CATEGORIES } from "@/domain/constants";
import { isValidISODate } from "@/domain/dates";
import { toMinor } from "@/domain/money";

const isoDate = z.string().refine(isValidISODate, "Enter a valid date");

/** Free-text money as typed; converted to minor units in the action. */
const amountString = z
  .string()
  .trim()
  .refine((v) => {
    const m = toMinor(v);
    return m !== null && m > 0;
  }, "Enter an amount above zero");

/** Optional free text. Empty strings are normalised to null in the action layer. */
const optionalText = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`).nullish();

export const expenseInput = z.object({
  itemId: z.string().min(1, "Pick an item"),
  paidByMemberId: z.string().min(1, "Who paid?"),
  amount: amountString,
  date: isoDate,
  label: optionalText(40),
  note: optionalText(500),
});
export type ExpenseInput = z.input<typeof expenseInput>;

export const itemInput = z.object({
  name: z.string().trim().min(1, "Give it a name").max(60, "Keep it under 60 characters"),
  category: z.enum(ITEM_CATEGORIES),
  emoji: z.string().trim().min(1, "Pick an emoji").max(8),
  purchasePrice: z
    .string()
    .trim()
    .nullish()
    .refine((v) => !v || toMinor(v) !== null, "Enter a valid amount"),
  purchaseDate: z
    .string()
    .trim()
    .nullish()
    .refine((v) => !v || isValidISODate(v), "Enter a valid date"),
  notes: optionalText(500),
});
export type ItemInput = z.input<typeof itemInput>;

export const currencyCode = z.enum(CURRENCIES.map((c) => c.code) as [string, ...string[]]);

export const householdInput = z.object({
  name: z.string().trim().min(1, "Name your household").max(60),
  currency: currencyCode,
});
export type HouseholdInput = z.input<typeof householdInput>;

export const inviteCodeInput = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .length(INVITE_CODE_LENGTH, `Codes are ${INVITE_CODE_LENGTH} characters`),
});

export const profileInput = z.object({
  displayName: z.string().trim().min(1, "Enter a name").max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour"),
});
export type ProfileInput = z.input<typeof profileInput>;

export const signUpInput = z.object({
  name: z.string().trim().min(1, "What should we call you?").max(60),
  email: z.email("Enter a valid email"),
  password: z.string().min(8, "At least 8 characters"),
});
export type SignUpInput = z.input<typeof signUpInput>;

export const signInInput = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
export type SignInInput = z.input<typeof signInInput>;

/** Shape every server action returns so forms can handle them uniformly. */
export type FieldErrors = Record<string, string[] | undefined>;
export type ActionFailure = { ok: false; error: string; fieldErrors?: FieldErrors };
export type ActionResult<T = void> = { ok: true; data: T } | ActionFailure;

export function fail(error: string, fieldErrors?: FieldErrors): ActionFailure {
  return { ok: false, error, fieldErrors };
}

/** Turn a zod failure into an ActionFailure with per-field messages. */
export function zodFail(err: z.ZodError): ActionFailure {
  const flat = z.flattenError(err);
  const fieldErrors = flat.fieldErrors as FieldErrors;
  const first = Object.values(fieldErrors).flat().find((m): m is string => typeof m === "string") ?? flat.formErrors[0];
  return fail(first ?? "Check the form", fieldErrors);
}

// --- Personal spending -----------------------------------------------------------

export const personalExpenseInput = z.object({
  categoryId: z.string().min(1, "Pick a category"),
  amount: amountString,
  date: isoDate,
  label: optionalText(60),
  note: optionalText(500),
});
export type PersonalExpenseInput = z.input<typeof personalExpenseInput>;

const optionalAmount = z
  .string()
  .trim()
  .nullish()
  .refine((v) => !v || (toMinor(v) !== null && toMinor(v)! >= 0), "Enter a valid amount");

export const categoryInput = z.object({
  name: z.string().trim().min(1, "Give it a name").max(40, "Keep it under 40 characters"),
  emoji: z.string().trim().min(1, "Pick an emoji").max(8),
  monthlyBudget: optionalAmount,
});
export type CategoryInput = z.input<typeof categoryInput>;

export const personalBudgetInput = z.object({
  monthlyBudget: optionalAmount,
  currency: currencyCode,
});
export type PersonalBudgetInput = z.input<typeof personalBudgetInput>;
