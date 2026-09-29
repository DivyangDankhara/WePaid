"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useUrlFilters } from "@/ui/web/components/app/use-url-filters";
import { Button } from "@/ui/web/components/ui/button";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { formatMonthLong } from "@wepaid/core/domain/dates";

/** Until the NativeSelect primitive is 16px on phones: iOS zooms into any field under 16px. */
const SELECT = "max-md:[&>select]:text-base";

type Props = {
  categories: { id: string; name: string; emoji: string }[];
  months: string[];
};

export function PersonalFilters({ categories, months }: Props) {
  const { params, q, setQ, setFilter: set, clear } = useUrlFilters();

  const active = ["category", "month", "q"].filter((k) => params.get(k));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-40 flex-1 sm:max-w-xs">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search"
          className="pl-8"
          type="search"
          enterKeyHint="search"
          aria-label="Search personal expenses"
        />
      </div>
      <NativeSelect className={SELECT} value={params.get("category") ?? ""} onChange={(e) => set("category", e.target.value)} aria-label="Filter by category">
        <NativeSelectOption value="">All categories</NativeSelectOption>
        {categories.map((c) => (
          <NativeSelectOption key={c.id} value={c.id}>
            {c.emoji} {c.name}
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
      {active.length ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={clear}
        >
          <XIcon data-icon="inline-start" /> Clear
        </Button>
      ) : null}
    </div>
  );
}
