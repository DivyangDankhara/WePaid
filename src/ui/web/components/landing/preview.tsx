import { cn } from "cn";
import { BarList } from "@/ui/web/components/app/bar-list";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { Badge } from "@/ui/web/components/ui/badge";

/**
 * Static renderings of real screens, built from the app's own components so
 * the landing page never drifts from the product. All numbers are consistent:
 * the month's lines sum to ₹17,758 and the people totals below split it.
 */
const CUR = "INR";

const MEMBERS = {
  sam: { name: "Sam", color: "#eb6834" },
  you: { name: "Alex", label: "You", color: "#2a78d6" },
  priya: { name: "Priya", color: "#1baf7a" },
} as const;

const LINES = [
  { emoji: "🚗", item: "Car", label: "Fuel", who: MEMBERS.sam, amount: 150000, date: "21 Sep" },
  { emoji: "🍳", item: "Kitchen", label: "Groceries", who: MEMBERS.priya, amount: 234000, date: "20 Sep" },
  { emoji: "🚿", item: "Geyser", label: "Repair", who: MEMBERS.you, amount: 80000, date: "18 Sep" },
  { emoji: "🏍️", item: "Bike", label: "Service", who: MEMBERS.sam, amount: 125000, date: "15 Sep" },
  { emoji: "🍳", item: "Kitchen", label: "Gas cylinder", who: MEMBERS.you, amount: 90300, date: "12 Sep" },
];

const MONTH = [
  { who: MEMBERS.sam, paid: 822900, delta: 231000 },
  { who: MEMBERS.you, paid: 626100, delta: 34200 },
  { who: MEMBERS.priya, paid: 326800, delta: -265200 },
];
const MONTH_TOTAL = MONTH.reduce((s, p) => s + p.paid, 0); // 1,775,800 → ₹17,758

const ITEMS = [
  { name: "Kitchen", emoji: "🍳", total: 853400, share: 48, count: 6 },
  { name: "Car", emoji: "🚗", total: 712900, share: 40, count: 4 },
  { name: "Bike", emoji: "🏍️", total: 157500, share: 9, count: 3 },
  { name: "Washing machine", emoji: "🫧", total: 52000, share: 3, count: 1 },
];

function frame(className?: string) {
  return cn("rounded-2xl border bg-background p-4 text-left shadow-lg ring-1 ring-foreground/5", className);
}

/** The hero: this month's ledger as a receipt, ending in the sentence the product is named after. */
export function LedgerPreview({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn(frame("shadow-2xl shadow-black/10 sm:p-5 dark:shadow-black/40"), className)}>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-muted-foreground">Household · September 2026</div>
          <div className="text-sm font-semibold">Recent</div>
        </div>
        <span className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground">+ Add expense</span>
      </div>

      <ul className="mt-3 divide-y">
        {LINES.map((l, i) => (
          <li
            key={l.item + l.label}
            className="flex items-center gap-3 py-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-both motion-safe:duration-500"
            style={{ animationDelay: `${60 + i * 70}ms` }}
          >
            <ItemEmoji emoji={l.emoji} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">
                {l.item} <span className="text-muted-foreground">· {l.label}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <MemberAvatar name={l.who.name} color={l.who.color} size="xs" />
                {"label" in l.who ? l.who.label : l.who.name} paid · {l.date}
              </div>
            </div>
            <Money minor={l.amount} currency={CUR} className="text-sm font-semibold" />
          </li>
        ))}
      </ul>

      <div className="mt-3 rounded-xl bg-brand-soft p-3">
        <div className="flex items-baseline justify-between gap-3">
          <div className="text-sm font-semibold tracking-tight">
            We paid <Money minor={MONTH_TOTAL} currency={CUR} /> this month.
          </div>
          <div className="text-xs text-muted-foreground">Equal share ₹5,919</div>
        </div>
        <div className="mt-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
          {MONTH.map((p) => (
            <span key={p.who.name} style={{ width: `${(p.paid / MONTH_TOTAL) * 100}%`, background: p.who.color }} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {MONTH.map((p) => (
            <span key={p.who.name} className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: p.who.color }} />
              <span className="font-medium">{"label" in p.who ? p.who.label : p.who.name}</span>
              <Money minor={p.paid} currency={CUR} className="text-muted-foreground" />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** People page: paid vs. an equal share, this year. */
export function PeoplePreview({ className }: { className?: string }) {
  const year = [
    { who: MEMBERS.sam, paid: 9460000, delta: 1630000 },
    { who: MEMBERS.you, paid: 8120000, delta: 290000 },
    { who: MEMBERS.priya, paid: 5910000, delta: -1920000 },
  ];
  const share = 7830000;
  const max = Math.max(...year.map((p) => p.paid));
  return (
    <div aria-hidden className={cn(frame(), className)}>
      <div className="flex items-baseline justify-between">
        <div className="text-sm font-semibold">Who paid</div>
        <div className="text-xs text-muted-foreground">This year · share ₹78,300 each</div>
      </div>
      <ul className="mt-3 flex flex-col gap-3">
        {year.map((p) => (
          <li key={p.who.name} className="flex items-center gap-2.5">
            <MemberAvatar name={p.who.name} color={p.who.color} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{"label" in p.who ? p.who.label : p.who.name}</span>
                <Money minor={p.paid} currency={CUR} className="font-semibold" />
              </div>
              <div className="relative mt-1 h-2 rounded-full bg-muted">
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(p.paid / max) * 100}%`, background: p.who.color }} />
                <span className="absolute inset-y-[-3px] w-0.5 rounded bg-foreground/60" style={{ left: `${(share / max) * 100}%` }} title="Equal share" />
              </div>
            </div>
            <Badge variant="outline" className="h-auto shrink-0 py-0 text-xs">
              <Money minor={p.delta} currency={CUR} signed tone /> {p.delta >= 0 ? "ahead" : "behind"}
            </Badge>
          </li>
        ))}
      </ul>
      <div className="mt-3 text-xs text-muted-foreground">The notch is an equal share. The house never settles up — whoever is behind buys the next tank.</div>
    </div>
  );
}

/** Dashboard panel: where the month went, by item. */
export function SpendByItemPreview({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn(frame(), className)}>
      <div className="text-sm font-semibold">Where it went</div>
      <div className="mb-3 text-xs text-muted-foreground">Household spend by item · September</div>
      <BarList
        rows={ITEMS.map((it) => ({
          key: it.name,
          leading: <ItemEmoji emoji={it.emoji} size="sm" />,
          label: it.name,
          value: <Money minor={it.total} currency={CUR} />,
          ratio: it.total / ITEMS[0].total,
          hint: `${it.share}% · ${it.count} expense${it.count === 1 ? "" : "s"}`,
        }))}
        className="gap-2"
      />
    </div>
  );
}

/** Item page stat row, frozen. */
export function ItemStatsPreview({ className }: { className?: string }) {
  const tiles = [
    ["This month", "₹7,129"],
    ["This year", "₹94,292"],
    ["All time", "₹1,39,072"],
    ["Cost of ownership", "₹9,24,072", "₹26,402 / month incl. purchase"],
  ];
  return (
    <div aria-hidden className={cn(frame(), className)}>
      <div className="flex items-center gap-3">
        <ItemEmoji emoji="🚗" size="md" />
        <div>
          <div className="text-sm font-semibold">Car</div>
          <div className="text-xs text-muted-foreground">Since 14 Nov 2023 · MH 12</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {tiles.map(([label, value, hint]) => (
          <div key={label} className="rounded-lg bg-card p-2.5 ring-1 ring-foreground/10">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-base font-semibold tracking-tight">{value}</div>
            {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The add-expense screen, frozen mid-entry. */
export function AddExpensePreview({ className }: { className?: string }) {
  const chips = [
    { emoji: "🚗", name: "Car", on: true },
    { emoji: "🍳", name: "Kitchen" },
    { emoji: "🏍️", name: "Bike" },
    { emoji: "🚿", name: "Geyser" },
  ];
  return (
    <div aria-hidden className={cn(frame(), className)}>
      <div className="flex items-baseline gap-1.5 border-b-2 border-foreground pb-1.5">
        <span className="text-xl font-medium text-muted-foreground">₹</span>
        <span className="text-3xl font-semibold tracking-tight">1,500</span>
        <span className="ml-0.5 inline-block h-7 w-0.5 animate-pulse bg-foreground" />
      </div>
      <div className="mt-4 text-xs font-medium">What was it for?</div>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        {chips.map((c) => (
          <span
            key={c.name}
            className={cn(
              "flex flex-col items-center gap-1 rounded-lg border p-1.5 text-xs font-medium",
              c.on ? "border-foreground bg-foreground text-background" : "border-border bg-card",
            )}
          >
            <span className="text-lg leading-none">{c.emoji}</span>
            {c.name}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {["Fuel", "Service", "Insurance", "Parking"].map((l, i) => (
          <span
            key={l}
            className={cn(
              "rounded-full border px-2 py-0.5 text-xs font-medium",
              i === 0 ? "border-foreground bg-foreground text-background" : "border-border",
            )}
          >
            {l}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {[MEMBERS.you, MEMBERS.sam, MEMBERS.priya].map((m, i) => (
          <span
            key={m.name}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2 pl-0.5 text-xs font-medium",
              i === 0 && "border-foreground bg-foreground text-background",
            )}
          >
            <MemberAvatar name={m.name} color={m.color} size="xs" /> {i === 0 ? "Me" : m.name}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Personal ledger: the private budget view. */
export function PersonalPreview({ className }: { className?: string }) {
  const budget = 2500000;
  const spent = 1243000;
  const cats = [
    { emoji: "🍜", name: "Food", spent: 482000, budget: 600000 },
    { emoji: "🛵", name: "Commute", spent: 215000, budget: 300000 },
    { emoji: "📺", name: "Subscriptions", spent: 139800, budget: 150000 },
    { emoji: "☕", name: "Coffee", spent: 124000 },
    { emoji: "🎁", name: "Gifts", spent: 282200 },
  ];
  return (
    <div aria-hidden className={cn(frame(), className)}>
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-xs text-muted-foreground">Personal · September</div>
          <div className="text-2xl font-semibold tracking-tight">
            <Money minor={spent} currency={CUR} /> <span className="text-sm font-normal text-muted-foreground">of ₹25,000</span>
          </div>
        </div>
        <Badge variant="outline" className="h-auto py-0.5 text-xs text-positive">On track</Badge>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-positive" style={{ width: `${(spent / budget) * 100}%` }} />
      </div>
      <div className="mt-1.5 text-xs text-muted-foreground">₹12,570 left · ₹1,571 a day for the next 8 days</div>
      <ul className="mt-3 flex flex-col gap-2">
        {cats.map((c) => (
          <li key={c.name} className="flex items-center gap-2.5 text-sm">
            <span className="w-5 text-center">{c.emoji}</span>
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            {c.budget ? (
              <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:block">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${(c.spent / c.budget) * 100}%` }} />
              </span>
            ) : null}
            <Money minor={c.spent} currency={CUR} className="w-16 text-right font-medium" />
          </li>
        ))}
      </ul>
      <div className="mt-3 border-t pt-2 text-xs text-muted-foreground">
        + ₹6,261 you paid into the household · <span className="font-medium text-foreground">₹18,691 out of pocket</span>
      </div>
    </div>
  );
}

/**
 * Friends ledger: a trip, split and settled — apart from the house. Consistent
 * numbers: ₹4,800 dinner ÷ 4 = ₹1,200 each; ₹1,400 cab ÷ 4 = ₹350 each.
 */
export function FriendsPreview({ className }: { className?: string }) {
  const expenses = [
    { emoji: "🍽️", label: "Dinner at Thalassa", paid: "You paid", amount: 480000 },
    { emoji: "🚕", label: "Airport cab", paid: "Kabir paid", amount: 140000 },
  ];
  const balances = [
    { name: "Bina", color: "#4a3aa7", net: 120000 },
    { name: "Kabir", color: "#008300", net: -35000 },
    { name: "Dev", color: "#e34948", net: 0 },
  ];
  return (
    <div aria-hidden className={cn(frame(), className)}>
      <div className="flex items-baseline justify-between">
        <div className="text-sm font-semibold">🏖️ Goa trip</div>
        <div className="text-xs text-muted-foreground">4 friends · split equally</div>
      </div>
      <ul className="mt-3 divide-y">
        {expenses.map((e) => (
          <li key={e.label} className="flex items-center gap-3 py-2">
            <span className="w-5 text-center">{e.emoji}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{e.label}</div>
              <div className="text-xs text-muted-foreground">
                {e.paid} · <Money minor={e.amount / 4} currency={CUR} /> each
              </div>
            </div>
            <Money minor={e.amount} currency={CUR} className="text-sm font-semibold" />
          </li>
        ))}
      </ul>
      <ul className="mt-2 flex flex-col gap-2 border-t pt-3">
        {balances.map((b) => (
          <li key={b.name} className="flex items-center gap-2.5 text-sm">
            <MemberAvatar name={b.name} color={b.color} size="sm" />
            <span className="min-w-0 flex-1 font-medium">{b.name}</span>
            {b.net === 0 ? (
              <Badge variant="outline" className="h-auto py-0.5 text-xs text-positive">Paid you back · settled</Badge>
            ) : (
              <span className="text-xs text-muted-foreground">
                {b.net > 0 ? "owes you" : "you owe"} <Money minor={b.net} currency={CUR} signed tone className="text-sm font-semibold" />
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 text-xs text-muted-foreground">Only the people on an expense see it. None of it counts in household totals.</div>
    </div>
  );
}
