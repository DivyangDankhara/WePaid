# Implementation review (npm run check passes: lint, tsc, 68 unit tests)

## 1. Architecture (load-all + pure aggregation)
Right call. ~2–10k rows/year; degrades only around 300–500k rows/household. Wasted work: item page loads ALL rows then filters (items/[id]/page.tsx:55); profile loads everything; home fires 5 parallel + 1 sequential query. If ever needed: SQL GROUP BY substr(date,1,7)/item_id (~1 day). Verdict: don't do now; add optional {itemId, from} filter to getExpenseRows.
BUG: expenses/page.tsx:192–198 filteredTotal matches q on label only; getExpenses matches label OR note → header total disagrees with list when searching notes.

## 2. Data model — edge cases
- MUST FIX: updateExpense re-runs validateRefs which rejects archived items and departed payers → editing date/amount of any old expense on an archived item or paid by someone who left FAILS (ExpenseSheet even injects the archived item). Accept unchanged itemId/paidByMemberId regardless.
- MUST FIX: currency class change — updateHousehold/updatePersonalBudget swap the code while minor units stay: INR→JPY turns ₹1,500.00 into ¥150,000. Block class changes once expenses exist. amountString parses with default INR → JPY households accept "1500.5" client-side then fail server-side.
- BUG: home/page.tsx:261 formats personalMonth with the HOUSEHOLD currency (me/page.tsx handles mismatch correctly).
- Timezone: server pages use server clock; on Vercel/UTC "this month" flips 5.5h late; expense-form max={todayISO()} is server-rendered → hydration mismatch / today un-pickable; relativeDay in client list has same SSR/CSR split; presenceOf founder detection depends on server TZ. Fix: tz cookie + todayISO(now, tz) via Intl; set max in the mount effect.
- Member rejoin resets joinedAt/clears leftAt → absence gap vanishes; returning founder loses founder status. Acceptable; document or add membership intervals.
- One-household-per-user only enforced by app checks (no partial unique index). Low risk.

## 3. Authorization & security
requireMember + householdId scoping consistent; tests prove isolation. Notes: personal ledger requires household membership (locks users out after leaving) → use requireUser with currency fallback. Invite code 40 bits, unbiased; no throttle on joinHousehold (cheap per-IP limiter). cookieCache 5 min → revoked sessions linger ≤5 min. CSRF: behind a reverse proxy add experimental.serverActions.allowedOrigins mirrored from TRUSTED_ORIGINS or actions 403. OVER-SHARING: expenses/page.tsx:227 passes getAllMembers rows incl. user.email into a client component → departed members' emails ship to every browser; map to {id, displayName}. No updatedBy/audit trail.

## 4. Forms & client
register on Base UI Input works but no defaultValue → SSR renders empty fields until hydration (settings-forms:54, account-forms:40, item-form:101). Chip pickers `<button role="radio">` lack roving tabindex/arrow keys; emoji picker uses role="listbox" with <button role="option"> — invalid ARIA. Use Base UI RadioGroup/Radio with render; aria-pressed buttons in role="group" for emoji. Button Link-cloning: {...props} overrides link onClick/className order, drops disabled → a tiny LinkButton is clearer. Good: device-side today via effect, key resets, field errors mapped.

## 5. Performance & UX plumbing
revalidatePath("/", "layout") after every mutation nukes the router cache → "use cache" + cacheTag("household:"+id) + revalidateTag (1 day; biggest perceived-speed win). No optimistic UI (useOptimistic on delete = 1h). loading.tsx missing under /expenses and /items/[id] (generateMetadata blocks streaming). Recharts ~100kB gz on first page → next/dynamic ssr:false or ~40 lines inline SVG. Join getLabelSuggestionsByItem into Promise.all.

## 6. Testing
Well covered: money, months, pro-rating, budget, actions with isolation, E2E exact paise. Untested: edits on archived/departed (would have caught bug 1); currency class change; role checks on updateHousehold/transferOwnership/regenerateInviteCode; TZ/month boundary; concurrent join; migrations on a real DB copy; q-filter mismatch. E2E flakiness: shared seeded DB accumulates joiner users; networkidle; msedge channel blocks Linux CI; readStat breaks on compact notation → globalSetup with db:seed --fresh against temp DATABASE_URL.

## 7. Ops
MUST FIX: @libsql/client defaults journal_mode=delete, busy_timeout=0 → any concurrent access (seed, Studio, backup copy) yields SQLITE_BUSY; mid-write copies corrupt. Run PRAGMA journal_mode=WAL; busy_timeout=5000; synchronous=NORMAL for file: URLs in src/db/index.ts. No backup/restore/export/healthcheck → scripts/backup.ts (VACUUM INTO), /api/health, HEALTHCHECK, CSV export. Dockerfile COPY . . — verify .dockerignore excludes .env/data/e2e/.auth. Vercel: resolve(cwd,"drizzle") needs outputFileTracingIncludes. No env validation at startup → zod check in instrumentation.ts.

## 8. Top 10 (value ÷ effort)
1. MUST allow unchanged archived item/departed payer on edit — actions/expenses.ts + test (30 min)
2. MUST WAL + busy_timeout — db/index.ts (15 min)
3. MUST block decimal-class currency changes; currency-aware amountString (2 h)
4. Fix home personal-currency + q-filter total (1 h)
5. Backup script, /api/health, HEALTHCHECK, .dockerignore audit (2 h)
6. MUST if UTC hosts: tz-aware today + effect-set max (half day)
7. Personal ledger without membership (half day)
8. defaultValue on registered inputs; Base UI RadioGroup chips; emoji ARIA (half day)
9. Tagged caching + narrower revalidation; per-route loading.tsx; optimistic delete (1 day)
10. Test gaps + E2E isolation (1 day)
Nice-to-have: CSV export, membership intervals, serverActions.allowedOrigins, strip emails from client props, dynamic Recharts.
