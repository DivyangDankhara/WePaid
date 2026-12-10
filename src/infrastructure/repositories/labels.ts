import { foldKey } from "@wepaid/core/domain/text";

/** Label suggestions start at the second use, so a one-off (or a typo) doesn't become a permanent chip. */
export const MIN_LABEL_USES = 2;

/**
 * Fold label counts case-insensitively: "Groceries" ×5 and "groceries" ×2 are
 * one label used 7 times, shown in its most-used casing. Most-used first.
 */
export function foldLabels(rows: { label: string; n: number }[]) {
  const byKey = new Map<string, { label: string; n: number; best: number }>();
  for (const { label, n } of rows) {
    const key = foldKey(label);
    const seen = byKey.get(key);
    if (!seen) byKey.set(key, { label, n, best: n });
    else {
      seen.n += n;
      if (n > seen.best) Object.assign(seen, { label, best: n });
    }
  }
  return [...byKey.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map(({ label, n }) => ({ label, n }));
}
