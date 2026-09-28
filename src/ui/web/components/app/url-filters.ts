/**
 * The query string after applying filter `changes` (empty value = remove) to
 * `base`, or null when nothing would change. Any real change drops `page`, so
 * a new filter always starts at page 1.
 */
export function nextFilterQuery(base: string, changes: Record<string, string>): string | null {
  const current = new URLSearchParams(base);
  if (Object.entries(changes).every(([key, value]) => (current.get(key) ?? "") === value)) return null;
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  next.delete("page");
  return next.toString();
}
