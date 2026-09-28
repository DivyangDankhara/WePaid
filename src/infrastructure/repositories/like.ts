import { sql, type Column, type SQL } from "drizzle-orm";

/**
 * `column` contains `text` literally. `%`, `_` and `\` typed into a search box
 * are escaped, so "50%" finds "50%" instead of every row. SQLite's LIKE is
 * already case-insensitive for ASCII.
 */
export function containsText(column: Column, text: string): SQL {
  const pattern = `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return sql`${column} like ${pattern} escape '\\'`;
}
