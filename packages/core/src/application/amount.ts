import { badRequest } from "@wepaid/core/application/errors";
import { MAX_AMOUNT_MINOR, formatMoney, minorUnitsFor, parseMinor, type AmountProblem } from "@wepaid/core/domain/money";

/**
 * What to tell someone whose amount did not parse. Without a currency (the zod
 * schemas, which run before the household/ledger currency is known) the
 * messages stay currency-neutral.
 */
export function amountProblemMessage(problem: AmountProblem | "zero", currency?: string): string {
  switch (problem) {
    case "empty":
      return "Enter an amount";
    case "format":
      // The example follows the ledger's own way of writing money (1.250,50 € in euros, no decimals in yen).
      if (currency && minorUnitsFor(currency) === 0) return "Use numbers only, like 1,250";
      if (currency && formatMoney(125050, currency, { trimZeros: false }).includes("1.250,50")) return "Use numbers only, like 1.250,50";
      return "Use numbers only, like 1,250.50";
    case "currency":
      return currency ? `This is in ${currency}: leave out other currencies' signs` : "Leave out other currencies' signs";
    case "negative":
    case "zero":
      return "Enter an amount above zero";
    case "precision": {
      const decimals = minorUnitsFor(currency ?? "INR");
      return decimals === 0 ? `${currency} amounts have no decimals` : `Use at most ${decimals} decimal places`;
    }
    case "tooLarge":
      return currency ? `The most you can enter is ${formatMoney(MAX_AMOUNT_MINOR, currency)}` : "That amount is too large";
  }
}

/**
 * The one way a use case turns user-typed money into minor units. Every write
 * path (household, personal, shared, settlements, budgets, purchase prices)
 * goes through here so the rules — valid format for the currency, above zero,
 * below the cap — are identical everywhere.
 */
export function parseAmountOrThrow(
  input: string,
  currency: string,
  field = "amount",
  { allowZero = false }: { allowZero?: boolean } = {},
): number {
  const fail = (problem: AmountProblem | "zero"): never => {
    const message = amountProblemMessage(problem, currency);
    const headline = problem === "tooLarge" ? `That is more than ${formatMoney(MAX_AMOUNT_MINOR, currency)} — check the amount` : message;
    throw badRequest(headline, { [field]: [message] });
  };
  const parsed = parseMinor(input, currency);
  if (!parsed.ok) return fail(parsed.problem);
  if (parsed.minor === 0 && !allowZero) return fail("zero");
  return parsed.minor;
}

/** Optional money (budgets, purchase prices): blank → null, anything else must parse. */
export function parseOptionalAmountOrThrow(input: string | null | undefined, currency: string, field: string): number | null {
  if (input === null || input === undefined || input.trim() === "") return null;
  return parseAmountOrThrow(input, currency, field);
}
