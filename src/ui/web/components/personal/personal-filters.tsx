"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/ui/web/components/ui/button";
import { Input } from "@/ui/web/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/ui/web/components/ui/native-select";
import { formatMonthLong } from "@/domain/dates";

type Props = {
  categories: { id: string; name: string; emoji: string }[];
  months: string[];
};

export function PersonalFilters({ categories, months }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  useEffect(() => {
    const current = params.get("q") ?? "";
    if (q === current) return;
    const t = setTimeout(() => set("q", q.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = ["category", "month", "q"].filter((k) => params.get(k));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-40 flex-1 sm:max-w-xs">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="pl-8" aria-label="Search personal expenses" />
      </div>
      <NativeSelect value={params.get("category") ?? ""} onChange={(e) => set("category", e.target.value)} aria-label="Filter by category">
        <NativeSelectOption value="">All categories</NativeSelectOption>
        {categories.map((c) => (
          <NativeSelectOption key={c.id} value={c.id}>
            {c.emoji} {c.name}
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
