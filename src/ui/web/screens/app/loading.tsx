import { Skeleton } from "@/ui/web/components/ui/skeleton";

/**
 * Route skeletons, shaped like the page that is on its way: a dashboard for Home, Your spending and
 * an item; a form for the add/edit pages; a heading and a list for everything else (Expenses,
 * Friends, People, Items, Settings…). Each `loading.tsx` under src/app picks one.
 */

function Status() {
  return <span className="sr-only">Loading…</span>;
}

/** Heading, a summary card and a list of rows. The default for any page without its own. */
export default function PageLoading() {
  return (
    <div className="flex flex-col gap-6 py-4" aria-busy role="status">
      <Status />
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-56" />
        </div>
        <Skeleton className="h-9 w-24 rounded-lg" />
      </div>
      <Skeleton className="h-20 rounded-xl" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A month at a glance: the headline figure, stat tiles and two cards. */
export function DashboardLoading() {
  return (
    <div className="flex flex-col gap-6 py-4" aria-busy role="status">
      <Status />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-4 w-40" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="col-span-2 h-24 rounded-xl sm:col-span-1" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}

/** An add or edit page: a title and a few labelled fields. */
export function FormLoading() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 py-4" aria-busy role="status">
      <Status />
      <Skeleton className="h-7 w-44" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 rounded-lg" />
        </div>
      ))}
      <Skeleton className="h-10 w-32 rounded-lg" />
    </div>
  );
}
