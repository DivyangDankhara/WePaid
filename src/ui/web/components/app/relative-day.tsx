"use client";

import { addDaysISO, formatDate } from "@wepaid/core/domain/dates";
import { useToday } from "@/ui/web/lib/use-today";

/**
 * "Today", "Yesterday" or "21 Sep", on the viewer's own calendar. For the friends ledger, which
 * belongs to no household and so has no household time zone: the server renders the plain date,
 * and the browser swaps in Today/Yesterday once it knows its own day.
 */
export function RelativeDay({ date }: { date: string }) {
  const today = useToday();
  if (today && date === today) return <>Today</>;
  if (today && date === addDaysISO(today, -1)) return <>Yesterday</>;
  return <>{formatDate(date)}</>;
}
