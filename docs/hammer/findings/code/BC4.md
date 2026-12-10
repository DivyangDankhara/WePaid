# BC4: DB client, repositories, schema/migrations, concurrency, lifecycle, performance, time zones, currency, startup/health

Scratch evidence lives in `/tmp/claude-0/s/578837205815/scratchpad/bc4/` (scripts `*.mjs`, `eqp.py`, `bulk.py`, logs `s320*.log`, `races.out`).
All destructive work used my own users (`bc4-*@hammer.local`) on the shared server, or copies of the DB served by my own short-lived `next start` on ports 3200–3202 (stopped). The temporary test `src/hammer/BC4/races.test.ts` was deleted after the run; a copy is `/tmp/claude-0/s/578837205815/scratchpad/bc4/races.test.ts` and its output `races.out`.

### BC4-1: Two check-then-act races leave a household with no active owner
- **Severity:** medium
- **Category:** data-integrity, concurrency
- **Where:** packages/core/src/application/use-cases/household.ts:192-202 (`leave`: the owner check uses `ctx.member.role` and a `listActive` read taken before the write); src/infrastructure/repositories/drizzle-household.ts:181-207 (`members.end` ends any active member and never re-checks role or who is left)
- **Steps to reproduce:** (the test interleaves the two requests at an await point, as a network round trip to Turso would)
  1. Race A: owner A and member B. B's "Leave" request loads its context (`role: "member"`) → A's "Make B owner" commits → B's leave runs `members.end`.
  2. Race B: owner A is alone. A's "Leave" passes the "nobody else here" check → B joins with the invite code (A is still the active owner, so B joins as `member`) → A's `members.end` runs.
  3. Copy `/tmp/claude-0/s/578837205815/scratchpad/bc4/races.test.ts` to `src/hammer/BC4/` and run `npx vitest run src/hammer/BC4` (real Drizzle repositories on `:memory:`, one repository call held behind a promise).
- **Expected:** a household with active members always has an active owner. A leave either fails ("Transfer ownership…") or ownership moves first.
- **Actual:**
  - Race A: `members after: [ 'A:member:active', 'B:owner:left' ]`.
  - Race B: `members after: [ 'A:owner:left', 'B:member:active' ]`, and the leave returned `inviteCode: null`.

  In both cases nobody can change settings, rotate the invite code, remove members or correct "member since". `join` only hands ownership to someone who *joins* while nobody active owns the household. So the remaining member gets it back only by leaving and rejoining, which nothing in the UI suggests. Over HTTP against the single local process I could not hit the window in 29 attempts (`race1.mjs`): each request finishes in a few ms and the local driver is synchronous. In production, though, the app runs on Vercel + Turso (docs/deploy.md), with many instances, every query a network round trip, and no in-process lock (client.ts only serialises local files). There the window is one or more round trips wide.
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/bc4/races.out`; `race1.mjs` output (HTTP attempts: transfer 204 / leave 409, or leave 204 / transfer 404, never both).
- **Why it matters:** the household becomes unmanageable. The "Leave" race is a normal sequence: the owner hands over as the member is leaving.
- **Suggested fix:** do the checks inside the `end` transaction. Re-read the leaver's role there and refuse if they are `owner` while another active member exists (`BEGIN IMMEDIATE` already serialises it). In `join`, decide the role after the owner's possible leave, or make `end` promote the earliest active member when the owner leaves and someone remains. Add a repository test for both interleavings.
- **Prior research:** new (ownership-transfer races were addressed for two concurrent *transfers* only, the `transferOwnershipIfOwner` comment).

### BC4-2: Removing a group member while a group expense with them is being saved leaves a non-member owing money inside the group
- **Severity:** medium
- **Category:** data-integrity, concurrency
- **Where:** packages/core/src/application/use-cases/friends.ts:486-511 (`updateGroup` checks balances, then calls `repos.friends.updateGroup`); :533-555 (`createExpense` validates group membership in `validateExpense`, then inserts)
- **Steps to reproduce:** A, B and C are friends in group "Trip". B starts adding a ₹300 group expense split B/C (membership validated) → A saves the group with C removed (C has no balance yet, so the check passes) → B's insert commits. Same test file, 4th case.
- **Expected:** either the expense is refused (C is not in the group) or the removal is refused (C now has a balance).
- **Actual:** `group members [ 'A', 'B' ]` and B's group totals `[{"currency":"INR","owed":15000,"owe":0,"net":15000}]`. C owes ₹150 in a group C is no longer in, which is the state the 409 in `updateGroup` exists to prevent ("the group's totals stop adding up"). C can't open the group (404), so C can't settle it *in the group*.
- **Evidence:** `races.out`; HTTP attempts in `race2.mjs` hit neither order's window locally (see BC4-1 on why Turso widens it).
- **Why it matters:** group balances that can't be cleared from the group screen, for people who aren't on it.
- **Suggested fix:** in the `createExpense`/`updateExpense` transaction, insert the expense only if every participant is still in `friend_group_members` (`insert … select … where (select count(*) …) = n`, or check inside `db.transaction` and throw). In `updateGroup`, run the balance check and the member delete in the same transaction.
- **Prior research:** new.

### BC4-3: An amount typed in INR can be stored after the household switched to JPY (×100)
- **Severity:** low
- **Category:** data-integrity, concurrency, currency
- **Where:** packages/core/src/application/use-cases/expenses.ts:112-128 (`parseAmountOrThrow(amount, ctx.household.currency)` uses the currency from the request's start); household.ts:110-123 (`update` allows INR→JPY while `hasAmounts` is false)
- **Steps to reproduce:** new household in INR with no amounts. A member submits "500" (parsed as 50000 paise) → the owner switches the currency to JPY (allowed: nothing recorded yet) → the insert commits. Test case 3.
- **Expected:** the switch is refused, or the expense is re-parsed or refused.
- **Actual:** `household currency JPY amountMinor 50000 → shown as ¥50000` (the user typed 500).
- **Evidence:** `races.out`.
- **Why it matters:** this is exactly the 100× error the decimals guard exists to prevent. The window is small: a new household, two people acting at once.
- **Suggested fix:** in `expenses.create`/`update`, insert with a guard `where (select currency from households where id = ?) = ?` (or re-read the currency in a transaction). Or make the currency update conditional on `not exists (select 1 from expenses …)` in the same statement.
- **Prior research:** new.

### BC4-4: Boot-time migrations race between instances; the loser stays up, says "Ready" and answers 500 to everything, health included, until restarted
- **Severity:** medium
- **Category:** ops, startup
- **Where:** src/instrumentation.ts:10-15, src/infrastructure/db/migrate.ts:6-9; drizzle-orm `libsql/migrator.js` (reads the last applied migration *outside* the batch, then applies everything newer)
- **Steps to reproduce:**
  1. The race itself, with the same `migrate()` call the app makes: `for run in 1..5: rm m.db; node mig.mjs file:m.db & ×3; wait` (`/tmp/claude-0/s/578837205815/scratchpad/bc4/mig.mjs`).
  2. The consequence for a real server: copy the DB, remove the newest `__drizzle_migrations` row (so 0006 is pending but its table exists, the state a losing instance sees), then run `DATABASE_URL=file:…/broken.db node node_modules/next/dist/bin/next start -p 3201`.
- **Expected:** concurrent boots serialise (one migrates, the others wait and see nothing to do). If a boot does fail, the process exits non-zero so Docker/systemd restarts it, or health turns 503.
- **Actual:**
  1. 3 of 5 runs had a loser: `FAILED: table \`account\` already exists`. In one run a process died on `PRAGMA journal_mode=WAL` with `SQLITE_BUSY` despite the 5 s busy timeout.
  2. The log says `✓ Ready in 87ms`, then `Failed to prepare server LibsqlBatchError: An error occurred while loading instrumentation hook: SQLITE_ERROR: table \`rate_limit\` already exists`. The process keeps running, and `/api/health`, `/api/v1/meta`, `/` and `/login` all return `500 Internal Server Error` (plain text) for as long as it lives. Two real `next start` processes on one fresh DB happened to stagger in my 4 attempts (Next's startup jitter), so step 2 reproduces the end state directly, not the race.
- **Evidence:** `s3201.log` (scratchpad), the `mig.mjs` output above.
- **Why it matters:** docs/deploy.md and the Dockerfile promise "migrations apply on boot". Two replicas (compose `scale`, a rolling update that starts the new container before stopping the old, or PM2 cluster) can leave one replica permanently broken behind a load balancer, serving 500s for a share of requests. Vercel is not affected (it migrates in `vercel-build`).
- **Suggested fix:** wrap the read-and-apply in one `BEGIN IMMEDIATE` (or take a lock row first), so the second instance waits and then sees nothing to do. Catch failures in `register()` and `process.exit(1)`, so the orchestrator restarts the instance rather than leaving a zombie that reports Ready.
- **Prior research:** new (docs/stress-test-2026-09-23.md does not cover boot).

### BC4-5: `/api/health` says `{"ok":true}` for a database with no tables
- **Severity:** medium
- **Category:** ops
- **Where:** src/infrastructure/db/health.ts:7-15 (`select 1`), src/interface/http/controllers/health.ts
- **Steps to reproduce:** `DATABASE_URL=file:…/empty.db SKIP_MIGRATIONS=1 BETTER_AUTH_URL=http://localhost:3201 node node_modules/next/dist/bin/next start -p 3201`, then `curl /api/health`, and sign up via `POST /api/auth/sign-up/email`.
- **Expected:** 503 when the schema is missing or behind the code (the documented 503 "if the database is unreachable" is the only failure it detects).
- **Actual:** health `{"ok":true} 200`. Sign-up `500` with `no such table: user` in the log. On a local file, `select 1` touches no table, so it stays green after the file is deleted, emptied or left unmigrated. Combined with BC4-4, a failed boot shows as a plain-text 500 (not the documented 503 JSON).
- **Evidence:** commands above; `e.log` in the scratchpad.
- **Why it matters:** Docker `HEALTHCHECK` and uptime monitors (the documented uses) stay green while every sign-in fails. `SKIP_MIGRATIONS=1` is exactly the setting where someone else is responsible for migrating, and the health check can't tell whether they did.
- **Suggested fix:** check the schema version. Read the newest `created_at` from `__drizzle_migrations` and compare it with the newest `when` in the bundled `drizzle/meta/_journal.json` (import it at build time), or at least `select 1 from households limit 1`. Return `{ ok, db, schema }` with 503 on a mismatch.
- **Prior research:** docs/product-review.md:55 asked for `/api/health` (added). The schema check is new.

### BC4-6: Every household dashboard loads and folds the whole expense history, so latency grows linearly and one busy household stalls every request on the instance
- **Severity:** medium
- **Category:** performance
- **Where:** packages/core/src/application/use-cases/summaries.ts:271-318 (`dashboard`), :320-336 (`items`), :389-430 (`people`) all call `repos.expenses.rows(householdId)` (src/infrastructure/repositories/drizzle-expenses.ts:62-90: every expense plus every participant row), then aggregate in JS. `repos.expenses.labelSuggestionsByItem`/`distinctLabels` group the whole history on every Home render. libSQL runs local statements synchronously on the event loop.
- **Steps to reproduce:**
  1. Copy the DB (`python3 -I` sqlite backup, read-only), run my own `next start -p 3200` on it, create household "BC4 Perf House" (3 members, 8 items) via the API, and insert 5,000 then 20,000 expenses into the copy (`bulk.py`: 3 years, 20% with participants).
  2. `perf.mjs` (sequential medians), `load.mjs`/`txload.mjs` (concurrency), `page.mjs` (server-rendered pages with a cookie).
- **Expected:** dashboard cost bounded by what is shown (a month, 12 monthly buckets, per-member totals), i.e. SQL aggregates.
- **Actual (median ms, this shared 4-CPU box):**

  | endpoint | 5,000 expenses | 20,000 expenses |
  |---|---|---|
  | `/summary` | 46 | 174 |
  | `/people?range=year` | 43 | 217 |
  | `/items/:id/summary` | 11 | 32 |
  | `/labels` | 13 | 42 |
  | `/expenses` (one page) | 8 | 10 |
  | page `/home` | – | 262 |
  | `/meta` (no DB) | 4 | 3 |

  Concurrency at 5,000: with 30 parallel `/summary`, a `/meta` sent alongside took 1,264 ms (3.7 ms alone). At 20,000: with 10 parallel `/summary`, `/meta` took 1,868 ms. With 60 parallel `/summary`, every other request on the instance (another user's `/me/summary`, 5 expense POSTs, 5 group creations in transactions) waited 11.7 s, which approaches the 10 s `LOCK_WAIT_MS` in client.ts. Server RSS peaked at 538 MB vs 480 MB for the shared server.
- **Evidence:** `perf.mjs`, `load.mjs`, `txload.mjs`, `page.mjs` output (in this file); EXPLAIN shows `rows()` itself is indexed (`SEARCH expenses USING INDEX expenses_household_date_idx`). The cost is in transferring and folding every row.
- **Why it matters:** the seeded year has 439 expenses, so a heavy household reaches 5,000 in a few years, and every Home view pays for the whole history. On Turso (production), each Home/People/Items view also reads every expense row over the network, and the free plan's quota is row reads. On a self-hosted single instance, one household refreshing dashboards slows every other household.
- **Suggested fix:** move the aggregations to SQL. Month/12-month series: `group by substr(date,1,7)` with a date range. Year/all-time totals: `sum()`. Per-item and per-payer: `group by`. Fair share needs only the selected range's rows plus periods. Keep the pure functions for the in-range rows, and cache `distinctLabels` per household. Measure again with `bulk.py` at 20k.
- **Prior research:** docs/stress-test-2026-09-23.md has no data-volume test; new.

### BC4-7: No way to delete an account, a household or personal data, and the schema makes even an operator's delete fail (or cascade into other people's records)
- **Severity:** medium
- **Category:** privacy, data-lifecycle
- **Where:** src/infrastructure/db/schema.ts (`expenses.paid_by_member_id`/`created_by_member_id` → members `restrict`; `shared_expenses.paid_by_user_id`, `settlements.*_user_id`, `shared_expense_shares.user_id` → user `restrict`; `friend_groups.created_by_user_id` → user `cascade`, `shared_expenses.group_id` → friend_groups `cascade`); Better Auth `deleteUser` is off (C13 "Sessions"); no household-delete use case or route.
- **Steps to reproduce:** on a copy of the hammer DB with `PRAGMA foreign_keys=on` (libSQL's default, verified):
  1. `delete from user where id = <sam>`
  2. `delete from households where id = <12B Rosewood>`
  3. `delete from friend_groups where id = <a group Sam is in>`
  4. Count households with no active member.
- **Expected:** a documented path to erase or anonymise a user (DPDP/GDPR), and a way to delete an emptied household.
- **Actual:**
  1. `FOREIGN KEY constraint failed`. Sam paid 77 household expenses and 2 shared ones and has 5 shares.
  2. `FOREIGN KEY constraint failed`: the cascade to `members` is blocked by `restrict` from `expenses`, even though `expenses` itself cascades, so a household can't be removed even by hand.
  3. Succeeds and cascades away every shared expense and settlement in that group for all members. Only the use case's `not exists` guard prevents it, and a future account-deletion that deletes the creator's user row would take the group, and other people's debts, with it via `created_by_user_id … cascade`.
  4. 5 households have no active member, still holding expenses and former members' names. The last leaver's rotated code is the only key (shown once, U10-8), and there is no delete.
- **Evidence:** `fk.db` session in the scratchpad (commands in this finding).
- **Why it matters:** users can't remove their data. An operator answering an erasure request has to hand-write anonymisation SQL. A naive "delete user" either fails or silently destroys other people's group records.
- **Suggested fix:** follow docs/reviews/06-features-platform.md item 8: anonymise the user (name → "Former member", email → tombstone), end memberships, delete `personal_*` and auth rows. Change `friend_groups.created_by_user_id` to `set null` (or restrict), so deleting a creator can never cascade into shared money. Add "delete household" for an emptied household, which deletes `expenses` before `members` in one batch.
- **Prior research:** docs/product-review.md:55 and :131, docs/reviews/06-features-platform.md:3 and item 8 (account deletion needs anonymisation): still open. The household-delete failure and the group cascade are new.

### BC4-8: `PATCH /api/v1/me/profile` with only a currency silently deletes the overall monthly budget
- **Severity:** low
- **Category:** api-contract
- **Where:** packages/core/src/application/validation.ts:206-209 (`monthlyBudget: optionalAmount`), packages/core/src/application/use-cases/personal.ts:~172-186; docs/api.md "Personal ledger" (`PATCH /api/v1/me/profile { monthlyBudget?: "25000", currency }`)
- **Steps to reproduce:** `cur.mjs`. Set `{monthlyBudget:"25000", currency:"INR"}` → `monthlyBudgetMinor: 2500000`. Then `PATCH {currency:"JPY"}`, then `PATCH {currency:"INR"}`.
- **Expected:** PATCH semantics as in `PATCH /items/:id` ("fields you leave out keep their value"), or the docs mark `monthlyBudget` as "send it every time, omitted = cleared".
- **Actual:** `monthlyBudgetMinor: null` after the first currency-only PATCH, and it stays null after switching back. `/me/summary` shows `overall.budget: 0`. `PATCH /me/categories/:id` ("same body") also clears a category budget when `monthlyBudget` is omitted.
- **Evidence:** `cur.mjs` output: `switch JPY no budget field 200 {... "currency":"JPY","monthlyBudgetMinor":null}`.
- **Why it matters:** `/api/v1` is frozen for the mobile app, and a mobile "change currency" control that sends only what changed wipes the user's budget without warning.
- **Suggested fix:** treat `undefined` as "keep" and `null`/`""` as "clear" (as items do), or document full-replace semantics with the `?` removed.
- **Prior research:** new.

### BC4-9: Label matching mixes Unicode folding (JS) with ASCII-only `lower()`/`LIKE` (SQLite), so non-English labels count one way and filter another
- **Severity:** low
- **Category:** correctness
- **Where:** src/infrastructure/repositories/labels.ts:9 (`label.toLowerCase()`), drizzle-expenses.ts:19 (`lower(label) = lower(?)`), :163-175 (`matchLabel`), like.ts (SQLite `LIKE` is case-insensitive for ASCII only)
- **Steps to reproduce:** `uni.mjs`. In my household, add expenses labelled `Épicerie`, `Épicerie`, `épicerie`, `ÉPICERIE` (one note "Café du coin"), then read `/labels`, `/expenses?label=…`, `/expenses?q=…` and `/items/:id/summary`.
- **Expected:** one label everywhere ("matched without regard to case", docs/api.md "Labels"): 4 rows under it in every view.
- **Actual:** `épicerie` is saved as typed, not canonicalised (`ÉPICERIE` is, because only `É` survives `lower()`). `/labels.all` and the item breakdown fold all of them: `["Épicerie",4]`. `?label=Épicerie` returns 3 rows and `?label=épicerie` returns 1. `?q=café` finds 2 rows, `?q=CAFÉ` finds 0.
- **Evidence:** `uni.mjs` output.
- **Why it matters:** tapping a breakdown row that says 4 lists 3. A non-English household (the currency list covers EUR) builds duplicate labels.
- **Suggested fix:** store a normalised `label_key` (JS `toLowerCase()`, or `toLocaleLowerCase` + NFC) and filter and group on it, or do all folding in one place. Document that `q` is ASCII-case-insensitive only, or add a folded search column.
- **Prior research:** new (the `%`/`_` escaping is correct, verified).

### BC4-10: Some server-side dates still come from the server clock, not the household's zone
- **Severity:** low
- **Category:** correctness, time-zone
- **Where:** packages/core/src/domain/dates.ts:66-68 (`latestEntryDateISO` = server "tomorrow", used by every entry-date validator in validation.ts:18-23); dates.ts:140-153 (`formatDate`/`formatMonth` decide "show the year" from the server's `new Date()`); src/ui/web/screens/app/settings.tsx:36-38 and profile.tsx:75 (`toISODate(m.joinedAt)` fallback in server-local time); scripts/seed.ts:262 and :427-429 (`todayISO()` without a zone, while the demo household is Asia/Kolkata)
- **Steps to reproduce:** `tz.mjs`: create a household in America/Los_Angeles at 20:06 UTC (LA 12:06, household `today` = 2026-12-08). `POST /expenses` dated 2026-12-09 returns 201, and 2026-12-10 returns 400. Personal expense dated 2026-12-09 returns 201.
- **Expected:** AGENTS.md: "Server-side 'today' is always the household's … never the server clock". The bound should be the household's (or ledger's) today, plus at most the one-day grace the comment intends for people east of the household.
- **Actual:** the bound is the server's tomorrow, so a household west of UTC can always record its own tomorrow. Between 00:00 UTC and its UTC offset (e.g. 00:00–08:00 UTC for LA) it can record the day after tomorrow, since the server is already on the next date. On the last day of a month this files expenses into next month's dashboard. Around New Year, server-rendered dates in a zone ahead of UTC (IST from 18:30 UTC on 31 Dec) show the wrong "with year / without year" form. The seed's "today" rows land on the household's yesterday after 18:30 UTC. All small, but each contradicts the rule.
- **Evidence:** `tz.mjs` output: `household today 2026-12-08`, `POST date 2026-12-09 201`, `POST date 2026-12-10 400`.
- **Why it matters:** future-dated household expenses distort "this month"; the rule in AGENTS.md is stated as absolute.
- **Suggested fix:** pass the context's zone into validation (`entryDate(zone)` built per request in the use case), with `latestEntryDateISO(now, zone)` = household today + 1. Pass `now`/zone to `formatDate`/`formatMonth` from the screen. Use `todayISO(now, "Asia/Kolkata")` in the seed.
- **Prior research:** U08-9/U20-11 cover the *client* date picker; this is the server side, new.

### BC4-11: Schema and indexes: unindexed `settlements.group_id` and `lower(email)` lookups, no DB-level guards for dates, currencies or enums
- **Severity:** low
- **Category:** performance, data-integrity
- **Where:** src/infrastructure/db/schema.ts (settlements indexes; `user.email`; `expenses.date`, `*.currency`, `split_mode`, `role`, `status`); drizzle-friends.ts:53-55 (`findUserByEmail`), :385-403/:333 (`groupBalanceSource`, `deleteGroup`, `listSettlements` with `groupId`)
- **Steps to reproduce:** `python3 -I eqp.py copy.db` (EXPLAIN QUERY PLAN for 26 query shapes taken from the repositories, on a read-only copy of the hammer DB).
- **Expected:** index lookups for per-request queries; CHECKs for invariants the app relies on.
- **Actual:**
  - `select * from settlements where group_id=?` → `SCAN settlements`. This runs on every group page (`groupBalanceSource`), every group delete and every `/settlements?group=`.
  - `select * from user where lower(email)=?` → `SCAN user`, on every friend request.
  - Everything else is indexed (household/date, item/date, payer/date, participants, friendships multi-index OR, shares by user, sessions, rate limits). Lists still use a temp B-tree for the `created_at` tiebreak (cheap).
  - No CHECK on `date` format (`YYYY-MM-DD`), on `currency` (any text), or on `split_mode`/`role`/`status` (TypeScript-only enums). `amount_minor` has no upper bound at DB level (validation caps it at 1e11).
- **Evidence:** `eqp.py` output (scratchpad).
- **Why it matters:** both scans grow with the whole user base, not with the household. Text-typed invariants are only as strong as every writer (seed, scripts, hand fixes, future endpoints), and month grouping by `substr(date,1,7)` silently misfiles a bad date.
- **Suggested fix:** `index("settlements_group_idx").on(t.groupId)`; store emails lower-cased (Better Auth already normalises on sign-up, so compare `email = ?`) or add an expression index; add `check(date glob '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')`, `check(currency in (…))` and enum CHECKs in one additive migration (backward compatible: existing rows already conform; verify with the same queries first).
- **Prior research:** new.

### BC4-12: DB client details that don't match their comments (per-connection pragma, remote driver has no serialisation)
- **Severity:** polish
- **Category:** ops, docs
- **Where:** src/infrastructure/db/client.ts:170-181 (`configureDatabase`), :155-160 (remote branch)
- **Steps to reproduce:** open the copy with `@libsql/client` (`timeout: 5000`), run the three pragmas from `configureDatabase`, open a transaction (which borrows a second pooled connection), and read `PRAGMA synchronous` on each connection.
- **Expected:** the comment says WAL + `synchronous=NORMAL` + busy timeout are set "at boot".
- **Actual:** `journal_mode=WAL` is persistent, and the busy timeout is applied by the client option on every connection. `synchronous=NORMAL` is per connection, though, so only the one pooled connection that ran it gets it: `tx conn synchronous 1`, `other conn synchronous 2` (FULL). That's harmless for safety (FULL is stricter) but the stated tuning isn't what runs. The remote (Turso) branch returns the bare client with none of the transaction serialisation the long comment describes. That's correct for a remote server, but it means the guarantees the repositories lean on (e.g. "a second concurrent create waits", drizzle-household.ts:31) come from Turso's `BEGIN IMMEDIATE` handling, which this repo never tests (tests and hammer use local files). I could not verify Turso behaviour from here.
- **Evidence:** the snippet output above.
- **Why it matters:** these comments are what a maintainer reads when debugging contention; the production path is the untested one.
- **Suggested fix:** set `synchronous` per connection (libSQL has no connect hook; either drop the claim or run it via the `PRAGMA` on each borrow), and add a note plus a CI job against `sqld`/Turso for the transactional repositories.
- **Prior research:** new.

### Checked and found sound (no finding)
- **Parallel duplicates via the API** (`par.mjs`): 12 parallel first visits to `/me/categories` create one profile with 11 starter categories. Of 8 parallel household creates, one 201 and seven 409. Of 8 parallel joins, one 201 and seven 409. Of 6 parallel leaves, one 204 and five 403. Of 6 parallel rejoins, one 201 and five 409. Two simultaneous transfers, conditional `end`, and `deleteGroup`'s single-statement guard are correct.
- **Transactions** use `tx` throughout (no `db` inside `db.transaction`, so no 10 s self-deadlock). Expense + participants and shared expense + shares are written atomically (batch/transaction). FKs are on in every libSQL connection (`PRAGMA foreign_keys` = 1).
- **N+1:** none. Relational queries compile to one statement, friends overview looks up unknown counterparties in one query, and `resolveParticipants` reads once.
- **LIKE escaping** of `%`, `_` and `\` is correct in all three ledgers.
- **Migrations 0001–0006** are additive only (create table/index, `ADD COLUMN … DEFAULT`, `INSERT … SELECT` backfill), so each is compatible with the previous release as docs/deploy.md requires. `drizzle-kit generate` against a scratch copy of `drizzle/` reports "No schema changes", and `drizzle-kit check` reports "Everything's fine": snapshots match schema.ts.
- **Time zones in use cases:** create/join/leave/remove, every summary and the personal ledger use the household's (or ledger's) zone with one clock read per request; `/me/summary` returned `daysElapsed: 9` for Asia/Kolkata at 20:03 UTC on 8 Dec (`cur.mjs`).
- **Currency:** household summaries are single-currency, friend balances are per currency and never netted, and the personal "paid for household" sums only households in the current currency (documented).
