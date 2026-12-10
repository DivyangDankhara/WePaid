# BU1: Household screens: Expenses list, Items (list, detail, form), People, Household settings, Profile, Me page and the ⋯ menu

Tested on the production build at http://localhost:3000 on 8 Dec 2026, in light and dark, at 360, 390, 768 and 1280.
Accounts: `alex@demo.local` (read-only checks) and my own users: `bu1-1@hammer.local` (owner of "BU1 Flat"), `bu1-2` (member),
`bu1-4` (member, later removed: "Bartholomew Featherstonehaugh-Wright"), and `bu1-3` (no household). All passwords are `hammer-pass-1`.
BU1 Flat holds 4 items, 104 expenses on 20 Nov 2026, 37 spread over 2026, and one on 10 Nov 2025. Screenshots are in
`/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU1/`, and the Playwright scripts are in `/tmp/claude-0/s/578837205815/scratchpad/bu1/` (`t*.js`, run with `node run.cjs tN.js`).

**Confirmed, not re-filed:** long item and member names make `/items` (517px wide at 390) and `/people` (415px at 360) scroll sideways (**U05-1**, `shots/BU1/items-archived-390.png`, `own-people-360.png`). Settings member rows cut off "member since" after the email on phones (**U05-11**, `settings-owner-390.png`). The three unexplained icon buttons on member rows (**U07-5**). The phone "+" still shows on `/items/new` (**U06-1 / U29-5**, `item-new-360.png`). The People matrix has no row headers, and its "–" cells are links (**U12-7**). Segmented controls (range switch, theme) have weak selected states (**U02-2 / U04-7**). `/me` and `/account` share the title "Me" (**U12-10**; BU1-10 adds the navigation side).

---

### BU1-1: A day split across two Expenses pages shows two different "day totals", and neither is the real one
- **Severity:** medium
- **Category:** correctness
- **Where:** `/expenses` and `/expenses?page=2`, every viewport. Code: `src/ui/web/components/app/expense-list.tsx:52-62` groups and sums only the rows it receives; `src/ui/web/screens/app/expenses.tsx:18,43-44` slices pages at 100 rows with no regard to dates.
- **Steps to reproduce:**
  1. Have a household with more than 100 expenses where the 100th and 101st fall on the same date. BU1 Flat has 104 expenses on 20 Nov 2026 (₹100 … ₹203).
  2. Open `/expenses`, scroll to "20 Nov", then press "Older →".
- **Expected:** a date's header total is that day's total, or the day is never split across pages (pages end on a date boundary).
- **Actual:** page 1 shows `20 Nov ₹15,035` (97 rows), and page 2 opens with a second `20 Nov ₹721` header (7 rows). The day actually totals ₹15,756. Neither header carries a "continued" hint.
- **Evidence:** `t1.js` output: `page 1 … '20 Nov | ₹15,035 rows=97'`, `page 2 … '20 Nov | ₹721 rows=7'`. Screenshot `shots/BU1/own-exp-page2-top.png`.
- **Why it matters:** the day total is the number people check against a receipt or a bank statement. A plausible but wrong figure is worse than no figure. Busy households (a big shop entered line by line, or an import) hit this as soon as they pass 100 rows.
- **Suggested fix:** compute per-day totals on the server (one `GROUP BY date` over the page's dates) and pass them to `ExpenseList`, or end each page on a date boundary (fetch through to the end of the last date). The prior "Page N → Show older" item is also still open: the footer still reads `← Newer · Page 2 · Older →`.
- **Prior research:** related to U18-2 (Home "Recent" day totals add up only the rows shown). The Expenses-list version is new. docs/reviews/07-ux-flows.md §5 and product-review §7 Lists ("Page N meaningless → Show older") are still open.

### BU1-2: People "This year" matrix cells open an all-time list, so the list's total disagrees with the cell you clicked
- **Severity:** medium
- **Category:** correctness / nav
- **Where:** `/people` (default range "This year") and `/people?range=all`, "Who paid for what". Code: `src/ui/web/screens/app/people.tsx:34` (`linkSuffix` is set only for `range === "month"`). The Expenses filters (`expense-filters.tsx`) have no year or date-range filter, so the year can't be expressed.
- **Steps to reproduce:**
  1. In your own household, add one Kitchen expense dated last year (I added ₹5,000 on 2025-11-10 as Bu Owner).
  2. Open `/people` (This year) at 1280. Click the "You × Kitchen" cell, which reads ₹5,285.
- **Expected:** the list shows the expenses behind ₹5,285, and its header total matches.
- **Actual:** you land on `/expenses?item=…&member=…`, which says **"Matching: ₹10,285"** and includes the 2025 row. Nothing on the page says the year was dropped. The same happens from any year-range cell as soon as a household has more than one calendar year of data, which every household gets in January.
- **Evidence:** `t8.js` output: `cell ₹5,285 landed http://localhost:3000/expenses?item=e434…&member=01cd… Matching: ₹10,285`.
- **Why it matters:** the matrix is the place to check "who paid for what". Clicking a figure to audit it and getting a different figure undermines trust in both screens.
- **Suggested fix:** add a `year=YYYY` (or `from`/`to`) filter to the expenses list. It is additive for `/api/v1`. Append it from People for the "year" range. Until then, don't link year-range cells, or link them with a visible "all time" note.
- **Prior research:** new.

### BU1-3: An item with a purchase price but no purchase date spreads the whole price over the months since its first expense ("₹74,444 / month")
- **Severity:** medium
- **Category:** correctness / copy
- **Where:** `/items/:id` "Cost of ownership" tile. Code: `src/ui/web/screens/app/item-detail.tsx:107-118`. The hint "Add the purchase date in Edit for a monthly figure" is only reached when `ownership.since` is null, which means no expenses at all. `packages/core/src/domain/stats.ts:382-396` starts the clock at the first expense when there is no purchase date.
- **Steps to reproduce:**
  1. In your own household, edit an item that has ~12 months of running costs (my Car: 13 × ₹3,333.33 since Jan 2026). Set Purchase price ₹8,50,000 and clear "Bought on". Save.
  2. Look at the Cost of ownership tile.
- **Expected:** with no purchase date, either no monthly figure plus the existing prompt "Add the purchase date in Edit for a monthly figure", or a monthly figure for running costs only.
- **Actual:** "Cost of ownership ₹8,93,333.29 · **₹74,444.44 / month incl. purchase**". The ₹8.5 lakh purchase is spread over the 12 months since the first fuel bill, so the figure looks plausible but is wrong. With the date set (15 Mar 2024), the same item reads ₹26,274.51 / month. The UI has copy for exactly this case, but that copy never shows once the item has any expense.
- **Evidence:** `t5.js` output, second block: `Cost of ownership | ₹8,93,333.29 | ₹74,444.44 / month incl. purchase`. Screenshot `shots/BU1/item-car-price-nodate-1280.png`.
- **Why it matters:** "cost per month" is the headline insight of an item page. Adding a price before a date is the natural order in the form, since the price field comes first.
- **Suggested fix:** in the view, when `purchasePriceMinor != null && !purchaseDate`, show the running-cost monthly figure, or none, together with the "Add the purchase date…" prompt. Optionally return `purchaseDated: boolean` from the read model so the API client can do the same.
- **Prior research:** new. BC1 (C46) owns the domain maths; this is about what the screen claims.

### BU1-4: People mixes rounded and unrounded money for the same people, and the percentages add up to 99%
- **Severity:** low
- **Category:** copy / money display
- **Where:** `/people`, all ranges and viewports. Code: `people.tsx:62,77` (cards use `round`, and `Math.round` for the percentage), and `components/app/matrix-table.tsx:59,75,92,98,141,152,163,167` (`Money` without `round`).
- **Steps to reproduce:** open `/people?range=all` in a household with paise amounts (BU1 Flat), or the demo household's `/people`.
- **Expected:** one rounding rule per screen. The prior review asked People to round. Shares add up to 100%.
- **Actual:** the card says **₹48,618**, and the matrix's Total row says **₹48,618.29** for the same person. The sentence says "All time: **₹80,413** spent", and the matrix grand total two lines below says **₹80,413.41**. Within one matrix column, ₹15,756 sits beside ₹12,000.12. Card shares are 60% + 18% + 21% = **99%** (BU1 Flat), and 43% + 13% + 43% = **99%** in the demo household (120,171 / 36,564 / 119,903 of 276,638).
- **Evidence:** `shots/BU1/own-people-1280.png` (dark), `own-people-360.png`. `t3.js` and `t12.js` output.
- **Why it matters:** two different figures for "what you paid" on one screen invites the question of which one is right. Shares that don't add to 100 look like a bug in the maths.
- **Suggested fix:** pass `round` to every `Money` in `MatrixTable` when it is used on People, and use largest-remainder rounding for the card percentages (the same as `split.ts` does for money).
- **Prior research:** docs/reviews/07-ux-flows.md §4 ("paise on fairness numbers is noise — round"): fixed on the cards, still open in the matrix. The phone matrix cut-off (07 §4 DEFECT) is fixed: phones now get a stacked card layout.

### BU1-5: Invite "Share" and "Copy" never use the invite link that now exists, so invitees still go through the wrong door
- **Severity:** medium
- **Category:** flow
- **Where:** `/settings` Invite code card (owner and member), and the onboarding invite step, which uses the same `ShareInvite`. Code: `src/ui/web/components/settings/settings-forms.tsx:180-191`.
- **Steps to reproduce:**
  1. As an owner on a phone, or any browser with `navigator.share`, open `/settings` and tap **Share**.
  2. Tap **Copy**.
- **Expected:** the message carries `https://<site>/signup?code=DN36SPTX`, which docs/api.md documents as "an invite link": it opens sign-up and then the Join tab with the code filled in. Copy offers the link, or at least the full sentence.
- **Actual:** Share sends `"Join BU1 Flat on WePaid: create an account at http://localhost:3000 and enter the invite code DN36SPTX"`, a bare origin that lands on the marketing page. Copy puts only `DN36SPTX` on the clipboard.
- **Evidence:** `t6.js` output: `share payload {"title":"Join BU1 Flat","text":"Join BU1 Flat on WePaid: create an account at http://localhost:3000 and enter the invite code DN36SPTX"}` and `clipboard DN36SPTX`.
- **Why it matters:** inviting is the step that makes a household work. Each manual step (find sign-up, create the account, find the Join tab, type an 8-character code) loses people. The deep link was built to remove exactly these steps.
- **Suggested fix:** build the message as `Join ${name} on WePaid: ${origin}/signup?code=${code}`, add a "Copy link" action (keep "Copy code" for reading out), and pass `url:` to `navigator.share`.
- **Prior research:** product-review.md §7 and docs/reviews/07-ux-flows.md §1 ("Need /signup?code=… → onboarding Join tab pre-filled"). The route was added, but the share surfaces don't use it, so this is still open in practice.

### BU1-6: Household dialogs still talk about members' "share", and "Member since" has no visible effect anywhere in the web app
- **Severity:** low
- **Category:** copy / product rule
- **Where:** `/settings` Remove dialog and "When did … join?" dialog; Leave card on `/settings` and `/profile`. Code: `settings-forms.tsx:381-385` ("…and their share of what was spent while they were here, stays in the history and totals"), `settings-forms.tsx:445-448` ("Shares of everyday household spend count from this date…"), `components/profile/leave-household.tsx` ("Everything you paid for, and your share of what was spent while you were here…").
- **Steps to reproduce:** as owner, open `/settings` → calendar icon on a member, and → person-minus icon. As a member, read the Leave card (`shots/BU1/settings-member-390.png`).
- **Expected:** per AGENTS.md (Oct 2026), household screens show only what each person paid and never a share or fair share. Copy should not promise a "share" the UI never shows.
- **Actual:** three surfaces explain a per-member share. The owner-only "Member since" editor says it decides when "shares … count", but no web screen displays any share, so changing it visibly changes nothing (People shows "Member since" as a caption only). Owners are given a control and an explanation for a concept the product removed.
- **Evidence:** dialog text from `t7.js`: `Remove Bartholomew Featherstonehaugh-Wright? | They lose access to the household. Everything they paid for, and their share of what was spent while they were here, stays in the history and totals…`.
- **Why it matters:** this reintroduces the "who owes whom" mental model the product decision removed, and the member-since dialog reads as broken (save, nothing changes).
- **Suggested fix:** reword to "Everything they paid for stays in the history and totals." Either hide the member-since editor in the web UI, or reword it as "when they joined (shown on People)" and drop the share sentence. The API read model can keep `fairShare`.
- **Prior research:** new (follows from the AGENTS.md product decision).

### BU1-7: An active filter can be invisible: every select reads "Any…" while the list says "Nothing matches"
- **Severity:** low
- **Category:** state
- **Where:** `/expenses`. Code: `expense-filters.tsx:45-74`. Selects bind `value={params.get(k)}`, but options exist only for months with expenses, current labels and known members. A value outside the list renders as the first option ("Any month" etc.).
- **Steps to reproduce:**
  1. Open `/expenses?month=2024-01` (a bookmarked or shared month with no expenses), `/expenses?label=Fuel` after the last "Fuel" expense was renamed or deleted (the item page's "By label" bars link here), or `/expenses?member=<id>`.
- **Expected:** the active filter is visible and removable (an "active filter" chip, or the select showing the value).
- **Actual:** header "Matching: ₹0", "Nothing matches · Try loosening a filter", and all four selects read **All items / Anyone paid / Any month / Any label**, so there is nothing visible to loosen. Only a small ghost "Clear" button hints at it. The reverse also happens: `/expenses?month=2026-13` shows "All time" (the server ignores the invalid month) but still shows "Clear", because the client counts the raw param.
- **Evidence:** `t9.js` output, e.g. `/expenses?month=2024-01 -> … | Matching: ₹0 | selects: All items / Anyone paid / Any month / Any label | clear btn 1 | true`. Screenshot `shots/BU1/exp-hidden-filter-390.png`.
- **Why it matters:** the user sees an empty ledger and no reason for it.
- **Suggested fix:** when the URL value isn't among the options, add it as a selected option (format the month, "Unknown person"), or render active-filter chips above the list (the prior review asked for these). Count only valid params for "Clear".
- **Prior research:** product-review.md §7 Lists ("active-filter chips") and 07 §5 ("no active-filter chips"): still open.

### BU1-8: Time zone: only 12 zones to choose from, and changing it (which moves "today" and month boundaries) saves without a confirmation
- **Severity:** low
- **Category:** control
- **Where:** `/settings` → Household → Time zone (owner). Code: `settings-forms.tsx:66,117-124` (`TIME_ZONES` list, plus the current zone if it isn't in the list). The currency path has a confirm (`AlertDialog`) and the time-zone path has none.
- **Steps to reproduce:**
  1. As the owner of your own household, open the Time zone select.
  2. Pick "America/Los_Angeles" and press Save.
- **Expected:** any IANA zone can be chosen (the API accepts any). A change that moves "today", the current month and join/leave dates is explained first, as currency is.
- **Actual:** the options are `Asia/Kolkata, Asia/Dubai, Asia/Singapore, Asia/Tokyo, Europe/London, Europe/Berlin, America/New_York, America/Chicago, America/Los_Angeles, America/Toronto, Australia/Sydney, UTC`. A household in Denver, Paris, Nairobi or Kathmandu can't pick its own zone on the web; it only gets the right one if onboarding captured it from the device. The change saves at once with the toast "Household updated" (`dialogs open after tz save: 0`).
- **Evidence:** `t6.js` output (zone list, no dialog). I reverted my household to Asia/Kolkata afterwards.
- **Why it matters:** a wrong zone shifts which month near-midnight expenses fall in, and what "today" means. A household that moved, or whose onboarding ran on a travelling phone, can't fix it.
- **Suggested fix:** offer `Intl.supportedValuesOf('timeZone')` with search (keep the suggested zones at the top). Add a short confirm such as "Today becomes <date> for everyone; month totals near midnight may move."
- **Prior research:** new.

### BU1-9: Former members and archived items look like everyone else in the filters, and the Members count still says "1 left"
- **Severity:** low
- **Category:** copy
- **Where:** `/expenses` filters (`expense-filters.tsx:41-56`); `/settings` Members card description (`settings.tsx:79`); People matrix column headers.
- **Steps to reproduce:**
  1. Remove a member (I removed "Bartholomew…" from BU1 Flat) and archive an item ("Old scooter").
  2. Open `/expenses` → "Anyone paid" and "All items"; open `/settings`; open `/people?range=all`.
- **Expected:** "(left)" / "(archived)" markers, "You" for yourself as on every other screen, and "2 active · 1 former".
- **Actual:** the payer filter lists `Bu Owner, Bu 2, Bartholomew Featherstonehaugh-Wright`, with your own name instead of "You" and no former marker (in the demo household the order is `Priya, Alex, Sam`, neither alphabetical nor you-first). The item filter lists `🛵 Old scooter` at the end with no "archived" marker. The Members card reads **"2 active · 1 left"**, which still reads as "one remaining". The People matrix gives the former member a normal column with no marker, unlike the cards, which have a "Former members" section.
- **Evidence:** `t7.js` output (`members desc 2 active · 1 left`, payer options), `t4.js` (item options), `t3.js` (demo order). Screenshot `shots/BU1/people-former-390.png`.
- **Why it matters:** these are small, but "1 left" was already flagged as misleading, and unmarked former members make the filter list look like the current household.
- **Suggested fix:** use `optgroup`s "Current" / "Former" (and "Archived" for items), show "You" first, and change the description to "· 1 former".
- **Prior research:** docs/reviews/07-ux-flows.md §6 ("'3 left' reads as remaining → '3 former'"): still open.

### BU1-10: "Me" goes to a different page on phones and desktop, and the personal overview now has five names
- **Severity:** low
- **Category:** nav / parity / copy
- **Where:** desktop sidebar "Me" → `/me`; phone tab "Me" → `/account` (`nav-routes.ts:15`, `nav.tsx:51,238`). On `/account`, `/me` is the row "Your spending" under the heading "Your money". The section tab calls `/me` "Overview". The sidebar group is "Personal".
- **Steps to reproduce:** at 1280 click "Me" in the sidebar, then at 390 tap "Me" in the bottom bar.
- **Expected:** one label means one destination on every device. The prior review asked for "Personal" (group) and "Me" (tab), not more names.
- **Actual:** desktop "Me" opens the personal spending overview. Phone "Me" opens the account hub (profile, Household settings, theme, sign-out), whose desktop twin is the ⋯ menu, which isn't called "Me". The same personal overview is "Me" (sidebar and page title), "Overview" (section tab), "Your spending" (/account row) and "Your money" (/account group). Someone who uses both devices can't say "go to Me" and mean one place.
- **Evidence:** `shots/BU1/account-owner-390-dark.png`, `fresh-account-390.png`, `menu-1280-dark.png`. Code references above.
- **Why it matters:** inconsistent wayfinding between phone and desktop for one user. The prior consistency item got worse rather than better.
- **Suggested fix:** rename the sidebar "Me" to "Overview" under the "Personal" heading (or "My spending"), keep "Me" for the account hub on both devices (label the desktop ⋯ menu "Me"), and use one name for the overview in the `/account` row and the page title.
- **Prior research:** product-review.md §7 Consistency and 07 §6 ("Personal ledger has four names"): still open, and one more name was added. See also U12-10 (both pages titled "Me").

### BU1-11: Archive and unarchive are only at the bottom of the Edit form; an archived item's page doesn't offer Unarchive
- **Severity:** low
- **Category:** flow / discoverability
- **Where:** `/items/:id` (no archive control), `/items/:id/edit` (`ItemDangerZone` under the form, `item-edit.tsx:28`).
- **Steps to reproduce:**
  1. Open an item, look for "Archive": only Edit and Add expense are there.
  2. Edit → scroll past the form → Archive. The toast says "Old scooter archived", and you stay on the edit form with Save changes still above.
  3. Open the archived item: the badge says "Archived", but the only action is Edit (`shots/BU1/item-archived-detail-390.png`).
- **Expected:** archive and unarchive are item actions on the item page (an overflow menu next to Edit), and the archived item page explains itself and offers Unarchive.
- **Actual:** both are reachable only through the edit form, under a "Save changes" button that has nothing to do with them. After archiving you are left on a form.
- **Evidence:** `t4.js`, screenshots `item-edit-archived-390.png`, `item-archived-detail-390.png`.
- **Why it matters:** archiving is the recommended alternative to delete (delete is refused once an item has expenses), so it should be easy to find, and easy to undo.
- **Suggested fix:** add an "Archive"/"Unarchive" action to the item header (or a ⋯ menu), show an "Archived · Unarchive" banner on archived items, and after archiving from the edit page return to the item page.
- **Prior research:** new.

### BU1-12: Item page still lists every expense in one scroll (109 rows, 7,526px on a phone)
- **Severity:** low
- **Category:** layout
- **Where:** `/items/:id`, code `item-detail.tsx:46` (`limit: 200`), `:157-176`.
- **Steps to reproduce:** open my Kitchen item (`/items/e434a59f-…`, 105 expenses) at 390.
- **Expected:** month grouping with a "Show more" or "See all in Expenses" after ~20 rows, as the prior reviews proposed.
- **Actual:** 109 list rows under day headers, page height **7,526px**. The "Showing the latest 200 · See all" note appears only at 200 rows, so at 199 rows there is no way to the filtered list from here.
- **Evidence:** `t12.js` output `{ sh: 7526, rows: 109, more: false }`.
- **Why it matters:** the charts and breakdowns are the item page's point. The endless list makes the page heavy and the bottom unreachable.
- **Suggested fix:** show the latest ~20 with "See all N in Expenses" (`/expenses?item=…`), or group by month with collapsible sections.
- **Prior research:** product-review.md §7 Lists and 07 §5 ("Item page dumps 200 rows (~7,400px)"): still open.

### BU1-13: Search ignores item and payer names: "Car" finds nothing in a household with a Car
- **Severity:** low
- **Category:** control
- **Where:** `/expenses` search box ("Search labels and notes").
- **Steps to reproduce:** in BU1 Flat, search `Car`, then `Bu 2`.
- **Expected:** the obvious queries (an item or a person) return their expenses, or the empty state points to the Item/Payer filters.
- **Actual:** "Matching: ₹0 · Nothing matches · Try loosening a filter" for both. `fuel` (a label) works. The placeholder is accurate, but the empty state doesn't help: there is no filter to loosen.
- **Evidence:** `t2.js` output: `"Car" Matching: ₹0 rows 0`, `"Bu 2" Matching: ₹0 rows 0`.
- **Why it matters:** search is where people type what they remember, and they remember "car" or "Priya".
- **Suggested fix:** match item and member names in `q` (an additive server change), or, when `q` equals an item or member name, offer "Show all Car expenses" that sets the item filter.
- **Prior research:** the header-total vs list mismatch from 07 §5 is **fixed** (a note-only match, `extra-large`, gives 12 rows and a matching total). This part is new.

### BU1-14: Small visual inaccuracies on Items: a ₹0 year draws a bar, and "Cost of ownership" repeats "All time" when there is no purchase price
- **Severity:** polish
- **Category:** chart / copy
- **Where:** `items.tsx:51` (`Math.max(2, …)`), `item-detail.tsx:107-118`.
- **Steps to reproduce:** an item with no spend this year (but spend in earlier years) on `/items`. Any item without a purchase price on `/items/:id` (my washing machine: All time ₹12,000.12, Cost of ownership ₹12,000.12, `shots/BU1/item-wm-360.png`).
- **Expected:** ₹0 draws no bar. Without a purchase price, the fourth tile shows something new (per month) or invites adding the price.
- **Actual:** a 2% brand sliver for ₹0, which reads as "a little". Two tiles side by side with the same figure.
- **Suggested fix:** use `0` when the total is 0. Without a purchase price, title the tile "Per month" or show the "Add a purchase price" prompt as the value.
- **Prior research:** new.

### BU1-15: The Sign-out control on Your profile looks like plain text
- **Severity:** polish
- **Category:** control
- **Where:** `/profile` → Session card. Code: `components/onboarding/sign-out-button.tsx` (no colour or underline until hover; `touch:py-3` on an inline button inside a sentence).
- **Steps to reproduce:** open `/profile` at 390 or 1280 (`shots/BU1/fresh-profile-390.png`, `profile-owner-1280.png`).
- **Expected:** a recognisable button (outline, like "Change password") or the `SignOutRow` used on `/account`.
- **Actual:** "Signed in as … on this device. Sign out", where "Sign out" is the same muted grey as the sentence, with no underline or border. On touch, the 12px vertical padding sits inside a text line. It also uses a different sign-out path (`signOut` + `router.push`) from the menu and `/account` (`useSignOut`).
- **Suggested fix:** render `<SignOutRow />` or `<Button variant="outline">`, reusing `useSignOut`.
- **Prior research:** new.

---

## Prior research check (my screens)

| Prior item | Source | Status now |
|---|---|---|
| Header total can disagree with list (search matched labels only) | 07 §5 | **Fixed**: list and total share `aggregate(filters)`; notes match. |
| Four native selects wrap; no active-filter chips | 07 §5, PR §7 | Wrap: still open (U06-4). Chips: still open (BU1-7). |
| "Page N" → "Show older" | 07 §5, PR §7 | Partly: buttons say Newer/Older, "Page N" remains (BU1-1). |
| Item page dumps 200 rows | 07 §5, PR §7 | Still open (BU1-12). |
| Item form front-loads purchase price | 07 §1, PR §7 | **Fixed**: collapsed behind "+ Purchase price, date and notes". |
| People: round fairness numbers, rewrite ahead/behind | 07 §4 | Fair share removed by the product decision. Cards round; matrix doesn't (BU1-4). |
| Mobile matrix cuts off You/Total columns | 07 §4 | **Fixed**: phones get a stacked layout with "Total per person". Long names still overflow (U05-1). |
| "3 left" → "3 former" | 07 §6 | Still open (BU1-9). |
| Personal ledger has four names | 07 §6, PR §7 | Still open, now five names, and "Me" differs by device (BU1-10). |
| Icon-only buttons without tooltips (Settings) | 07 §6 | Still open (U07-5). |
| Invite deep link `/signup?code=` | 07 §1, PR §7 | Route exists; Share/Copy don't use it (BU1-5). |
| Month switcher on item pages | 07 §7, PR §7 | Not built (feature idea, not filed). |
