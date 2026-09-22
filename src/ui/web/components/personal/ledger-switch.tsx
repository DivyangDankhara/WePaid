import Link from "next/link";
import { cn } from "cn";

/** Toggle between the household and personal add-expense forms. */
export function LedgerSwitch({ current }: { current: "household" | "personal" }) {
  const base = "rounded-md px-3 py-1 text-sm font-medium transition-colors";
  return (
    <div className="inline-flex rounded-lg bg-muted p-0.5" role="tablist" aria-label="Which ledger">
      <Link
        href="/expenses/new"
        role="tab"
        aria-selected={current === "household"}
        className={cn(base, current === "household" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
      >
        Household
      </Link>
      <Link
        href="/me/expenses/new"
        role="tab"
        aria-selected={current === "personal"}
        className={cn(base, current === "personal" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
      >
        Personal
      </Link>
    </div>
  );
}
