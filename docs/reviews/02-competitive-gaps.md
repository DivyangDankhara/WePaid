# Competitive feature-gap review

Code facts: expenses have no currency/attachment/recurrence columns; items only name/category/emoji/purchase/notes/archived; PWA = manifest only; one household per user; any member can edit/delete anyone's entry, no audit trail; budgets only on personal ledger.

## Feature matrix (Sharehold vs Splitwise-class / YNAB-class / Indian trackers / Home-asset apps)
- Shared ledger who paid ✓ · Per-expense splits/settle-up ✗ by design · Asset-tagged expenses + cost of ownership ✓ (only HomeZada comes close) · Tenure-pro-rated fair share ✓ unique
- Recurring ✗ (all competitors ✓) · Receipts ✗ · CSV/Excel export ✗ · Notifications/reminders/activity feed ✗ · Multi-currency per expense ✗ · Bank/UPI import ✗ · Offline ✗ (manifest only) · Category budgets ✓ personal only · Rollover/goals/income ✗ · Net worth ✗ · Maintenance/warranties ✗ · Comments ✗ · Multiple households ✗ · Self-hosted ✓ (only Actual Budget)

## (a) Table-stakes gaps (ranked)
1. Recurring expenses (insurance, EMI, maid, cylinder, DTH, society) — High, M (rules table + materialise-on-request, no cron)
2. Activity feed + notifications + edit history (anyone can silently edit/delete) — High for trust, S feed / M push
3. CSV/Excel export — Med-High, S
4. Receipt/invoice photos — Med (High with items), M
5. Offline/queued add (no service worker) — Med, M–L
6. Multiple households per account — Med, M
7. UPI/bank import — PWA can't read SMS; cheap version: import PhonePe/GPay/bank CSV with item mapping — M
8. Comments on expenses — Low-Med, S
9. Per-expense currency — Low, M

## (b) Item-centric gaps vs home-asset apps
1. Warranty/AMC/insurance/PUC expiry per item with "due in 12 days" — High, S/M
2. Maintenance schedules (service every 6mo/10k km, AC pre-summer, RO filter) — High, M (Centriq shut down Jan 2026 — open niche)
3. Documents & identifiers (RC, policy PDF, serial) — Med, M
4. Usage readings → ₹/km — Med-High, M
5. Disposal/resale & depreciation — Med, S
6. Item photos, sub-items — Low, S

## (c) Personal-budgeting gaps vs YNAB-class
1. Household item budgets (budget.ts exists but personal only) — High, S
2. Income + left-to-spend of salary / savings rate — Med-High, M
3. Budget rollover — Med, S
4. Goals / sinking funds — Med, M
5. Recurring detection & upcoming bills — Med, M
6. Alerts when trending over — Med, S after notifications
7. Accounts/net worth — Low, L
Parity already: per-day pacing = PocketGuard; on-track/trending/over ≈ Copilot.

## Deliberate choices — verdicts
- No per-expense splits: defensible for families; breaks for flatmates when one item isn't shared. Recommend an ITEM-LEVEL participant list/weights (not per-expense). NOTE: landing FAQ says "the data model already supports [splits]" — no split table exists; copy overstates readiness.
- No settlements: fine steady-state; indefensible at exit (leaver frozen "behind" forever; leaveHousehold shows no summary). Add opt-in "record a transfer" (excluded from item totals, included in paid-vs-share) + leave-time summary. S–M.
- One household per account: scope, not philosophy; lift it.
- Free-text labels: keep.
- Everyone can edit/delete: not deliberate; fix via activity log, not permissions.

## Genuine edges
1. Asset-level cost of ownership with who-paid breakdown on one screen.
2. Tenure-pro-rated fair share ("here 46% of it").
3. Private personal ledger + shared ledger unified as "total out of pocket".
Honourable: item × member heat-matrix; SQLite self-hosting.

## Top 10 to build next
1. Household item budgets (S) 2. Recurring expenses (M) 3. CSV export (S) 4. Warranty/AMC/insurance expiry on items (S) 5. Per-item participants opt-in (M) 6. Activity feed + edit history (S/M) 7. Maintenance reminders (M) 8. Receipts & documents (M) 9. Odometer → ₹/km (M) 10. Settlement record + leave summary opt-in (S–M)
Runners-up: multi-household, offline queue, personal income/rollover, UPI CSV import.
