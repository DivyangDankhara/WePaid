# Sharehold — product, market, engineering & UI review

*22 September 2026. Produced by eight parallel reviews (product strategy, competitive gaps, implementation, three feature-ideation lenses, UX/IA, visual & accessibility) over the code and fresh screenshots of every screen. The individual reports are in [`docs/reviews/`](reviews/). Items marked ✅ were re-verified in the code or browser after the reviews came back. File paths reflect the layout at review time; the codebase has since moved to Clean Architecture — `src/lib/*` → `src/domain/*` / `src/application/*`, `src/actions/*` → `src/application/use-cases/*` (logic) + `src/interface/web/actions/*`, `src/db` → `src/infrastructure/db`, `src/components` → `src/ui/web/components`. See [`architecture.md`](architecture.md).*

---

## 1. Executive summary

1. **The idea holds.** Item-first household ledger + tenure-pro-rated fair share + a private personal ledger unified as "total out of pocket" — no compared app (Splitwise, Tricount, YNAB, Monarch, Walnut, Money Manager, HomeZada) does any of the three. The best-fit user is the Indian multi-earner family under one roof; it is *not* for trips or unequal-use flatmates.
2. **"No splits, no settle-up" is defensible only with two light additions**: a *whose-turn* nudge (so "behind" becomes an action) and an opt-in, passive *transfer record* (so a leaver or a structural rent-payer doesn't leave the numbers wrong forever). Three of eight reviewers converged on exactly this. Never add per-expense splits.
3. **Four verified bugs and one security gap need fixing before anything else** (§3): editing old expenses on archived items fails; SQLite runs without WAL/busy_timeout; a currency change to a different decimal class corrupts amounts; the home card shows personal spend in the wrong currency; and signup is open on any published URL.
4. **The biggest product gaps are recurring expenses and per-item budgets** — the former makes every monthly total and cost-of-ownership figure "fiction" for Indian homes (rent, EMI, maid, cylinder, insurance); the latter is a one-column change because `budget.ts` already exists.
5. **The item model is under-used.** Renewal reminders (insurance/PUC/AMC), odometer → ₹/km, structured "key facts" (reg no., policy no.) and a replace-or-repair signal would make item pages the reason to open the app between purchases — a niche Centriq vacated in Jan 2026.
6. **Fairness numbers show paise and cryptic copy.** "₹81,875.64 · here 46% of it" makes fairness look like accounting; round to rupees and rewrite ahead/behind as "paid ₹2,203 more than an equal share".
7. **Mobile has three concrete defects**: the add-expense submit sits under the tab bar after a natural scroll ✅, the People matrix hides the "You"/"Total" columns with no scroll cue, and the Budgets button collides with the pacing badge.
8. **Accessibility is below AA in a few specific places**: `--positive/--negative` contrast, custom `role="radio"` chips with no keyboard model, budget-meter severity that collapses under colour-blindness, no reduced-motion handling.
9. **Brand orange is over-loaded** — it is the logo, the only data hue, *and* Sam's member colour. Data and identity colours must diverge.
10. **Everything is locked to "this month".** A month switcher (and clickable chart bars) is the single most-requested UI expansion across both UI reviewers.

---

## 2. Is the idea sound?

**Yes, with a sharper target.** Restated by the strategist: "a household ledger organised around assets, not debts." Ranked segments: (1) Indian joint/multi-earner family with shared vehicles and appliances — best fit; (2) couples with separate accounts; (3) long-tenure flatmates — medium, because they *do* share unequally and settle at move-out; (4) self-hosters — a channel, not a need.

**Jobs it nails:** "what has the car cost us" (item page), "who has been carrying the house" (People cards + item × member matrix — the best screen in the app), fast capture, data ownership.

**Jobs left half-done:** recurring costs; cost-of-ownership falls every month and ignores resale; departures skew all-time deltas; "whoever is behind pays next" is asserted but never nudged; Kitchen is "a category wearing an item costume".

**Genuine edges (none of the compared apps):** asset-level cost of ownership with who-paid; tenure-pro-rated fair share; personal + household unified as one out-of-pocket number. Honourable mentions: the heat-matrix, SQLite self-hosting.

**Assumptions worth testing with five real households:** do two people pay for the same item in a month; does the red "behind" badge make people pay next or stop opening the app; can people explain "here 46% of it"; is "₹26,402/month incl. purchase" useful or alarming; does anyone log at the pump vs backfill weekly.

**Landing copy:** the headline shrinks the product to a car app while the demo's biggest line is Kitchen; "Not another Splitwise" pre-loads the settle-up objection. Alternatives: *"What the car, the kitchen and the geyser cost — and who's been carrying them."* / *"A ledger for the house, not the trip."* Also: the FAQ claims "the data model already supports splits" — it doesn't (no split table); soften.

---

## 3. Verified defects — fix first

| # | Defect | Where | Fix | Effort |
|---|---|---|---|---|
| 1 ✅ | Editing the date/amount of any expense on an **archived item** or paid by a **departed member** fails — `updateExpense` re-runs `validateRefs`, which rejects both | `src/actions/expenses.ts:71` | Accept an *unchanged* `itemId`/`paidByMemberId` regardless of state; add a test | 30 min |
| 2 ✅ | SQLite runs with `journal_mode=delete`, `busy_timeout=0` → concurrent access (seed, Studio, backup copy) hits `SQLITE_BUSY`; mid-write file copies can be corrupt | `src/db/index.ts` | `PRAGMA journal_mode=WAL; busy_timeout=5000; synchronous=NORMAL` for `file:` URLs | 15 min |
| 3 | Changing currency to a different **decimal class** (INR→JPY) keeps stored minor units → ₹1,500.00 becomes ¥150,000; client parser also assumes INR | `src/actions/household.ts`, `src/actions/personal.ts`, `src/lib/validation.ts` | Block class changes once expenses exist; make `amountString` currency-aware | 2 h |
| 4 ✅ | Home's "Your personal spending" card formats the personal total with the **household** currency | `src/app/(app)/home/page.tsx:206` | Use the personal profile's currency (as `/me` already does) | 15 min |
| 5 | **Open registration** on any published URL; Better Auth rate limiting is in-memory (useless on Vercel) | `src/lib/auth.ts` | `rateLimit: { storage: "database" }` + custom rules; `ALLOW_SIGNUPS=false` → signup requires a valid invite code | half day |
| 6 | Expenses header total matches search on **label only** while the list matches label *or* note → totals disagree | `src/app/(app)/expenses/page.tsx:192` | Sum with the same SQL conditions as the list | 1 h |
| 7 | Departed members' **emails** are passed into a client component on `/expenses` | `src/app/(app)/expenses/page.tsx:227` | Map to `{id, displayName}` | 15 min |
| 8 | "Today" and "this month" use the **server clock**; on UTC hosts the month flips 5.5 h late and the date input's `max` can exclude today | `src/lib/dates.ts`, `expense-form.tsx`, pages | tz cookie set client-side; `todayISO(now, tz)`; set `max` in the mount effect | half day |
| 9 ✅ | On a phone, the add-expense **submit button lands under the tab bar** after a natural scroll (reachable only by scrolling further) | `src/components/app/nav.tsx`, `app-shell.tsx` | Hide the tab bar/FAB on `/expenses/new` and `/me/expenses/new`, or sticky submit above `safe-bottom` | 1 h |
| 10 | People matrix on mobile hides the **"You" and "Total"** columns with no scroll affordance | `src/components/app/matrix-table.tsx` | Right-edge fade + hint, or stack per item under `sm` | 1 h |
| 11 | Personal ledger **requires household membership** — leaving a household locks you out of "private to you" data | `src/lib/personal-queries.ts:171` | `requireUser` with a currency fallback; show `/me` on onboarding | half day |
| 12 | Pro-rated fair share: **departed members' payments stay in the total** but they get no share, so remaining deltas sum to −departedPaid forever; rejoin resets `joinedAt` and erases the absence gap | `src/lib/stats.ts`, `src/actions/household.ts` | Include departed members' presence windows in the weighting (membership intervals), or exclude their payments from the fair-share total | half day |

Also flagged (nice-to-have): no `/api/health`, no backup script (`VACUUM INTO`), no account deletion (and `restrict` FKs would block a naive one), `.dockerignore` should be audited for `.env`/`data/`, `serverActions.allowedOrigins` needed behind a reverse proxy.

---

## 4. What we're missing vs the market

Condensed feature matrix (Sharehold vs the field):

| Capability | Sharehold | Splitwise-class | YNAB-class | Indian trackers | Home-asset apps |
|---|---|---|---|---|---|
| Expense → shared asset, cost of ownership | ✓ | ✗ | ✗ | ✗ | partial |
| Tenure-pro-rated fair share | ✓ unique | ✗ | ✗ | ✗ | ✗ |
| Personal + household unified | ✓ unique | ✗ | ✗ | ✗ | ✗ |
| Recurring expenses | ✗ | ✓ | ✓ | ✓ | ✓ |
| Receipts / documents | ✗ | ✓ | ✓ | ✓ | ✓ |
| CSV / Excel export | ✗ | ✓ | ✓ | ✓ | ✓ |
| Activity feed / notifications / reminders | ✗ | ✓ | ✓ | ✓ | ✓ |
| Offline entry | ✗ (manifest only) | ✓ | partial | ✓ | partial |
| Budgets with pacing | personal only | ✗ | ✓ | ✓ | ✗ |
| Maintenance / warranties | ✗ | ✗ | ✗ | ✗ | ✓ |
| Multiple households per account | ✗ | ✓ | ✓ | ✓ | ✓ |
| Self-hosted, own data | ✓ | ✗ | Actual only | ✗ | ✗ |

**Missing — table stakes** (ranked by impact for the target user): recurring expenses · activity feed + edit history (anyone can silently edit anyone's payment) · CSV export · receipt photos · offline add · multiple households · UPI/bank CSV import · comments · per-expense currency.

**Missing — item-centric** (vs home-asset apps): warranty/AMC/insurance/PUC expiry with "due in 12 days" · maintenance schedules (date or km) · documents & identifiers · odometer → ₹/km · disposal/resale & depreciation · item photos.

**Missing — personal budgeting** (vs YNAB-class): household item budgets · income & savings rate · budget rollover · goals/sinking funds · recurring detection · alerts when trending over.

**Deliberate choices — verdicts:** no per-expense splits → keep, but consider *item-level* participants later if flatmates matter; no settlements → keep the default, add a passive transfer record; one household per account → scope, lift it; free-text labels → keep.

---

## 5. Better ways to build what already exists

- **Load-all + pure aggregation is the right architecture** for a household (breaks around 300–500k rows; nobody gets there). Don't add SQL rollups now; do add an `{itemId, from}` filter so the item page stops loading everything.
- **Caching:** `revalidatePath("/", "layout")` after every mutation nukes the router cache. Move reads to `"use cache"` + `cacheTag("household:"+id)` and `revalidateTag` — the biggest perceived-speed win on phones (≈1 day).
- **Forms:** registered Base UI inputs render empty server-side until hydration; add `defaultValue` (done for the budget field, not elsewhere). The chip pickers should be a real `RadioGroup` (keyboard model, focus ring) and the emoji picker's `role="listbox"` on `<button role="option">` is invalid ARIA.
- **`Button` link-cloning** works but a small `LinkButton` using `buttonVariants` would be clearer than special-casing inside `Button`.
- **Streaming:** `generateMetadata` on the item page blocks streaming; add per-route `loading.tsx` (expenses, people, item, me); `useOptimistic` on delete; dynamic-import or inline-SVG the 12-bar chart (Recharts ≈100 kB gz on the first page).
- **Tests:** add cases for edits on archived/departed, currency-class change, role checks on household actions, month/TZ boundaries; give E2E a `globalSetup` that reseeds a temp DB (the suite currently accumulates `joiner-*` users).
- **Ops:** WAL pragmas (above), `scripts/backup.ts` with `VACUUM INTO`, `/api/health` + `HEALTHCHECK`, zod env validation in `instrumentation.ts`, `outputFileTracingIncludes` for `drizzle/` on Vercel.

---

## 6. Feature roadmap (merged from all three ideation lenses + competitive review)

Items that **two or more reviewers independently proposed** are marked ★.

### Now — each ≤ 1 day, no new infrastructure
| Feature | Why | Data / files |
|---|---|---|
| ★ **Per-item monthly budget** with pacing | `budgetStatus` already exists; instantly turns Items into a control panel | `items.monthly_budget_minor`; item page, items list, home |
| ★ **"Whose turn" nudge** | Operationalises "whoever is behind pays next"; preselect/hint the most-behind member in the add form; "Sam's turn" on Home | none |
| ★ **Round fairness to rupees; rewrite ahead/behind + pro-rating copy** | Paise makes fairness look like accounting; "here 46% of it" is cryptic | `people/page.tsx`, `home/page.tsx` |
| **Move an expense between ledgers** | Misfiling happens on day one; only the payer may move to their own personal ledger | transactional actions; no schema |
| **CSV export** (household + personal) + export-all JSON | The "your data" promise made tangible; trust escape hatch | route handlers behind `requireMember` |
| **Natural-language quick entry** ("petrol 1500 car", Hinglish synonyms) | Three taps → one field; offline-capable; feeds share-target and bots | `src/lib/quick-parse.ts` + tests |
| ★ **Month switcher** on Home, Me and item pages; clickable chart bars → `/expenses?month=` | Everything is hard-locked to the current month | pages, `monthly-chart.tsx` |
| **Public-deployment hardening** | Open signup + in-memory rate limits | `auth.ts`, `ALLOW_SIGNUPS` |

### Next — medium, one small table each
| Feature | Why | Data |
|---|---|---|
| ★★★ **Recurring expenses, confirm-to-post** (rent, EMI, society, maid, cylinder, insurance) | The largest INR flows; without them totals and budgets are wrong; confirm-mode keeps `paid` truthful | `recurring_expenses` (+ personal mirror); "Due" strip on Home/Me |
| ★★ **Renewals & reminders per item** (insurance, PUC, AMC, warranty; date-based, repeating, expected amount; "Mark paid" creates the expense) | The reason to open the app between purchases; Centriq's vacated niche | `item_reminders`; "Coming up" on item page, "Due soon" on Home |
| ★★ **Activity feed + edit history** (later: opt-in Web Push, budget alerts) | Trust in a shared ledger; the growth loop | `activity` table written in the same transaction |
| ★★ **Passive transfer record** (opt-in, owner-enabled; folded into paid-vs-share only; leave-time summary) | Closes the exit gap without becoming Splitwise | `transfers`, `households.transfers_enabled` |
| ★ **Odometer + quantity** → ₹/km, km/l, service-due-by-km | Fuel is 73% of the biggest item; no shared-expense app offers it | `item_readings`; `expenses.quantity` |
| **Key facts card** (reg no., policy no., serial, warranty-till; tap-to-copy; expiry → reminder) | `notes` placeholder already implies this | `item_facts` |
| **PWA share_target** (share a bank/UPI SMS into the app) + 192/512 maskable icons | Closest a PWA gets to SMS reading | `manifest.ts`, `/share` |
| **Backups** (nightly `VACUUM INTO`, download for owners) | Self-hosters lose data to dead SD cards | `instrumentation.ts` scheduler |
| **Multi-household per account** | `getMembership` is the single place assuming one | `activeHouseholdId` cookie + switcher |
| **Payment method** (UPI/cash/card) · **Income & savings line** · **FY Apr–Mar setting** | Indian money life; credit-card cycle; "how much did I save" | small columns |

### Later — large or needs storage/infra
Offline create-only outbox (service worker + IndexedDB + sync route) · receipts & documents (storage adapter: disk volume / S3) · item timeline · Telegram bot entry · passkeys · savings goals · CSV import (bank/Splitwise) · account deletion (needs anonymisation because of `restrict` FKs) · item-level participants (only if flatmate demand is real).

### Deliberately rejected (by multiple reviewers)
Per-expense split override (even behind a toggle) · "simplify debts"/settle-up workflow · multi-currency per expense · cost-per-use counters · automatic resale valuation APIs · WhatsApp bot (Meta Business API) · Google Sheets sync (second source of truth) · cloud-LLM categorisation · household kitty/pooled fund.

---

## 7. UI: what to fix and where it can expand

### Flows & information architecture
- **First run stalls**: invitees are sent to `/login` (they have no account) — needs `/signup?code=` and a `/join/{code}` deep link; the invite code never surfaces after creating a household; the item form front-loads purchase price before the first rupee; items are created one at a time although the landing page shows a chip grid. Fix with a 3-step onboarding (what do you share → invite → first expense) and a setup checklist on Home.
- **Navigation**: reorder mobile tabs to Home · Expenses · + · People · Me so household tabs are contiguous; the tablet "Add" button hard-codes the household form; the ledger switch on the add form is a link and **discards a typed amount**.
- **Add-expense**: 4 taps + digits today; default the item to the most recent one (→ 3); date chips "Today · Yesterday · Pick…"; collapse chips past 6; hide tabs/FAB on form routes; after saving at the pump, go *back* rather than to Home.
- **Comprehension**: rewrite People copy (see §1.6); "for 8 days" → "for the 8 days remaining".
- **Lists**: item page dumps 200 rows in one scroll (month grouping + "Show more"); "Page N" → "Show older"; Undo toast instead of delete dialog; active-filter chips.
- **Consistency**: the personal ledger has four names (Me / Personal / My expenses / Your personal spending); "3 left" reads as remaining ("3 former"); three date formats; icon-only buttons without tooltips.

### Visual system & accessibility
- **Colour**: separate data colour from member colour (Sam ≈ brand orange); current-month bar uses opacity, which reads *darker* in dark mode — use a tint; budget-meter severities (orange/amber/red) collapse under colour-blindness and "on track" shouldn't be orange — neutral / amber+icon / red+icon.
- **Contrast**: `--positive` ≈3.3:1 and `--negative` ≈3.9:1 on white, used at 10 px; white initials on aqua/orange avatars ≈2.6–3.1:1 (`inkOn` threshold too high); matrix dark-mode white-on-72%-brand ≈2.5:1.
- **Keyboard/SR**: chips need a real radio model (arrow keys, focus ring, `aria-labelledby`, `aria-hidden` emoji); `FieldError` isn't linked via `aria-describedby`; meters cap `aria-valuenow` so SR never hears "over"; no `prefers-reduced-motion`; segmented controls misuse `tablist` roles.
- **Responsive**: full-width "All time" tile wastes space; Budgets button collides with the pacing badge on Me; filters wrap to three rows; header height should include `safe-top`.
- **Feedback**: one dashboard-shaped skeleton for every route; no optimistic UI; disabled Save at 50% opacity looks broken.

### Where the UI should expand (ranked across both reviewers)
1. Month switcher + clickable chart bars. 2. Setup checklist + invite surfaced on Home. 3. Item detail as tabs (Overview · Expenses · Labels) with a "what changed vs last month" line. 4. Calendar heat-map of daily spend on Me (`dailySeries` already exists). 5. Print/PDF statements (item cost-of-ownership; monthly household). 6. Per-item colour (a second validated palette) and optional item photo. 7. Per-member page from the People cards. 8. Sparklines in stat tiles replacing the redundant "Last month" tile. 9. Consistent category iconography (lucide tint or Noto Color Emoji webfont). 10. Desktop ⌘K search and `n` for new expense.

---

## 8. A suggested 90-day sequence

1. **Week 1 — trust & correctness**: §3 defects 1–7 and 9–10; round fairness numbers; rewrite People copy; hide tabs on form routes.
2. **Weeks 2–3 — make the numbers true**: recurring expenses (confirm-to-post); per-item budgets; whose-turn nudge; move-between-ledgers; CSV export.
3. **Weeks 4–6 — make items the reason to open the app**: renewals & reminders; key facts; odometer → ₹/km; month switcher + clickable bars; onboarding rework with invite deep link.
4. **Weeks 7–9 — trust at scale**: activity feed + edit history; passive transfer record + leave summary; backups + health check; signup hardening; accessibility pass (chips, contrast, meters, reduced motion).
5. **Weeks 10–12 — reach**: NL quick entry; share_target + icons; offline create-only outbox; multi-household. Validate with five real households in between — especially the red "behind" badge and Kitchen-as-item.
