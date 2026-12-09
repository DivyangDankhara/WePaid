# BC1: pure domain maths (dates, stats, split/balances, budget, cost of ownership) and settlements end to end

Method: property tests with independent reference implementations, in temporary files under `src/hammer/BC1/` (deleted afterwards):
- dates: 20,000 random instants × 11 zones (Kiritimati, Pago_Pago, New_York, London, Lord_Howe, Kathmandu, Chatham, Apia, St_Johns…) against an `Intl.formatToParts` reference, plus hand-picked DST and New Year instants; 20,000 month keys for `monthRange`/`shiftMonthKey`; 50,000 random `Y-M-D` strings for `isValidISODate`; 20,000 `addDaysISO` cases.
- stats: 4,000 random households (1–6 members, 1–3 stays each, same-day rejoins, explicit participant lists, ranges) for `presenceFromPeriods` + `memberTotals`, compared with a reference that splits each expense on its own; 2,000 more for `itemTotals`, `rankItems`, `itemMemberMatrix`, `monthlySeries`, `labelBreakdown`.
- split and balances: 100,000 `splitEqually` cases; 3,000 random worlds of expenses and settlements in 1–3 currencies against a pairwise ledger (mirror, netting to zero, no zero entries).
- budget: 50,000 random `budgetStatus` cases (2000–2100, today before, inside or after the month) and 2,000 `categorySpend` cases.
- API end to end: four of my own users (`bc1-1…4@hammer.local`), all friends, one group. Four random scenarios of 70 operations each: equal and exact shared expenses in INR/USD/JPY/EUR, edits, deletes, settlements in both directions including over-settlement and other currencies, settlement deletes. After each, `/balances`, `/friends` and `/groups/:id` were compared with an independent ledger for every pair and currency: **0 mismatches in 288 checks**.

### BC1-1: With no household, the personal ledger runs on India time, so people elsewhere see today's spending as "Yesterday" and the month changes hours early
- **Severity:** medium
- **Category:** correctness, time-zone
- **Where:** packages/core/src/application/use-cases/personal.ts:27-29 (`ledgerTimeZone` → `DEFAULT_TIME_ZONE` = "Asia/Kolkata"), used by summaries.ts:466 (`/me/summary` today, month, budget days) and `app.personal.timeZone` → src/ui/web/screens/app/me-expenses.tsx:39,93 (`relativeDay` in `personal-expense-list.tsx:73`)
- **Steps to reproduce:**
  1. Sign up a user who never joins a household (`bc1-4@hammer.local`). AGENTS.md says the personal ledger and friends work with no household.
  2. In a browser in America/New_York (Playwright `timezoneId`), at 15:09 EST on 8 Dec, open `/me/expenses/new`. The date field defaults to the device's `2026-12-08`. Add an expense with that date (I used `POST /api/v1/me/expenses {date:"2026-12-08"}`).
  3. Open `/me/expenses`. Then `GET /api/v1/me/summary`.
- **Expected:** "Today" is the user's own day. The current month and the budget's days elapsed/left follow it.
- **Actual:** the list files the expense under **"Yesterday"**, and an expense dated 2026-12-09 (the user's tomorrow) shows as "Today". `/me/summary` returns `"today":"2026-12-09","timeZone":"Asia/Kolkata"`, `daysElapsed: 9`, `daysLeft: 22`. The New York user is still on 8 Dec. For anyone west of India the personal month rolls over 5.5 to 13.5 hours early (from 13:30 on the last day of the month in New York). Budget pacing ("days left", "a day for N days", "watch") is a day out every evening.
- **Evidence:** screenshot `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BC1/personal-ny-yesterday.png` ("Yesterday · lunch in NY today ¥500" under "Today ¥27,900"). Script `/tmp/claude-0/s/578837205815/scratchpad/BC1/tz.cjs`.
- **Why it matters:** this affects every user outside IST who uses WePaid only for personal and friends' spending, or before joining a household. The first thing they record shows up under the wrong day.
- **Suggested fix:** give the personal profile a `timeZone`, set from the device on first use (`Intl.DateTimeFormat().resolvedOptions().timeZone`, sent by the web and the app) and editable on /account. Use it in `ledgerTimeZone` before the household fallback, or at least instead of the India default. This is an additive field, so `/api/v1` stays compatible.
- **Prior research:** new. C44-6 covers picking the wrong *former* household's zone, and C44-4 the INR default currency with no household. The zone default for never-householded users is not covered by either.

### BC1-2: Re-saving an equal-split shared expense without changing anything moves the odd paisa to someone else
- **Severity:** low
- **Category:** correctness, data-integrity
- **Where:** src/infrastructure/repositories/drizzle-friends.ts:264,276 (`shares` loaded with no `orderBy`, so SQLite returns them in `(expense_id, user_id)` index order, i.e. sorted by user id); src/ui/web/components/friends/shared-expense-form.tsx:83-95,182 (the edit form re-sends participants in that order); packages/core/src/application/use-cases/friends.ts:236-240 + domain/split.ts:21-30 (the remainder goes to the front of the list)
- **Steps to reproduce:**
  1. As bc1-1: `POST /api/v1/shared {paidByUserId:<u1>, amount:"1", currency:"INR", splitMode:"equal", participants:[u1,u2,u3]}`. Shares: User1 34, User2 33, User3 33.
  2. As bc1-2, open `/friends/expenses/<id>` and press **Save changes** without editing anything.
  3. `GET /api/v1/shared/<id>`.
- **Expected:** split.ts's own promise: "the same inputs always give the same parts, which keeps a re-save from shuffling who pays the odd unit".
- **Actual:** after the no-op save the shares are User3 **34**, User2 33, User1 **33**. User3's balance with User1 changes by ₹0.01 and the toast says "Expense updated". Any participant's edit (a typo in the note) does the same. The person who carries the remainder is now whoever has the alphabetically first user id.
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/BC1/ui-order2.cjs` output: `before [["BC1 User3",33],["BC1 User2",33],["BC1 User1",34]]` → `after UI save with no change [["BC1 User3",34],["BC1 User2",33],["BC1 User1",33]]`. Same result through the API alone with `order.cjs`.
- **Why it matters:** amounts change without anyone editing them, and a balance changes that someone may already have settled to the paisa. Two clients that order participants differently (web vs a future mobile editor) will keep moving it back and forth.
- **Suggested fix:** in equal mode, keep the existing allocation when the amount and the set of participants are unchanged. Alternatively, define the remainder order on the server (payer first, then a stable key such as share insertion order stored in a `position` column), and never take it from the request order. Add `orderBy` to the `shares` relation so reads are deterministic.
- **Prior research:** new.

### BC1-3: Cost of ownership counts calendar months touched, so buying on the 30th instead of the 1st halves the monthly figure
- **Severity:** low
- **Category:** correctness
- **Where:** packages/core/src/domain/stats.ts:365-397 (`costOfOwnership`) → dates.ts:109-113 (`monthsBetween`: `(ty-fy)*12 + (tm-fm) + 1`)
- **Steps to reproduce:** in my own household (Pacific/Kiritimati, today 2026-12-09), `POST /api/v1/items` four times with `purchasePrice:"120000"` and purchase dates 2026-11-30, 2026-12-01, 2025-12-31 and 2026-01-01. Then `GET /api/v1/items/:id/summary` for each.
- **Expected:** a per-month figure that reflects how long the thing has been owned: about the same for purchases one day apart.
- **Actual:**
  | purchase date | days owned | months | perMonth |
  |---|---|---|---|
  | 2026-11-30 | 9 | **2** | ₹60,000 |
  | 2026-12-01 | 8 | **1** | ₹1,20,000 |
  | 2025-12-31 | 343 | **13** | ₹9,230.77 |
  | 2026-01-01 | 342 | **12** | ₹10,000 |

  Every month boundary the item crosses adds a full month, so the figure is inflated by up to one month: 2× for a new item, about 8% after a year.
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/BC1/items.cjs` output (the `ownership` objects above).
- **Why it matters:** "₹X / month incl. purchase" is the item page's headline figure. Two identical laptops bought a day apart show different costs.
- **Suggested fix:** count elapsed months, not months touched: `max(1, round(days / 30.44))`, or whole months elapsed plus a fraction. Keep the ≥1 floor. Add a test for the 30 Nov / 1 Dec pair.
- **Prior research:** BU1 (ui/BU1.md, cost-of-ownership tile) covers a purchase price with no date being spread from the first expense. This month-counting issue is new.

### BC1-4: The budget says "₹0 a day" while money is left, and JPY rounds the daily figure down to ¥100
- **Severity:** low
- **Category:** correctness, copy
- **Where:** packages/core/src/domain/budget.ts:56 (`perDayLeft = floor(remaining / daysLeft / unit) * unit`, `unit` defaulting to 100); summaries.ts:491 and categorySpend (budget.ts:88) never pass a currency-specific unit; src/ui/web/screens/app/me.tsx:41 prints it
- **Steps to reproduce:** as bc1-4 (personal currency JPY): `PATCH /api/v1/me/profile {currency:"JPY", monthlyBudget:"30000"}`, add a ¥27,900 personal expense, then open `/me` (390×844).
- **Expected:** "¥2,100 left · ¥95 a day for 22 days", or no per-day figure when it rounds to nothing.
- **Actual:** "**￥2,100 left · ￥0 a day for 22 days**". `overall.perDayLeft: 0`, `remaining: 2100`, `daysLeft: 22`. `unit = 100` treats ¥100 as "one unit" (JPY has no minor units), and for every currency any remainder under one whole unit per day shows as zero (₹10 left over 23 days → "₹0 a day").
- **Evidence:** screenshot `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BC1/jpy-per-day.png`; `budget.cjs` output `{"budget":30000,"spent":27900,"remaining":2100,…,"daysLeft":22,"perDayLeft":0,…}`.
- **Why it matters:** "0 a day" reads as "you can't spend anything" while the user is still under budget.
- **Suggested fix:** pass `10 ** minorUnitsFor(currency)` as `unit` (1 for JPY). In me.tsx, when `perDayLeft === 0 && remaining > 0`, show "{remaining} left for {daysLeft} days" instead of a per-day figure.
- **Prior research:** new.

### BC1-5: An expense dated while nobody was a member is charged to no one, so the API's deltas don't sum to zero
- **Severity:** low
- **Category:** correctness, api-contract
- **Where:** packages/core/src/domain/stats.ts:288-307 (`memberTotals`: `if (roster.length === 0) continue;`). The docstring at :250 says "Every rupee is charged to somebody, so the members' deltas sum to zero."
- **Steps to reproduce:** (domain level; the live path needs real elapsed days)
  ```ts
  memberTotals([{ id:"e", itemId:"i", paidByMemberId:"b", amountMinor:10000, date:"2026-04-15", label:null }],
    presenceFromPeriods([{ id:"a", periods:[{ startDate:"2026-01-01", endDate:"2026-03-31" }] },
                         { id:"b", periods:[{ startDate:"2026-05-01", endDate:null }] }]))
  ```
  Real-life path: the sole member leaves, then rejoins (or someone else joins with the rotated code) weeks later, and back-dates an expense into the empty weeks. Validation allows any date from 2000 to tomorrow.
- **Expected:** the expense is charged to someone (the payer, or whoever was present nearest that date), or the date is refused.
- **Actual:** `{"total":10000,"fairShare":0,"members":[{"memberId":"b","paid":10000,"fairShare":0,"delta":10000,…},{"memberId":"a",…,"delta":0}]}`. Deltas sum to +10,000. Apart from this, the 4,000 random households matched an independent per-expense reference exactly: shares, paid, totals, leftover paisa, same-day rejoin and departed members. Every disagreement on "sum to zero" (1,226 of 4,000 households, from my generator's frequent gaps) came from this branch.
- **Evidence:** temp test `stats.test.ts` "gap" output above.
- **Why it matters:** only `/api/v1/summary` and `/api/v1/people` (`fairShare`, `delta`) expose it, since the web UI no longer shows fair share (product decision, Oct 2026). A mobile client that trusts "deltas sum to zero" would show an imbalance.
- **Suggested fix:** when nobody is present, charge the payer (the expense is effectively theirs), and fix the docstring. Optionally reject household expenses dated in a stretch when the household was empty.
- **Prior research:** new. BC2-2 is a different participants issue (back-dated "everyone active today").

### BC1-6: Domain helpers keep their guarantees only for inputs that callers pre-filter (test gap)
- **Severity:** polish
- **Category:** test-gap
- **Where:** packages/core/src/domain/split.ts:21-30, :33-36; dates.ts:84-88, :100-104, :121-126
- **Steps to reproduce:** temp tests `split.test.ts`, `dates.test.ts`.
- **Actual:**
  - `splitEqually(-10, 3)` → `[-3,-3,-3]`: the sum is −9, not −10. 8,368 of the 100,000 random cases broke "sum = total", and every one had a negative total, because `Math.trunc` makes the remainder negative. Non-negative totals were always right: sum exact, spread ≤ 1, front-loaded, up to `MAX_SAFE_INTEGER`.
  - `splitEquallyBy(100, ["a","a","b"])` → `{a:33, b:33}`: a duplicate id loses ₹0.34.
  - `isValidISODate`, `monthRange` and `shiftMonthKey` go wrong for years 0001–0099, because `new Date(y, …)` maps two-digit years to 19xx (`isValidISODate("0050-06-15") === false`, `shiftMonthKey("0050-01", 1) === "1950-02"`).

  None is reachable today: amounts are > 0 (`parseMinor("-100")` → `negative`), the server rejects duplicate participants, and dates start at 1950/2000.
- **Why it matters:** the comments promise "always". A future refund or credit feature, or a client-side caller that doesn't dedupe, would quietly break the books.
- **Suggested fix:** in `splitEqually`, split `Math.abs(total)` and re-apply the sign, and throw on non-integer or negative `count`. In `splitEquallyBy`, throw on duplicate ids. Build dates with `Date.UTC` + `setUTCFullYear(y)`, as `addDaysISO` already does. Add these cases to `split.test.ts`/`dates.test.ts`.
- **Prior research:** new.

### Checked and found sound (no finding)
- **`todayISO`/`startOfYearISO` with a zone:** 20,000 random instants × 11 zones match the `Intl` reference. Also correct at the Lord Howe 30-minute DST changes, London/New York changes, Kathmandu +5:45 at New Year, Kiritimati already in 2027 and Pago Pago still in 2026.
- **Month maths for years ≥ 1000:** `monthRange` gives 28/29/30/31 days correctly (2000 and 2024 leap, 2100 not), and `shiftMonthKey`/`lastNMonthKeys` cross year boundaries. `addDaysISO` matches the UTC reference over 1970–2100. `isValidISODate` rejects 2026-02-30, 2100-02-29 and month 13, and accepts 9999-12-31. `resolveMonth` keeps months between 2000-01 and next December.
- **Server-clock use** in core/application/infrastructure: every use case reads `new Date()` once and passes the household's or ledger's zone. What remains (`latestEntryDateISO`, the `formatDate`/`formatMonth` year check, `toISODate` fallbacks) is already BC4-10; I confirmed it (TZ=UTC, 2026-12-31T20:00Z, India: `formatDate("2027-01-01")` → "1 Jan 2027" while `startOfYearISO` is 2027-01-01). Legacy `presenceOf` uses the server-local calendar, but only for members with no periods, and the seed and use cases always create periods.
- **Stats:** `itemTotals`, `rankItems` (shares sum to 1), `itemMemberMatrix` (grand, item and member totals), `monthlySeries` (zero-filled, year wrap) and `labelBreakdown` (total preserved, one bucket per case-folded label) all match references. Empty inputs give zeros and empty lists.
- **Balances:** A's view always mirrors B's, every currency nets to zero across users, settlements pay down only their own currency, over-settlement flips the sign (see C13-1, reported privately), self-settlement makes no edge, and no zero entries remain. `balanceList`/`totalsByCurrency` ordering is stable.
- **Budget:** daysInMonth, daysElapsed, daysLeft, projected, pace and remaining match the reference in 50,000 cases, including today before, inside or after the month and in another year. A past month shows a full month, a future month shows 0 elapsed. `categorySpend` sums only the month and sorts over-budget categories first, then by spend.
- **Settlements end to end:** 0 mismatches over 4 random API scenarios (see Method). Participant removal is BC2-1, and C13-1 is reported privately.
- **Items:** an archived item still counts in Items year and all-time totals and in its own summary. `?month` drives the item's month and "year to that month" figures. The Items list (to today) and the item page (to the end of the month) disagree about future-dated expenses, which is BC2-8. A purchase price with no date is BU1.

Test data left: users `bc1-1…4@hammer.local` (password `hammer-pass-123`), household "BC1 house" (owner bc1-1, Pacific/Kiritimati, four laptop items), groups "BC1 trip *", and bc1-4's JPY personal ledger. Shared expenses and settlements were deleted, so all balances are square.
