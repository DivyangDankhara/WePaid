import { createClient, type Client, type InStatement, type Transaction, type TransactionMode } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import * as schema from "./schema";

export function databaseUrl() {
  return process.env.DATABASE_URL ?? "file:./data/wepaid.db";
}

/** libsql creates the .db file but not its folder; do that for file: URLs. */
function ensureDirectoryFor(url: string) {
  if (!url.startsWith("file:")) return;
  const filePath = url.slice("file:".length);
  if (filePath === ":memory:" || filePath.startsWith(":memory:")) return;
  mkdirSync(dirname(resolve(filePath)), { recursive: true });
}

const isMemory = (url: string) => url.includes(":memory:");
/** A local SQLite file (not a remote libSQL server, not an in-memory database). */
const isLocalFile = (url: string) => url.startsWith("file:") && !isMemory(url);

/** How long a statement waits for a lock held by another process before SQLITE_BUSY. */
const BUSY_TIMEOUT_MS = 5000;
/** How long anything waits for this process's open transaction before giving up. */
const LOCK_WAIT_MS = 10_000;

/**
 * A FIFO async lock. `acquire` resolves with an idempotent release function
 * once every earlier holder has released, or rejects after `waitMs`.
 */
function createLock(waitMs: number) {
  let tail: Promise<void> = Promise.resolve();
  return async function acquire(): Promise<() => void> {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const previous = tail;
    tail = previous.then(() => held);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Waited ${waitMs}ms for another database transaction to finish (a query on \`db\` inside \`db.transaction\` must use \`tx\`)`)),
        waitMs,
      );
    });
    try {
      await Promise.race([previous, timedOut]);
    } catch (err) {
      void previous.then(release); // give up our turn without blocking whoever is behind us
      throw err;
    } finally {
      clearTimeout(timer);
    }
    let done = false;
    return () => {
      if (done) return;
      done = true;
      release();
    };
  };
}

/**
 * One transaction at a time, and nothing else while it is open — in this process.
 *
 * libSQL runs a local statement synchronously, so single statements and
 * batches can never interleave. Only an interactive transaction, which awaits
 * between its statements, can overlap other work: a write that lands on
 * another pooled connection meanwhile fails at once with SQLITE_BUSY, and a
 * busy timeout would only block the thread the transaction needs in order to
 * finish (a 5 s freeze, then the same error). So an interactive transaction
 * holds this lock until it commits or rolls back, and every other write waits
 * for it asynchronously. Reads skip the queue when they have their own
 * connection (a file in WAL mode: readers never block on the writer); on a
 * single-connection database (:memory: in tests) the transaction holds the
 * only connection, so reads wait too.
 */
function serializeTransactions(client: Client, { readsBypass }: { readsBypass: boolean }): Client {
  const acquire = createLock(LOCK_WAIT_MS);
  const sqlOf = (stmt: InStatement) => (typeof stmt === "string" ? stmt : stmt.sql);
  const locked =
    <A extends unknown[], R>(fn: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      const release = await acquire();
      try {
        return await fn(...args);
      } finally {
        release();
      }
    };
  const releasing = (tx: Transaction, release: () => void): Transaction =>
    new Proxy(tx, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target);
        if (typeof value !== "function") return value;
        const fn = value.bind(target);
        if (prop === "commit" || prop === "rollback") {
          return async () => {
            try {
              return await fn();
            } finally {
              release();
            }
          };
        }
        if (prop === "close") {
          return () => {
            try {
              return fn();
            } finally {
              release();
            }
          };
        }
        return fn;
      },
    });

  return new Proxy(client, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== "function") return value;
      const fn = value.bind(target);
      switch (prop) {
        case "transaction":
          return async (mode?: TransactionMode) => {
            const release = await acquire();
            try {
              return releasing(await fn(mode), release);
            } catch (err) {
              release();
              throw err;
            }
          };
        case "execute":
          return (stmt: InStatement, ...rest: unknown[]) =>
            readsBypass && /^\s*select\b/i.test(sqlOf(stmt)) ? fn(stmt, ...rest) : locked(fn)(stmt, ...rest);
        case "batch":
        case "migrate":
        case "executeMultiple":
        case "sync":
          return locked(fn);
        default:
          return fn;
      }
    },
  });
}

function createDbClient(): Client {
  const url = databaseUrl();
  ensureDirectoryFor(url);
  if (isLocalFile(url)) {
    // `timeout` is libSQL's busy timeout, applied to every pooled connection:
    // for locks held by *other processes* (the seed script, drizzle studio).
    return serializeTransactions(createClient({ url, timeout: BUSY_TIMEOUT_MS }), { readsBypass: true });
  }
  if (isMemory(url)) return serializeTransactions(createClient({ url }), { readsBypass: false });
  // Remote libSQL (Turso): not serialised here. The server runs each batch and interactive
  // transaction itself, so concurrent writers are ordered there; the local serialisation above
  // exists because one local file is shared by every request in this process.
  return createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
}

// Reuse one client across hot reloads in dev (module scope is re-evaluated).
const globalForDb = globalThis as unknown as { __wepaidClient?: Client };
const client = globalForDb.__wepaidClient ?? createDbClient();
if (process.env.NODE_ENV !== "production") globalForDb.__wepaidClient = client;

export const db = drizzle(client, { schema });
export { schema };

/**
 * Pragmas for a local database file, run once at boot (before migrations). WAL lets readers carry
 * on while a transaction writes, and is stored in the file itself, so it holds for every
 * connection. `synchronous` and `busy_timeout` are per connection: libSQL's local client has no
 * hook to run them on each new one, so they apply to the connection that runs this; any other
 * keeps `synchronous=FULL` (safe, a little slower) and the client's own `timeout` option as its
 * busy timeout. No-op for :memory: (tests) and remote libSQL.
 */
export async function configureDatabase() {
  if (!isLocalFile(databaseUrl())) return;
  await client.execute("PRAGMA journal_mode=WAL");
  await client.execute(`PRAGMA busy_timeout=${BUSY_TIMEOUT_MS}`);
  await client.execute("PRAGMA synchronous=NORMAL");
}
