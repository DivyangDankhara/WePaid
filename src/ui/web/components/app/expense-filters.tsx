"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/ui/web/components/ui/button";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { formatMonthLong } from "@/domain/dates";

type Props = {
  items: { id: string; name: string; emoji: string }[];
  members: { id: string; displayName: string }[];
  months: string[];
  labels: string[];
  /** Locks the item filter (used on the item page). */
  fixedItemId?: string;
};

export function ExpenseFilters({ items, members, months, labels, fixedItemId }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  // Debounce the free-text search so we don't navigate on every keystroke.
  useEffect(() => {
    const current = params.get("q") ?? "";
    if (q === current) return;
    const t = setTimeout(() => set("q", q.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = ["item", "member", "month", "label", "q"].filter((k) => params.get(k));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-40 flex-1 sm:max-w-xs">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search labels and notes"
          className="pl-8"
          aria-label="Search expenses"
        />
      </div>
      {!fixedItemId ? (
        <NativeSelect value={params.get("item") ?? ""} onChange={(e) => set("item", e.target.value)} aria-label="Filter by item">
          <NativeSelectOption value="">All items</NativeSelectOption>
          {items.map((i) => (
            <NativeSelectOption key={i.id} value={i.id}>
              {i.emoji} {i.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : null}
      <NativeSelect value={params.get("member") ?? ""} onChange={(e) => set("member", e.target.value)} aria-label="Filter by payer">
        <NativeSelectOption value="">Anyone paid</NativeSelectOption>
        {members.map((m) => (
          <NativeSelectOption key={m.id} value={m.id}>
            {m.displayName}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <NativeSelect value={params.get("month") ?? ""} onChange={(e) => set("month", e.target.value)} aria-label="Filter by month">
        <NativeSelectOption value="">Any month</NativeSelectOption>
        {months.map((m) => (
          <NativeSelectOption key={m} value={m}>
            {formatMonthLong(m)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {labels.length ? (
        <NativeSelect value={params.get("label") ?? ""} onChange={(e) => set("label", e.target.value)} aria-label="Filter by label">
          <NativeSelectOption value="">Any label</NativeSelectOption>
          {labels.map((l) => (
            <NativeSelectOption key={l} value={l}>
              {l}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : null}
      {active.length ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            startTransition(() => router.replace(pathname, { scroll: false }));
          }}
        >
          <XIcon data-icon="inline-start" /> Clear
        </Button>
      ) : null}
    </div>
  );
}
