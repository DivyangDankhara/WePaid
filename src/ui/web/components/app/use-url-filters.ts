"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { nextFilterQuery } from "@/ui/web/components/app/url-filters";

/**
 * List filters that live in the URL, plus a debounced search box.
 *
 * - Any filter change starts again at page 1 (a filter on page 3 would
 *   otherwise show "Nothing matches" under a non-zero total).
 * - Changes compose. Each one builds on the last query we navigated to, even
 *   before the router has landed it, so a filter picked while the search is
 *   still debouncing — or two quick picks — is never lost. Picking a filter
 *   also sends any search still waiting on the debounce.
 * - The search box follows the URL when it moves without us (Back, Forward,
 *   a link), but our own search landing never overwrites what is being typed.
 */
export function useUrlFilters(debounceMs = 300) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const urlQ = params.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  /** The URL's q as of the last render, to notice it moving. */
  const [seenUrlQ, setSeenUrlQ] = useState(urlQ);
  /** The q we last put in the URL ourselves. */
  const [sentQ, setSentQ] = useState(urlQ);
  /** The query string we last navigated to, until the router lands it. */
  const inFlight = useRef<string | null>(null);

  if (urlQ !== seenUrlQ) {
    setSeenUrlQ(urlQ);
    if (urlQ !== sentQ) {
      setQ(urlQ);
      setSentQ(urlQ);
    }
  }

  useEffect(() => {
    if (inFlight.current === params.toString()) inFlight.current = null;
  }, [params]);

  // Back/Forward replace whatever we had in flight.
  useEffect(() => {
    const onPop = () => {
      inFlight.current = null;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback(
    (qs: string) => {
      inFlight.current = qs;
      startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [pathname, router],
  );

  const commit = useCallback(
    (changes: Record<string, string>) => {
      const next = nextFilterQuery(inFlight.current ?? window.location.search, changes);
      if (next === null) return;
      setSentQ(new URLSearchParams(next).get("q") ?? "");
      navigate(next);
    },
    [navigate],
  );

  // Debounce the free-text search so we don't navigate on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => commit({ q: q.trim() }), debounceMs);
    return () => clearTimeout(t);
  }, [q, commit, debounceMs]);

  return {
    params,
    q,
    setQ,
    /** Set one filter (empty = remove it), sending a pending search along with it. */
    setFilter: (key: string, value: string) => commit({ [key]: value, q: q.trim() }),
    clear: () => {
      setQ("");
      setSentQ("");
      navigate("");
    },
  };
}
