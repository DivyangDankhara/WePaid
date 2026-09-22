# Feature ideation — the ITEM as centre of gravity

Grounding: items have name/category/emoji/purchasePrice/purchaseDate/notes/isArchived only; expenses carry free-text label; no files, no push, no reminders. Vehicle page has no idea of km or when insurance lapses.

## Top 12 (ranked)
1. Renewals & reminders (date-based, repeating, expected amount) — M. New `item_reminders` (itemId, title, dueDate, repeatMonths, expectedAmountMinor, label, lastDoneDate, lastExpenseId). "Mark paid" creates the expense and rolls the date. Category templates (vehicle: Insurance 12m, PUC 6m, Service 6m; appliance: AMC, Warranty). UI: "Coming up" card on item page; "Due soon" strip on /home. Doubles as recurring expenses.
2. Odometer readings + fuel quantity → ₹/km, km/l, km/month — M. New `item_readings` (itemId, date, odometerKm, expenseId); add `expenses.quantityMilli` + `quantityUnit` (l/kg/kwh). Two collapsed fields in expense form for vehicles; ₹/km and km/l tiles; predicts service-due-by-km.
3. Per-item monthly budget with pacing — S. `items.monthlyBudgetMinor`; reuse budget.ts; progress on items cards; "/home: 2 items over budget". Cheapest recurring value.
4. Key facts card (structured details) — S. New `item_facts` (itemId, key, value, expiresOn, sortOrder): reg no., policy no., serial, warranty-till, dealer phone; tap-to-copy; expiry spawns a reminder. Notes placeholder already implies this.
5. Consumable cadence (derived) — S. `labelCadence(rows)` median gap for labels with ≥3 entries: "Gas: every ~41 days · next ~3 Oct". One-tap "remind me".
6. Item timeline (money + non-money events) — M. New `item_events` (kind: note|lent|returned|repaired|moved|other). Tab beside Expenses. Absorbs lending log/checklists.
7. Replace-or-repair signal (derived) — S. Repairs in last 12 months as % of purchase price; show when >25%. Hint under Cost of ownership tile.
8. Category roll-up & compare — S. /items grouped by category with subtotals; vehicles side-by-side on ₹/month, ₹/km.
9. Handover / disposal on archive — S/M. `items.archivedAt, archiveReason, disposalValueMinor, disposedToMemberId`; cost of ownership subtracts resale.
10. Documents & photos — L. New `item_files` + storage adapter (disk volume / Vercel Blob / S3), auth-gated route; later serves expense receipts.
11. Depreciation & resale estimate (user-entered) — S. `items.currentValueMinor, valuedOn`.
12. Seasonal strip (derived) — S. month-of-year heat strip once ≥18 months of data.

## Build first
1. #3 per-item budget (one column, reuse budget.ts). 2. #1 reminders (in-app surfacing first). 3. #2 odometer + quantity. Then #4/#5 near-free; #6/#9 when churn happens; #10 once storage decided.

## Rejected
Per-item ownership shares/custom splits (contradicts philosophy); cost-per-use counters (nobody logs usage); automatic resale valuation via APIs (no trustworthy Indian source).
