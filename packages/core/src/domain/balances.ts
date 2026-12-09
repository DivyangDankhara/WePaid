/**
 * Who owes whom.
 *
 * Every shared expense and every settlement becomes a set of directed edges
 * ("A owes B ₹x"). Netting those edges per counterparty gives the number a
 * person actually cares about: *between you and Sam, who is behind, and by
 * how much.*
 *
 * Money in different currencies is never added together. There is no
 * conversion rate here, so ₹100 and $100 are two separate debts, not a wash:
 * every figure below is kept per currency, and a settlement only pays down
 * the currency it was made in.
 *
 * Signs are stated from one person's point of view throughout:
 *   positive → they owe you        negative → you owe them
 */

export type BalanceEdge = { debtor: string; creditor: string; amountMinor: number; currency: string };

export type ExpenseForBalance = {
  paidByUserId: string;
  currency: string;
  shares: { userId: string; shareMinor: number }[];
};

export type SettlementForBalance = {
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
  currency: string;
};

/**
 * One expense becomes one edge per participant other than the payer: the payer
 * fronted the money, so everyone else owes their own share back. The payer's
 * own share is not an edge — you cannot owe yourself.
 */
export function edgesForExpense(expense: ExpenseForBalance): BalanceEdge[] {
  return expense.shares
    .filter((s) => s.userId !== expense.paidByUserId && s.shareMinor !== 0)
    .map((s) => ({ debtor: s.userId, creditor: expense.paidByUserId, amountMinor: s.shareMinor, currency: expense.currency }));
}

/** A settlement is the same edge pointing the other way: paying reduces what you owe. */
export function edgeForSettlement(s: SettlementForBalance): BalanceEdge {
  return { debtor: s.toUserId, creditor: s.fromUserId, amountMinor: s.amountMinor, currency: s.currency };
}

export function edgesFor(expenses: ExpenseForBalance[], settlements: SettlementForBalance[] = []): BalanceEdge[] {
  return [...expenses.flatMap(edgesForExpense), ...settlements.map(edgeForSettlement)];
}

/** One person's balance with one counterparty: currency → signed minor units. Never holds a zero. */
export type CurrencyBalance = Map<string, number>;

/**
 * Net every edge that touches `userId` into one figure per counterparty *per
 * currency*. Currencies that come out exactly square are dropped, and so is a
 * counterparty with nothing left in any currency — a settled friend is not a
 * balance, and showing "₹0" forever is noise.
 */
export function netByCounterparty(edges: BalanceEdge[], userId: string): Map<string, CurrencyBalance> {
  const net = new Map<string, CurrencyBalance>();
  const add = (other: string, currency: string, delta: number) => {
    let byCurrency = net.get(other);
    if (!byCurrency) net.set(other, (byCurrency = new Map()));
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + delta);
  };

  for (const e of edges) {
    if (e.creditor === userId && e.debtor !== userId) add(e.debtor, e.currency, e.amountMinor);
    else if (e.debtor === userId && e.creditor !== userId) add(e.creditor, e.currency, -e.amountMinor);
  }
  for (const [other, byCurrency] of net) {
    for (const [currency, amount] of byCurrency) if (amount === 0) byCurrency.delete(currency);
    if (byCurrency.size === 0) net.delete(other);
  }
  return net;
}

/** True when nothing is outstanding in any currency. */
export function isSquare(balance: CurrencyBalance | undefined): boolean {
  return !balance || [...balance.values()].every((amount) => amount === 0);
}

/**
 * A stable order for currencies: `first` (usually the viewer's own currency)
 * leads, the rest follow alphabetically, so the same balance never reshuffles
 * between renders.
 */
export function byCurrency(first?: string) {
  return (a: string, b: string) => (a === b ? 0 : a === first ? -1 : b === first ? 1 : a.localeCompare(b));
}

export type CurrencyAmount = { currency: string; amountMinor: number };

/** A balance as a list — the shape read-models and the API carry. Non-zero entries only; empty means settled. */
export function balanceList(balance: CurrencyBalance | undefined, first?: string): CurrencyAmount[] {
  if (!balance) return [];
  const order = byCurrency(first);
  return [...balance]
    .filter(([, amountMinor]) => amountMinor !== 0)
    .sort(([a], [b]) => order(a, b))
    .map(([currency, amountMinor]) => ({ currency, amountMinor }));
}

export type CurrencyTotals = {
  currency: string;
  /** Sum of what others owe you in this currency. Always ≥ 0. */
  owed: number;
  /** Sum of what you owe others in this currency, as a positive number. */
  owe: number;
  /** owed − owe. Positive means you are out of pocket overall. */
  net: number;
};

/**
 * Headline totals, one row per currency that has anything outstanding. An empty
 * list means everything is square.
 */
export function totalsByCurrency(net: Map<string, CurrencyBalance>, first?: string): CurrencyTotals[] {
  const totals = new Map<string, CurrencyTotals>();
  for (const balance of net.values()) {
    for (const [currency, amount] of balance) {
      if (amount === 0) continue;
      const t = totals.get(currency) ?? { currency, owed: 0, owe: 0, net: 0 };
      if (amount > 0) t.owed += amount;
      else t.owe += -amount;
      t.net = t.owed - t.owe;
      totals.set(currency, t);
    }
  }
  const order = byCurrency(first);
  return [...totals.values()].sort((a, b) => order(a.currency, b.currency));
}

/**
 * One counterparty's balance inside each group, with what the two of you settled or spent *outside*
 * any group applied to it, per currency.
 *
 * Money between two people is one relationship: if Ben owes Asha ₹800 from the Goa trip and pays her
 * ₹300 on her page, he owes ₹500, and the trip must say ₹500 too, or it asks for the ₹800 again.
 * So the outside part (overall − the groups' sum) pays the groups down, oldest group id first
 * (any stable order works: it only decides which group shows the remainder when there are several),
 * and never past zero. Whatever is left over stays outside the groups. Groups pointing the other way
 * are untouched: those debts are real and the overall figure already nets them.
 */
export function applyOutsideBalance(
  overall: CurrencyBalance | undefined,
  byGroup: Map<string, CurrencyBalance>,
): Map<string, CurrencyBalance> {
  const result = new Map([...byGroup].map(([groupId, balance]) => [groupId, new Map(balance)]));
  const currencies = new Set([...byGroup.values()].flatMap((b) => [...b.keys()]));
  const groupIds = [...result.keys()].sort();
  for (const currency of currencies) {
    const inGroups = groupIds.reduce((sum, g) => sum + (result.get(g)!.get(currency) ?? 0), 0);
    let outside = (overall?.get(currency) ?? 0) - inGroups;
    for (const g of groupIds) {
      if (outside === 0) break;
      const balance = result.get(g)!;
      const amount = balance.get(currency) ?? 0;
      if (amount === 0 || Math.sign(amount) === Math.sign(outside)) continue;
      const move = Math.min(Math.abs(amount), Math.abs(outside)) * Math.sign(outside);
      balance.set(currency, amount + move);
      outside -= move;
    }
  }
  for (const balance of result.values()) for (const [currency, amount] of balance) if (amount === 0) balance.delete(currency);
  return result;
}
