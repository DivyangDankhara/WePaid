# BC2: validation, household/personal/friends use cases, summaries, invite codes, product rules (broad code pass)

Method: read `packages/core/src/application/{validation,errors}.ts`, `use-cases/*`, the Drizzle repositories they use, and `packages/core/src/domain/{stats,dates,ids}.ts`. Ran temporary integration tests on an in-memory DB with the real migrations (`src/hammer/BC2/*.test.ts`, deleted afterwards). Also probed the live API as `bc2-1@hammer.local` / `bc2-2@hammer.local` (my own household "BC2 Home"). Already filed elsewhere, so not repeated here: C01-1..3 (amount parsing), C13-1 (reported privately), C13-4 (reported privately), C13-6 / U03-9 (duplicate names and colours), C44-4 / C44-6 (personal ledger currency and zone without a household), U08-8 (limits differ between ledgers).

### BC2-1: Security issue, reported privately
- **Severity:** high
- **Category:** security
- Details are withheld from this public repository; the owner has them in a private security report.

### BC2-2: Picking "everyone active today" on a back-dated expense is stored as "whoever was there on that date", so the wrong people are charged
- **Severity:** medium
- **Category:** correctness / data-integrity
- **Where:** `packages/core/src/application/use-cases/expenses.ts:74-75` (`if (ids.length === activeIds.size && ids.every(activeIds.has)) return [];`) versus `packages/core/src/domain/stats.ts:286-297` (an empty participant list means "everyone present **on the expense date**")
- **Steps to reproduce:**
  1. A household with A, B and D present since January. C joins on 2026-11-01 (member since). D is removed in December.
  2. Add a ₹300 expense dated 2026-06-10, "Who was it for?" = A, B, C (exactly today's active members).
  3. `GET /api/v1/people?range=all`.
- **Expected:** The expense is stored as {A, B, C}, so A, B and C owe ₹100 each, as picked.
- **Actual:** The list collapses to `[]`, which means "everyone present on 2026-06-10" = A, B, D. Fair shares: A ₹100, B ₹100, **D ₹100** (D was never picked), C ₹0 (picked). The opposite also happens: a newcomer picked for an old bill is silently dropped. The stored meaning cannot be recovered later.
- **Evidence:** temp test `a.test.ts` "participants collapse on backdated expense": `people [{"n":"Owner","paid":30000,"fair":10000},{"n":"B","fair":10000},{"n":"C","paid":50000,"fair":50000},{"n":"D","fair":10000}]` (C's ₹500 is a separate expense where C is the only participant).
- **Why it matters:** "Who was it for?" is stored wrongly whenever the roster on the expense date differs from today's (backfilling history, anyone who joined or left since). Today the web UI shows it only as a note, but `/api/v1` `fairShare`/`delta` are wrong. The stored participant set is also wrong for any future feature that uses it.
- **Suggested fix:** Collapse to "everyone" only when the list equals the roster **present on the expense's date** (periods), not the active members. Otherwise store it explicitly. Re-evaluate on edit when the date changes.
- **Prior research:** docs/stress-test-2026-09-23.md F-D2 ("'everyone' is detected by who's in the set rather than the list length"). That fix compares against today's set, not the set on the date, so this case is new.

### BC2-3: A household can still end up with no active owner (leave check runs outside the transaction and trusts the role from the start of the request)
- **Severity:** medium
- **Category:** data-integrity / race
- **Where:** `packages/core/src/application/use-cases/household.ts:188-200` (`leave`: `ctx.member.role === "owner"` and the "others" check happen before, and outside, `repos.members.end`), `src/infrastructure/repositories/drizzle-household.ts:176-205` (`end` re-checks neither role nor remaining members)
- **Steps to reproduce (two interleavings, each run deterministically against the real repositories):**
  1. *Transfer vs leave:* B (member) taps Leave, and B's request resolves its context (`role: "member"`). Meanwhile owner A's "Transfer ownership to B" commits. Then B's `end()` runs.
  2. *Join vs last leave:* sole owner A taps Leave and the "anyone else?" check finds nobody. Meanwhile B joins with the invite code (an owner is still active, so B joins as `member`). Then A's `end()` runs.
- **Expected:** Never ownerless (F-C3). Case 1 should answer 409 "Transfer ownership…", and in case 2 B should become owner, or A's leave should be refused.
- **Actual:** Case 1: `members after [{"n":"A","role":"member","left":false},{"n":"B","role":"owner","left":true}]`. Case 2: `[{"u":"Solo","role":"owner","left":true},{"u":"Joiner","role":"member","left":false}]`. Either way the remaining active member gets 403 "Only the owner can …" on settings, invite-code rotation, removal and member-since. The only way out (leave, take the rotated code, rejoin) is not discoverable.
- **Evidence:** temp tests `c.test.ts` "transfer to B while B's leave request is in flight" and `a.test.ts` "owner leave vs join race (interleaved)" (the second wraps `members.end` so a join lands between the check and the write). Live API: 60 paired `transfer-ownership` / `leave` requests (`scratchpad/bc2/race2.mjs`) did not hit the window, which is a few milliseconds wide. Likelihood is low, but the code path is plain.
- **Why it matters:** A household with nobody able to change its settings, rotate a leaked code or remove anyone.
- **Suggested fix:** Inside the `end` transaction, re-read the leaver's role and the other active members. Refuse if the leaver is owner and others remain, or promote the oldest active member when the last owner goes. Alternatively, check in `join` (already transactional) for "no active owner" *after* the leave commits.
- **Prior research:** docs/stress-test-2026-09-23.md F-C3 "a household can't end up with no owner", claimed fixed. Holds for transfers, but not for these two interleavings.

### BC2-4: `PATCH /me/profile` and `PATCH /me/categories/:id` wipe budgets when `monthlyBudget` is left out
- **Severity:** medium
- **Category:** api-contract / data-integrity
- **Where:** `packages/core/src/application/validation.ts:54-61` (`optionalAmount`: missing → none), `use-cases/personal.ts:147-150` (`updateCategory` with the full `categoryInput`) and `:172-186` (`updateBudget` writes `monthlyBudgetMinor: parse(undefined) = null`); docs/api.md:261 `{ monthlyBudget?: "25000", currency }` and :266 "same body"; the core client types (`CategoryInput`, `PersonalBudgetInput`) make the field optional
- **Steps to reproduce:**
  1. Set an overall budget of 25,000 and create a category "Food" with a 5,000 budget.
  2. `PATCH /api/v1/me/categories/:id {"name":"Food & dining","emoji":"🍔"}` (rename only).
  3. `PATCH /api/v1/me/profile {"currency":"USD"}` (currency only).
- **Expected:** A field left out keeps its value, as `PATCH /items/:id` documents ("fields you leave out keep their value; null clears").
- **Actual:** The category budget becomes `null` after step 2. The overall budget becomes `null` after step 3. Both return 200.
- **Evidence:** temp test `a.test.ts` "personal PATCH semantics": `category budget after rename-only PATCH null`, `overall budget after currency-only PATCH null USD`.
- **Why it matters:** A mobile or API client doing a rename or a currency switch silently deletes the user's budgets. The `?` in the docs and the optional TypeScript type invite exactly that call. The web forms happen to resend everything.
- **Suggested fix:** Treat `undefined` as "unchanged" and `null`/`""` as "clear" (mirror `items.update`'s `toRow`), or make `monthlyBudget` required in these PATCH bodies and document it. Add both cases to `src/integration/mobile-client.test.ts`.
- **Prior research:** new

### BC2-5: Labels and search fold case for ASCII only and never normalise Unicode: duplicate chips, and a chip's filter shows only part of its rows
- **Severity:** low
- **Category:** correctness
- **Where:** `src/infrastructure/repositories/drizzle-expenses.ts:20` (label filter `lower(label) = lower(?)`), `:158-170` (`matchLabel`, used by `canonicalLabel` in `expenses.ts:84-87`), `src/infrastructure/repositories/like.ts` ("SQLite's LIKE is already case-insensitive for ASCII"), versus `labels.ts:foldLabels` (JS `toLowerCase`, full Unicode)
- **Steps to reproduce:** add household expenses labelled `Épicerie`, `épicerie`, `Ελλάδα`, `ελλάδα`, `Café` (NFC, U+00E9) and `Café` (NFD, e + U+0301). Then call `labels`, `aggregate({label})` and `aggregate({q})`.
- **Expected:** One label per word whatever the case or encoding. Filtering by a chip shows every row the chip counts, and search ignores case.
- **Actual:** Canonicalisation does not apply, so all six labels are stored as typed. `labels.all` = `["Café","Café","Épicerie","Ελλάδα"]`: two visually identical "Café" chips, and the case variants folded into one chip in JS. Filtering by `Épicerie` returns **1** row, but the chip stands for 2. Search `ÉPICERIE` finds 1 of 2. `Rent` and `Rent​` are two different labels that look the same.
- **Evidence:** temp test `a.test.ts` "unicode names and labels" (output quoted above).
- **Why it matters:** Users with accented or non-Latin labels (Hindi/Devanagari has no case, but Latin-accented and Greek/Cyrillic labels do) get split label stats and filters that don't match their chips. Copy-pasted NFD text silently forks a label.
- **Suggested fix:** NFC-normalise (and strip format characters from) every free-text field in the zod schemas. Store a `label_key` column (`toLowerCase()` in JS) for matching and filtering, or do the folding in JS as `foldLabels` does.
- **Prior research:** new

### BC2-6: Names, labels and emoji accept invisible and bidi-control characters; a NUL hides the rest of the value
- **Severity:** low
- **Category:** validation / security (spoofing)
- **Where:** `packages/core/src/application/validation.ts:64, 82-84, 101, 137-138, 200-201, 220-221` (`z.string().trim().min(1)`: `trim()` does not remove U+200B/U+200C/U+2060 or bidi controls)
- **Steps to reproduce:** `PATCH /api/v1/household/members/me {"displayName":"​‌⁠","color":"#112233"}`. Also `{"displayName":"‮niamod"}`, `POST /household {"name":"​"}`, `POST /items {"name":"​","emoji":"​"}`, `PATCH /household/members/me {"displayName":"Real\u0000 name hidden"}`.
- **Expected:** "Enter a name" for names that are empty when shown. Bidi overrides and control characters rejected or stripped.
- **Actual:** All accepted (200/201). The household, member and item names are invisible. The RLO name renders reversed ("domain"). With the NUL, the API returns `"displayName":"Real"`, while the DB holds `5265616C00206E616D652068696464656E` ("Real\0 name hidden", `length()` = 4): the tail is stored but never shown. The emoji field accepts a zero-width space or 8 letters (U08-7 covers letters in the UI).
- **Evidence:** temp test `a.test.ts` (`household name stored "​"`, `displayName ZW only OK`, `displayName RLO OK`); live DB query on member `ba24f1c6…` (since restored).
- **Why it matters:** These make it easier to impersonate housemates (see C13-6). Blank-looking items and households are confusing, and the hidden payloads go into exports and logs.
- **Suggested fix:** One shared `text()` helper for the schemas: NFC-normalise, strip `\p{Cc}` (except newline in notes) and `\p{Cf}` except ZWJ inside emoji, then trim, then `min(1)`. Validate `emoji` as a single grapheme with `\p{Extended_Pictographic}`.
- **Prior research:** new (C13-6 covers exact duplicates, not invisible ones)

### BC2-7: Household time zones are stored as typed: "asia/calcutta", "+05:30", "EST" bypass the alias map
- **Severity:** low
- **Category:** validation / api-contract
- **Where:** `packages/core/src/application/validation.ts:109` (`refine(isValidTimeZone).transform(canonicalTimeZone)`), `packages/core/src/domain/dates.ts:41-53` (alias map is exact-case; `Intl.DateTimeFormat` accepts any case, UTC offsets and legacy abbreviations)
- **Steps to reproduce:** `POST /api/v1/household {"name":"BC2 Home","currency":"INR","timeZone":"asia/calcutta"}`, then `PATCH /api/v1/household {"name":"BC2 Home","currency":"INR","timeZone":"+05:30"}`.
- **Expected:** Stored as `Asia/Kolkata` (the point of `canonicalTimeZone`), or 400 for non-IANA forms.
- **Actual:** 201/200, stored as `"asia/calcutta"` and `"+05:30"`. The temp test also stored `"ASIA/KOLKATA"`, `"EST"` (which Intl resolves to America/Panama, no DST) and `"US/Pacific-New"`. Settings then shows the raw string as an extra option (`settings-forms.tsx:66`), and the mobile Account tab shows it unlabelled (`account.tsx:19`). Offset zones go into `relativeDay(…, household.timeZone)` on the mobile app. Hermes' Intl may not support ECMA-402 offset zones; I did not run this on a device, so that part is unverified.
- **Evidence:** live responses above; temp test `a.test.ts` "time zone stored non-canonical".
- **Why it matters:** One household can show up as several "zones". Docs promise an IANA name, and clients that validate strictly may throw.
- **Suggested fix:** Store `new Intl.DateTimeFormat("en-US",{timeZone}).resolvedOptions().timeZone` mapped through the alias table, and reject offsets and abbreviations (require a `/` or exactly `UTC`).
- **Prior research:** new

### BC2-8: Expenses dated after the household's today count on Home but not on People or Items, so "All time" and "this year" disagree
- **Severity:** low
- **Category:** correctness (read models)
- **Where:** `packages/core/src/application/use-cases/summaries.ts:395-400` (People `year`/`all` end at `today`), `:328` (Items "year" ends at `today`), versus `:283-299` (Home month/year/all-time include every row); entry limit `dates.ts:66-68` `latestEntryDateISO()` = the **server's** tomorrow
- **Steps to reproduce:** In a household, add an expense dated `latestEntryDateISO()` (accepted). Compare `GET /summary`, `GET /people?range=all|year` and `GET /items/overview`.
- **Expected:** One "all time" figure everywhere.
- **Actual:** Over 4 random households of 120 expenses each, Home `allTimeTotal` = expenses aggregate = Items all-time ≠ People `all` total = matrix grand. Example (Asia/Kolkata, today 2026-12-08): Home 27,864,780 vs People 27,381,984. Year: Home 19,146,740 vs People/Items 18,663,944. In a Pacific/Pago_Pago household (today 2026-12-07) the server accepted 2026-12-09, a date **two days** ahead of the household's today. Month totals, counts and paid/fair-share sums were otherwise all consistent.
- **Evidence:** temp test `b.test.ts` "random households: recompute summaries" (`allTime:[d, recomputed, aggregate, peopleAll, matrixGrand, itemsAll]`).
- **Why it matters:** The same "All time" total shows different numbers on Home and People until the date passes. The future-date rule uses the server clock, which AGENTS.md says server-side "today" must not use.
- **Suggested fix:** Validate dates against `addDaysISO(todayISO(now, household.timeZone), 1)` (or zero days) in the use case. Make People/Items ranges open-ended like Home (`{}` for all, end of year for year), or cap Home the same way.
- **Prior research:** new (U20-11/U08-9 cover the client-side date picker)

### BC2-9: "Member since" can be set after today for an active member
- **Severity:** low
- **Category:** validation
- **Where:** `packages/core/src/application/use-cases/household.ts:210-222` (`limit = own[0]?.endDate ?? own[1]?.startDate`: null for a single open period, so only `entryDate`'s "tomorrow" applies)
- **Steps to reproduce:** As owner, `PATCH /api/v1/household/members/:id/member-since {"memberSince":"<tomorrow>"}` for an active member.
- **Expected:** 400: "member since" can't be after today (or after their first expense).
- **Actual:** 204. Their only period starts tomorrow (`periods … "startDate":"2026-12-09","endDate":null`). They are not part of "everyone" for today's expenses. If they leave today, `end()` closes the period on its start date (tomorrow), so they keep a one-day future presence.
- **Evidence:** temp test `a.test.ts` "member since in the future / tomorrow".
- **Suggested fix:** Cap `memberSince` at the household's today, and at the member's first paid/participating expense date if one exists.
- **Prior research:** new

### BC2-10: Security issue, reported privately
- **Severity:** low
- **Category:** security
- Details are withheld from this public repository; the owner has them in a private security report.

### BC2-11: Duplicate item and category names are allowed, and new categories share a sort position after a delete
- **Severity:** polish
- **Category:** validation
- **Where:** `use-cases/items.ts:208-220`, `use-cases/personal.ts:141-145` (`sortOrder = countCategories`)
- **Actual:** `Car` and `car` coexist as two items, and `Groceries` and `groceries` as two categories (temp test `c.test.ts`). After deleting a default category, a new category gets `sortOrder` 10, the same as "Other" (`[["New",10],["Other",10]]`), so their order is arbitrary.
- **Suggested fix:** Case-insensitive uniqueness among active items/categories, and `sortOrder = max + 1`.
- **Prior research:** new

### Checked and found sound (no finding)
- **Product rules:** no web UI or mobile code reads `fairShare`/`delta` (grep of `src/ui`, `src/interface`, `apps/mobile/src`; the only "delta" is the friends' pairwise lent/borrowed figure). Household totals read only the `expenses` table, and `paidForHousehold` reads only household aggregates, so shared expenses cannot reach them.
- **Query/param validation:** `limit=1e2`, `0x10`, ` `, huge `offset`, `?month=2028-01`, `range=bogus` all give clean 400s or bounded results. Unknown body keys (`inviteCode`, `extra`) are stripped. `PATCH /household` without `currency` is a 400, as documented.
- **Expenses:** an archived item or departed payer is kept only when unchanged; duplicate `participantMemberIds` are de-duplicated; departed people can't be newly added; list and aggregate share one condition builder; `%`/`_`/`\` in search are escaped.
- **Delete with history:** items and categories have `restrict` FKs, so a concurrent expense can't be cascaded away. `deleteGroup` checks expenses *and* settlements in the same statement.
- **Invite codes:** 8 characters from a 32-character alphabet with `crypto.getRandomValues` (40 bits, no modulo bias since 256 % 32 = 0), a unique index plus 5 retries, and normalisation of spaces, dashes and zero-width characters. Codes rotate on removal and on the last leave.
- **Currency rules:** relabel-only switches are allowed, and decimal changes are refused once amounts exist (household and personal). 30 live races of `PATCH currency: JPY` against `POST /expenses` never let both succeed.
- **Load-all cost:** with 50,000 expenses in one household (in-memory), `dashboard` 322 ms, `people all` 353 ms, `items` 305 ms, list page 4 ms. That is acceptable for realistic household sizes.
