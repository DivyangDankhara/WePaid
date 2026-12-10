"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "cn";

const HREF = { household: "/expenses/new", personal: "/me/expenses/new" } as const;
const FIELDS = {
  household: { amount: "amount", date: "date", label: "label" },
  personal: { amount: "p-amount", date: "p-date", label: "p-label" },
} as const;

/**
 * Switch between the household and personal add-expense forms. Two links (with the current one
 * marked), not tabs: each goes to its own page. What you already typed, the amount, label and date,
 * goes with you, so starting at the pump and then flipping to Personal loses nothing.
 */
export function LedgerSwitch({ current }: { current: "household" | "personal" }) {
  const router = useRouter();
  const base = "inline-flex items-center rounded-md px-3 py-1 text-sm font-medium transition-colors touch:min-h-11";

  const go = (e: React.MouseEvent<HTMLAnchorElement>, to: "household" | "personal") => {
    if (to === current || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const value = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
    const amount = value(FIELDS[current].amount);
    const date = value(FIELDS[current].date);
    const label = value(FIELDS[current].label);
    const query = [amount && `amount=${encodeURIComponent(amount)}`, label && `label=${encodeURIComponent(label)}`, date && `date=${encodeURIComponent(date)}`]
      .filter(Boolean)
      .join("&");
    if (!query) return;
    e.preventDefault();
    router.push(`${HREF[to]}?${query}`);
  };

  return (
    <nav aria-label="Which ledger" className="inline-flex rounded-lg bg-muted p-0.5">
      {(["household", "personal"] as const).map((ledger) => (
        <Link
          key={ledger}
          href={HREF[ledger]}
          aria-current={current === ledger ? "page" : undefined}
          onClick={(e) => go(e, ledger)}
          className={cn(base, current === ledger ? "bg-background text-foreground shadow-sm ring-1 ring-input" : "text-muted-foreground hover:text-foreground")}
        >
          {ledger === "household" ? "Household" : "Personal"}
        </Link>
      ))}
    </nav>
  );
}

