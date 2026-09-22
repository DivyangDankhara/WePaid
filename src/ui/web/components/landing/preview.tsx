import { cn } from "cn";
import { BarList } from "@/ui/web/components/app/bar-list";
import { ItemEmoji } from "@/ui/web/components/app/item-emoji";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { Badge } from "@/ui/web/components/ui/badge";

const CUR = "INR";

const ITEMS = [
  { name: "Kitchen", emoji: "🍳", total: 853400, share: 48, count: 6 },
  { name: "Car", emoji: "🚗", total: 712900, share: 40, count: 4 },
  { name: "Bike", emoji: "🏍️", total: 157500, share: 9, count: 3 },
  { name: "Washing machine", emoji: "🫧", total: 52000, share: 3, count: 1 },
];

const PEOPLE = [
  { name: "Sam", avatar: "Sam", color: "#eb6834", paid: 822900, delta: 231000 },
  { name: "You", avatar: "Alex", color: "#2a78d6", paid: 626100, delta: 34200 },
  { name: "Priya", avatar: "Priya", color: "#1baf7a", paid: 326800, delta: -265200 },
];

/** A static rendering of the dashboard, built from the real components. */
export function DashboardPreview({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex flex-col gap-4 rounded-2xl border bg-background p-4 text-left shadow-2xl shadow-black/10 ring-1 ring-foreground/5 sm:p-5 dark:shadow-black/40",
        className,
      )}
    >
      <div className="flex items-end justify-between">
        <div>
          <div className="text-xs text-muted-foreground">September 2026</div>
          <div className="text-3xl font-semibold tracking-tight">₹17,758</div>
          <div className="mt-0.5 text-xs text-muted-foreground">−19% vs Aug (₹21,961)</div>
        </div>
        <span className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground">+ Add expense</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <div className="text-sm font-medium">Where it went</div>
          <div className="mb-3 text-xs text-muted-foreground">Household spend by item</div>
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
        <div className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <div className="text-sm font-medium">Who paid</div>
          <div className="mb-2 text-xs text-muted-foreground">Equal share is ₹5,919 each</div>
          <ul className="divide-y">
            {PEOPLE.map((p) => (
              <li key={p.name} className="flex items-center gap-2.5 py-2 first:pt-0 last:pb-0">
                <MemberAvatar name={p.avatar} color={p.color} size="sm" />
                <div className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</div>
                <div className="text-right">
                  <Money minor={p.paid} currency={CUR} className="block text-sm font-semibold" />
                  <Badge variant="outline" className="mt-0.5 h-auto py-0 text-[10px]">
                    <Money minor={p.delta} currency={CUR} signed tone /> {p.delta >= 0 ? "ahead" : "behind"}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </div>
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
    <div aria-hidden className={cn("rounded-2xl border bg-background p-4 text-left shadow-lg ring-1 ring-foreground/5", className)}>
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
              "flex flex-col items-center gap-1 rounded-lg border p-1.5 text-[10px] font-medium",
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
              "rounded-full border px-2 py-0.5 text-[10px] font-medium",
              i === 0 ? "border-foreground bg-foreground text-background" : "border-border",
            )}
          >
            {l}
          </span>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-foreground bg-foreground py-0.5 pr-2 pl-0.5 text-[10px] font-medium text-background">
          <MemberAvatar name="Alex" color="#2a78d6" size="xs" /> Me
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2 pl-0.5 text-[10px] font-medium">
          <MemberAvatar name="Sam" color="#eb6834" size="xs" /> Sam
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2 pl-0.5 text-[10px] font-medium">
          <MemberAvatar name="Priya" color="#1baf7a" size="xs" /> Priya
        </span>
      </div>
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
    <div aria-hidden className={cn("rounded-2xl border bg-background p-4 text-left shadow-lg ring-1 ring-foreground/5", className)}>
      <div className="flex items-center gap-3">
        <ItemEmoji emoji="🚗" size="md" />
        <div>
          <div className="text-sm font-semibold">Car</div>
          <div className="text-[10px] text-muted-foreground">Since 14 Nov 2023 · MH 12</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {tiles.map(([label, value, hint]) => (
          <div key={label} className="rounded-lg bg-card p-2.5 ring-1 ring-foreground/10">
            <div className="text-[10px] text-muted-foreground">{label}</div>
            <div className="text-base font-semibold tracking-tight">{value}</div>
            {hint ? <div className="text-[10px] text-muted-foreground">{hint}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
