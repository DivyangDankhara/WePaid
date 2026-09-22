import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import * as schema from "./schema";

export function databaseUrl() {
  return process.env.DATABASE_URL ?? "file:./data/sharehold.db";
}

/** libsql creates the .db file but not its folder; do that for file: URLs. */
function ensureDirectoryFor(url: string) {
  if (!url.startsWith("file:")) return;
  const filePath = url.slice("file:".length);
  if (filePath === ":memory:" || filePath.startsWith(":memory:")) return;
  mkdirSync(dirname(resolve(filePath)), { recursive: true });
}

function createDbClient(): Client {
  const url = databaseUrl();
  ensureDirectoryFor(url);
  return createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
}

// Reuse one client across hot reloads in dev (module scope is re-evaluated).
const globalForDb = globalThis as unknown as { __shareholdClient?: Client };
const client = globalForDb.__shareholdClient ?? createDbClient();
if (process.env.NODE_ENV !== "production") globalForDb.__shareholdClient = client;

export const db = drizzle(client, { schema });
export type Db = typeof db;
export { schema };
