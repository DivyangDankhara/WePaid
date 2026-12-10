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
  items: { id: string; name: string; emoji: string; isArchived?: boolean }[];
  members: { id: string; displayName: string; former?: boolean }[];
  months: string[];
  labels: string[];
  /** Locks the item filter (used on the item page). */
  fixedItemId?: string;
};

export function ExpenseFilters({ items, members, months, labels, fixedItemId }: Props) {
  const { params, q, setQ, setFilter: set, clear } = useUrlFilters();

  const active = ["item", "member", "month", "year", "label", "q"].filter((k) => params.get(k));
  // A filter from a link can name something the lists don't offer (an old month, a removed label):
  // show it as the selected option, so the select never reads "Any…" while the list is filtered.
  const extra = (key: string, known: string[], describe: (v: string) => string) => {
    const v = params.get(key);
    return v && !known.includes(v) ? <NativeSelectOption value={v}>{describe(v)}</NativeSelectOption> : null;
  };
  const currentItems = items.filter((i) => !i.isArchived);
  const archivedItems = items.filter((i) => i.isArchived);
  const currentMembers = [...members.filter((m) => !m.former && m.displayName === "You"), ...members.filter((m) => !m.former && m.displayName !== "You")];
  const formerMembers = members.filter((m) => m.former);

  // Phones: the search on its own row, then the selects two by two (four ragged rows otherwise).
  // Wider: one row, with the search capped so five controls fit beside each other.
  return (
    <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <div className="relative col-span-2 min-w-40 sm:flex-1 sm:max-w-xs lg:max-w-60">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search items, people, labels, notes"
          className="pl-8"
          type="search"
          enterKeyHint="search"
          aria-label="Search expenses"
        />
      </div>
      {!fixedItemId ? (
        <NativeSelect className={SELECT} value={params.get("item") ?? ""} onChange={(e) => set("item", e.target.value)} aria-label="Filter by item">
          <NativeSelectOption value="">All items</NativeSelectOption>
          {currentItems.map((i) => (
            <NativeSelectOption key={i.id} value={i.id}>
              {i.emoji} {i.name}
            </NativeSelectOption>
          ))}
          {archivedItems.length ? (
            <optgroup label="Archived">
              {archivedItems.map((i) => (
                <NativeSelectOption key={i.id} value={i.id}>
                  {i.emoji} {i.name}
                </NativeSelectOption>
              ))}
            </optgroup>
          ) : null}
          {extra("item", items.map((i) => i.id), () => "An item that no longer exists")}
        </NativeSelect>
      ) : null}
      <NativeSelect className={SELECT} value={params.get("member") ?? ""} onChange={(e) => set("member", e.target.value)} aria-label="Filter by payer">
        <NativeSelectOption value="">Anyone paid</NativeSelectOption>
        {currentMembers.map((m) => (
          <NativeSelectOption key={m.id} value={m.id}>
            {m.displayName}
          </NativeSelectOption>
        ))}
        {formerMembers.length ? (
          <optgroup label="Former members">
            {formerMembers.map((m) => (
              <NativeSelectOption key={m.id} value={m.id}>
                {m.displayName}
              </NativeSelectOption>
            ))}
          </optgroup>
        ) : null}
        {extra("member", members.map((m) => m.id), () => "Someone not in the household")}
      </NativeSelect>
      <NativeSelect className={SELECT} value={params.get("month") ?? ""} onChange={(e) => set("month", e.target.value)} aria-label="Filter by month">
        <NativeSelectOption value="">Any month</NativeSelectOption>
        {months.map((m) => (
          <NativeSelectOption key={m} value={m}>
            {formatMonthLong(m)}
          </NativeSelectOption>
        ))}
        {extra("month", months, (v) => (/^\d{4}-\d{2}$/.test(v) ? formatMonthLong(v) : v))}
      </NativeSelect>
      {labels.length || params.get("label") ? (
        <NativeSelect className={SELECT} value={params.get("label") ?? ""} onChange={(e) => set("label", e.target.value)} aria-label="Filter by label">
          <NativeSelectOption value="">Any label</NativeSelectOption>
          {labels.map((l) => (
            <NativeSelectOption key={l} value={l}>
              {l}
            </NativeSelectOption>
          ))}
          {extra("label", labels, (v) => v)}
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
