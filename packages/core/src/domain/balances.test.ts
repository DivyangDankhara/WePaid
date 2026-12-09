import { describe, expect, it } from "vitest";
import {
  applyOutsideBalance,
  balanceList,
  byCurrency,
  edgeForSettlement,
  edgesFor,
  edgesForExpense,
  isSquare,
  netByCounterparty,
  totalsByCurrency,
} from "./balances";

/** Dinner: Alex paid ₹2,400, split three ways. */
const dinner = {
  paidByUserId: "alex",
  currency: "INR",
  shares: [
    { userId: "alex", shareMinor: 80000 },
    { userId: "priya", shareMinor: 80000 },
    { userId: "rahul", shareMinor: 80000 },
  ],
};

const inr = (from: string, to: string, amountMinor: number) => ({ fromUserId: from, toUserId: to, amountMinor, currency: "INR" });

describe("edgesForExpense", () => {
  it("makes every non-payer owe the payer their share, in the expense's currency", () => {
    expect(edgesForExpense(dinner)).toEqual([
      { debtor: "priya", creditor: "alex", amountMinor: 80000, currency: "INR" },
      { debtor: "rahul", creditor: "alex", amountMinor: 80000, currency: "INR" },
    ]);
  });

  it("never makes the payer owe themselves", () => {
    expect(edgesForExpense(dinner).some((e) => e.debtor === e.creditor)).toBe(false);
  });

  it("skips participants with a zero share", () => {
    const e = edgesForExpense({
      paidByUserId: "alex",
      currency: "INR",
      shares: [
        { userId: "alex", shareMinor: 100 },
        { userId: "sam", shareMinor: 0 },
      ],
    });
    expect(e).toEqual([]);
  });

  it("handles an expense paid by someone who took no share", () => {
    const treat = { paidByUserId: "alex", currency: "INR", shares: [{ userId: "priya", shareMinor: 50000 }] };
    expect(edgesForExpense(treat)).toEqual([{ debtor: "priya", creditor: "alex", amountMinor: 50000, currency: "INR" }]);
  });
});

describe("edgeForSettlement", () => {
  it("points the opposite way to an expense — paying reduces what you owe", () => {
    expect(edgeForSettlement(inr("priya", "alex", 80000))).toEqual({
      debtor: "alex",
      creditor: "priya",
      amountMinor: 80000,
      currency: "INR",
    });
  });
});

describe("netByCounterparty", () => {
  it("shows what each person owes the viewer", () => {
    const net = netByCounterparty(edgesFor([dinner]), "alex");
    expect(net.get("priya")?.get("INR")).toBe(80000);
    expect(net.get("rahul")?.get("INR")).toBe(80000);
  });

  it("is exactly mirrored from the other side", () => {
    const edges = edgesFor([dinner]);
    expect(netByCounterparty(edges, "priya").get("alex")?.get("INR")).toBe(-80000);
  });

  it("nets two expenses in opposite directions", () => {
    const lunch = {
      paidByUserId: "priya",
      currency: "INR",
      shares: [
        { userId: "priya", shareMinor: 30000 },
        { userId: "alex", shareMinor: 30000 },
      ],
    };
    const net = netByCounterparty(edgesFor([dinner, lunch]), "alex");
    expect(net.get("priya")?.get("INR")).toBe(80000 - 30000);
  });

  it("drops a counterparty who is exactly square", () => {
    const lunch = {
      paidByUserId: "priya",
      currency: "INR",
      shares: [
        { userId: "priya", shareMinor: 80000 },
        { userId: "alex", shareMinor: 80000 },
      ],
    };
    const net = netByCounterparty(edgesFor([dinner, lunch]), "alex");
    expect(net.has("priya")).toBe(false);
    expect(net.get("rahul")?.get("INR")).toBe(80000);
  });

  it("clears a balance once it is settled", () => {
    const edges = edgesFor([dinner], [inr("priya", "alex", 80000)]);
    expect(netByCounterparty(edges, "alex").has("priya")).toBe(false);
  });

  it("leaves a partial settlement owing the remainder", () => {
    const edges = edgesFor([dinner], [inr("priya", "alex", 30000)]);
    expect(netByCounterparty(edges, "alex").get("priya")?.get("INR")).toBe(50000);
  });

  it("ignores expenses the viewer is not part of", () => {
    const theirs = {
      paidByUserId: "priya",
      currency: "INR",
      shares: [
        { userId: "priya", shareMinor: 100 },
        { userId: "rahul", shareMinor: 100 },
      ],
    };
    expect(netByCounterparty(edgesFor([theirs]), "alex").size).toBe(0);
  });

  it("returns nothing when there is nothing", () => {
    expect(netByCounterparty([], "alex").size).toBe(0);
  });

  describe("across currencies", () => {
    // Alex paid ₹100 for both of them; Priya paid $100 for both of them.
    const rupees = {
      paidByUserId: "alex",
      currency: "INR",
      shares: [
        { userId: "alex", shareMinor: 5000 },
        { userId: "priya", shareMinor: 5000 },
      ],
    };
    const dollars = {
      paidByUserId: "priya",
      currency: "USD",
      shares: [
        { userId: "alex", shareMinor: 5000 },
        { userId: "priya", shareMinor: 5000 },
      ],
    };

    it("never lets ₹ and $ cancel each other out", () => {
      const balance = netByCounterparty(edgesFor([rupees, dollars]), "alex").get("priya");
      expect(balance?.get("INR")).toBe(5000);
      expect(balance?.get("USD")).toBe(-5000);
      expect(isSquare(balance)).toBe(false);
    });

    it("mirrors per currency", () => {
      const balance = netByCounterparty(edgesFor([rupees, dollars]), "priya").get("alex");
      expect(Object.fromEntries(balance!)).toEqual({ INR: -5000, USD: 5000 });
    });

    it("lets a settlement pay down only its own currency", () => {
      const yen = { fromUserId: "priya", toUserId: "alex", amountMinor: 5000, currency: "JPY" };
      const balance = netByCounterparty(edgesFor([rupees], [yen]), "alex").get("priya");
      // ¥5000 does not clear ₹50 — it is a separate debt the other way.
      expect(Object.fromEntries(balance!)).toEqual({ INR: 5000, JPY: -5000 });
    });

    it("drops a currency that is square but keeps the others", () => {
      const balance = netByCounterparty(edgesFor([rupees, dollars], [inr("priya", "alex", 5000)]), "alex").get("priya");
      expect(Object.fromEntries(balance!)).toEqual({ USD: -5000 });
    });
  });
});

describe("isSquare", () => {
  it("is true for nothing at all", () => {
    expect(isSquare(undefined)).toBe(true);
    expect(isSquare(new Map())).toBe(true);
  });
  it("is false while any currency is outstanding", () => {
    expect(isSquare(new Map([["USD", -1]]))).toBe(false);
  });
});

describe("balanceList", () => {
  it("lists non-zero currencies, the preferred one first", () => {
    const balance = new Map([
      ["USD", -2000],
      ["EUR", 300],
      ["INR", 120000],
      ["JPY", 0],
    ]);
    expect(balanceList(balance, "INR")).toEqual([
      { currency: "INR", amountMinor: 120000 },
      { currency: "EUR", amountMinor: 300 },
      { currency: "USD", amountMinor: -2000 },
    ]);
  });

  it("is empty for a settled balance", () => {
    expect(balanceList(undefined)).toEqual([]);
  });
});

describe("byCurrency", () => {
  it("puts the preferred currency first and sorts the rest", () => {
    expect(["USD", "INR", "EUR"].sort(byCurrency("USD"))).toEqual(["USD", "EUR", "INR"]);
    expect(["USD", "INR", "EUR"].sort(byCurrency())).toEqual(["EUR", "INR", "USD"]);
  });
});

describe("totalsByCurrency", () => {
  it("separates owed from owing, per currency", () => {
    const net = new Map([
      ["priya", new Map([["INR", 80000]])],
      ["rahul", new Map([["INR", 80000], ["USD", 1500]])],
      ["sam", new Map([["INR", -25000]])],
    ]);
    expect(totalsByCurrency(net, "INR")).toEqual([
      { currency: "INR", owed: 160000, owe: 25000, net: 135000 },
      { currency: "USD", owed: 1500, owe: 0, net: 1500 },
    ]);
  });

  it("never adds different currencies into one figure", () => {
    const net = new Map([["sam", new Map([["INR", 10000], ["USD", -10000]])]]);
    const totals = totalsByCurrency(net);
    expect(totals).toHaveLength(2);
    expect(totals.find((t) => t.currency === "INR")).toMatchObject({ owed: 10000, owe: 0 });
    expect(totals.find((t) => t.currency === "USD")).toMatchObject({ owed: 0, owe: 10000 });
  });

  it("is empty when everyone is square", () => {
    expect(totalsByCurrency(new Map())).toEqual([]);
  });
});

describe("applyOutsideBalance", () => {
  const bal = (o: Record<string, number>) => new Map(Object.entries(o));
  const plain = (m: Map<string, Map<string, number>>) => Object.fromEntries([...m].map(([g, b]) => [g, Object.fromEntries(b)]));

  it("pays a group down by what was paid outside it", () => {
    // Ben owes Asha ₹800 in the trip and paid her ₹300 on her page: the trip says ₹500.
    expect(plain(applyOutsideBalance(bal({ INR: 50000 }), new Map([["trip", bal({ INR: 80000 })]])))).toEqual({ trip: { INR: 50000 } });
  });

  it("squares a group when an outside expense the other way covers it", () => {
    expect(plain(applyOutsideBalance(undefined, new Map([["trip", bal({ INR: 80000 })]])))).toEqual({ trip: {} });
  });

  it("never pays a group past zero; the rest stays outside", () => {
    expect(plain(applyOutsideBalance(bal({ INR: -20000 }), new Map([["trip", bal({ INR: 80000 })]])))).toEqual({ trip: {} });
  });

  it("leaves groups alone when the outside part points the same way", () => {
    expect(plain(applyOutsideBalance(bal({ INR: 100000 }), new Map([["trip", bal({ INR: 80000 })]])))).toEqual({ trip: { INR: 80000 } });
  });

  it("works per currency and across several groups, oldest id first", () => {
    const out = applyOutsideBalance(
      bal({ INR: 30000, USD: 500 }),
      new Map([["b", bal({ INR: 40000 })], ["a", bal({ INR: 20000, USD: 500 })]]),
    );
    expect(plain(out)).toEqual({ a: { USD: 500 }, b: { INR: 30000 } });
  });

  it("keeps groups that point the other way, since the overall figure already nets them", () => {
    const out = applyOutsideBalance(bal({ INR: 10000 }), new Map([["a", bal({ INR: 80000 })], ["b", bal({ INR: -70000 })]]));
    expect(plain(out)).toEqual({ a: { INR: 80000 }, b: { INR: -70000 } });
  });
});
