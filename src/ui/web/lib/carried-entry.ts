// Not in ledger-switch.tsx: that is a client module, and the pages call this on the server.
/**
 * The amount and date the switch carried over, as form defaults. Only plain strings of a sane
 * length and a well-formed date: anything else is dropped, and the form validates the rest.
 */
export function carriedEntry(params: { amount?: string | string[]; date?: string | string[]; label?: string | string[] }) {
  const amount = typeof params.amount === "string" && params.amount.length <= 32 ? params.amount : undefined;
  const date = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : undefined;
  const label = typeof params.label === "string" && params.label.length <= 80 ? params.label : undefined;
  return { amount, date, label };
}
