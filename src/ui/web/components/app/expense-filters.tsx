"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useUrlFilters } from "@/ui/web/components/app/use-url-filters";
import { Button } from "@/ui/web/components/ui/button";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { formatMonthLong } from "@wepaid/core/domain/dates";

/** Until the NativeSelect primitive is 16px on phones: iOS zooms into any field under 16px. */
const SELECT = "w-full max-md:[&>select]:text-base sm:w-auto";

type Props = {
  items: { id: string; name: string; emoji: string }[];
  members: { id: string; displayName: string }[];
  months: string[];
  labels: string[];
  /** Locks the item filter (used on the item page). */
  fixedItemId?: string;
};

export function ExpenseFilters({ items, members, months, labels, fixedItemId }: Props) {
  const { params, q, setQ, setFilter: set, clear } = useUrlFilters();

  const active = ["item", "member", "month", "year", "label", "q"].filter((k) => params.get(k));

  // Phones: the search on its own row, then the selects two by two (four ragged rows otherwise).
  // Wider: one row, with the search capped so five controls fit beside each other.
  return (
    <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <div className="relative col-span-2 min-w-40 sm:flex-1 sm:max-w-xs lg:max-w-60">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search labels and notes"
          className="pl-8"
          type="search"
          enterKeyHint="search"
          aria-label="Search expenses"
        />
      </div>
      {!fixedItemId ? (
        <NativeSelect className={SELECT} value={params.get("item") ?? ""} onChange={(e) => set("item", e.target.value)} aria-label="Filter by item">
          <NativeSelectOption value="">All items</NativeSelectOption>
          {items.map((i) => (
            <NativeSelectOption key={i.id} value={i.id}>
              {i.emoji} {i.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : null}
      <NativeSelect className={SELECT} value={params.get("member") ?? ""} onChange={(e) => set("member", e.target.value)} aria-label="Filter by payer">
        <NativeSelectOption value="">Anyone paid</NativeSelectOption>
        {members.map((m) => (
          <NativeSelectOption key={m.id} value={m.id}>
            {m.displayName}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <NativeSelect className={SELECT} value={params.get("month") ?? ""} onChange={(e) => set("month", e.target.value)} aria-label="Filter by month">
        <NativeSelectOption value="">Any month</NativeSelectOption>
        {months.map((m) => (
          <NativeSelectOption key={m} value={m}>
            {formatMonthLong(m)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {labels.length ? (
        <NativeSelect className={SELECT} value={params.get("label") ?? ""} onChange={(e) => set("label", e.target.value)} aria-label="Filter by label">
          <NativeSelectOption value="">Any label</NativeSelectOption>
          {labels.map((l) => (
            <NativeSelectOption key={l} value={l}>
              {l}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : null}
      {active.length ? (
        <Button variant="ghost" size="sm" onClick={clear} className="justify-self-start">
          <XIcon data-icon="inline-start" /> Clear
        </Button>
      ) : null}
    </div>
  );
}
