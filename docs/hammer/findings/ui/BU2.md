# BU2: Personal (/me, expenses, categories & budgets), Friends, friend detail, shared expenses and groups — web, light/dark, 360/390/768/1280

Test users (password `hammer-pass-1`): bu2-1 Asha Verma (no household; friends with Ben and Chitra; incoming request from Dev; outgoing to Farhan; personal budgets), bu2-2 Ben Okafor, bu2-3 Chitra Rao, bu2-4 Dev Malhotra, bu2-5 Esha Former (made a USD household, paid $1,200, left it), bu2-6 Farhan Q. Group "Goa trip" (Asha, Ben, Chitra): ₹2,400 dinner paid by Asha, split equally. Outside the group: Concert $60 paid by Ben (Asha + Ben); Cab ₹1,000 paid by Chitra, exact split (Asha ₹700, Chitra ₹300).
Screenshots: `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU2/`. Scripts: `/tmp/claude-0/s/578837205815/scratchpad/hammer/BU2/`.

Already covered by others and confirmed here, so not filed again: budget meter colours and screen-reader values (U01-5, U03-2, U12-1), the single "Last month" tile and full-width tile (U06-3, U06-13), the floating "Add" button covering the settle-up amount at 1280 (U11-2), "Remove friend" and "Delete group" opening a confirmation for an action that will fail (U10-6), the Settled-up toast (U10-5: the list row also says "Settled up" for a partial ₹300 payment against ₹800), shared-form Cancel (U07-9), the non-sticky submit row (U06-2, U07-10), outline-none share inputs (U08-10, U12-15), silent refusal over 40 characters (U08-3), disabled grey buttons (U07-3), stale friend-request badge (U29-6), and sign-only group badges (U12-13).

---

### BU2-1: Paying someone on their page never reduces what the group says they owe, so the group and Friends totals drift apart and invite a second payment
- **Severity:** high
- **Category:** correctness / state / flow
- **Where:** `/friends/[id]` settle-up, `/friends/groups/[id]`, `/friends` (all viewports, both themes); `src/ui/web/screens/app/friend-detail.tsx:79`, `src/ui/web/components/friends/friend-forms.tsx` (`SettleUpForm` gets no `groupId` on a person's page)
- **Steps to reproduce:**
  1. Asha pays ₹2,400 in group "Goa trip", split equally with Ben and Chitra. Ben owes Asha ₹800, all of it from the group.
  2. Ben opens `/friends/<Asha>`. Settle up is pre-filled "I paid Asha Verma ₹800". He changes the amount to ₹300 and records it (the confirmation says "You paid Asha Verma ₹300").
  3. Ben opens `/friends` and then `/friends/groups/<Goa trip>`.
- **Expected:** The ₹300 counts against the debt it was paying, or the app makes clear that a payment outside the group leaves the group's balance unchanged and asks which debt it pays.
- **Actual:** The person page says "you owe Asha Verma ₹500" and the Friends totals say ₹500. The Goa trip row on `/friends` still says −₹800. The group page says "You owe ₹800", Balances lists "Asha Verma ₹800 you owe", and the group's Settle up is pre-filled with **₹800**. If Ben pays that too, Asha ends up owing him ₹300. Asha's side is just as inconsistent: `/friends` shows "You are owed ₹500" while the Goa trip row shows "+₹1,600", more than her whole total. The same thing happens with Chitra. Her cab (₹700 owed to her) and the group dinner (₹800 owed to Asha) net to ₹100 overall. Asha recorded "Chitra paid me ₹100", the person page said "all settled", and **Remove friend succeeded**. The group still says Chitra owes Asha ₹800.
  API after step 2 (as Ben): `GET /api/v1/friends` totals `INR owe 50000`; `groups[Goa trip].balances = INR −80000`; `GET /api/v1/groups/:id` totals `owe 80000`.
- **Evidence:** `settle-after-390.png`, `ben-friends-after-settle-390.png`, `after-remove-390.png` (owed ₹500 next to Goa trip +₹1,600), `a_friends_groups_…-1280-light.png` (Ben and Chitra each "₹800 owed to you").
- **Why it matters:** The group page is where a trip gets squared up. It shows debts that have already been paid, pre-fills the amount again, and says "In this group only" without explaining why the numbers differ from the person page. Double payments and "you already paid me" arguments follow. Removing a friend who is "square" while the group still shows them owing ₹800 makes it worse.
- **Suggested fix:** On a person's page, when some of the balance comes from groups, show the breakdown ("₹800 from Goa trip") and let the settlement go to that group (pass `groupId`), or pay the group debts down first. On the group page, show the outside settlements that already cover the group's debt ("Ben paid you ₹300 outside this group"). At minimum, don't pre-fill the group's settle-up with an amount above the overall balance with that person, and say why the two numbers differ.
- **Prior research:** new. F-B4 and F-B6 in the stress test made group settlements and group removals valid, but not this divergence.

### BU2-2: "Trending over" goes off whenever the fill passes the today marker: monthly bills paid on the 1st, rent paid exactly on budget, or one weekly shop
- **Severity:** medium
- **Category:** correctness (numbers) / copy
- **Where:** `/me` pacing badge and category rows, `/me/categories` meters; `packages/core/src/domain/budget.ts:52-58`
- **Steps to reproduce:** Use a straight-line projection (`budgetStatus`), as `/me` does. Ran with a temporary vitest test (now deleted):
  - Subscriptions budget ₹1,000, Spotify ₹499 on the 1st → `watch`, projected ₹15,469
  - Rent budget ₹25,000, rent ₹25,000 paid on the 1st → `watch` ("Trending over"), projected **₹7,75,000**
  - Groceries ₹4,000, one ₹1,500 weekly shop, seen on the 9th → `watch`
  - Overall ₹20,000, ₹1,000 spent on the 1st (5%) → `watch`, projected ₹31,000
  - Live on `/me` (9 Dec IST): Groceries 38%, Transport 45% and the overall 45% are all "Trending over". Every budgeted category on the page is amber or red.
- **Expected:** A fixed monthly bill paid on time, or a budget hit exactly, isn't "trending over". Early in the month the warning holds off until there is enough data. The per-day hint is clear about whether today is included.
- **Actual:** `projected = spent / daysElapsed × daysInMonth`, so on day 1 anything over 1/31 (3.2%) of a budget reads "Trending over". When every meter is amber the warning stops meaning anything. The hint "₹10,901 left · ₹495 a day for 22 days" on the 9th divides by the days *after* today (`daysLeft = daysInMonth − daysElapsed`), though today can still be spent. Spent exactly on budget gives "Trending over · 100%" and "₹0 left · ₹0 a day for 30 days".
- **Evidence:** `a_me-390-light.png`, `a_me_categories-390-light.png`; code at `budget.ts:52-58`.
- **Why it matters:** The pacing badge is the main purpose of the personal budget. A false alarm on the 1st for the rent or a subscription teaches people to ignore it.
- **Suggested fix:** Don't project before about day 7, or blend the projection with the budget (`spent + budget × daysLeft/daysInMonth` vs budget). Treat `spent == budget` as "on budget", not "trending". Mark categories as "bills" (paid once a month) so they skip pacing. Change the copy to "₹495 a day for the 23 days left, including today", or use `daysLeft + 1`.
- **Prior research:** product-review.md §7 Comprehension ("for 8 days" → "for the 8 days remaining") is still open: the wording is the same. The pacing logic itself is new. U03-2 covers only the colours.

### BU2-3: Personal categories accept duplicate names, giving identical tiles and filter options
- **Severity:** medium
- **Category:** data-integrity / control
- **Where:** `/me/categories` → New category; shows up in `/me/expenses/new` and the `/me/expenses` filter
- **Steps to reproduce:** 1. On `/me/categories`, add a category named "Groceries" (one exists already). 2. Add "groceries ". 3. Open `/me/expenses/new` and the category filter on `/me/expenses`.
- **Expected:** "A category called Groceries already exists", matched case-insensitively after trimming. That is the same rule F-D6 introduced for labels.
- **Actual:** Both saved ("Groceries added", "groceries added"). The add form shows three tiles: 🛒 Groceries, 📦 Groceries, 📦 groceries. The filter lists "🛒 Groceries", "📦 Groceries", "📦 groceries". Every new category gets 📦 by default, so new categories also look alike.
- **Evidence:** `c_me_expenses_new-390-light.png`; the `t7.cjs` output lists the options.
- **Why it matters:** Spending gets split across look-alike buckets, and the budgets and "By category" totals become unreliable. The only way out is archiving one, and an archived category with expenses can't be deleted (see BU2-4).
- **Suggested fix:** Add a unique `(userId, lower(trim(name)))` check in the personal use case, with a field error. Optionally offer "Use the existing one".
- **Prior research:** new (F-D6 normalised labels, not category names).

### BU2-4: Deleting an archived category always says "It has no expenses", then fails with "archive it instead"
- **Severity:** medium
- **Category:** copy / state
- **Where:** `/me/categories` → archived list → trash icon; `src/ui/web/components/personal/category-manager.tsx:118-122, 151`
- **Steps to reproduce:** 1. Archive "Transport", which has 2 expenses this month. 2. Open "N archived" and press Delete Transport. 3. Confirm.
- **Expected:** The Delete button appears only for archived categories with no expenses (`count` is known only for this month, so the server should provide an `expenseCount`), or the dialog says it can't be deleted.
- **Actual:** The dialog reads "Delete Transport? It has no expenses, so nothing else changes. This cannot be undone." Confirming shows a toast "This category has expenses — archive it instead", but it is already archived. Every archived category shows the trash button whatever its history.
- **Evidence:** `cat-delete-dialog-390.png`; script output `dialog: … It has no expenses …`, `after: ['This category has expenses — archive it instead', …]`.
- **Why it matters:** The confirmation states something false, and the error asks for an action that has already been taken.
- **Suggested fix:** Hide or disable Delete when the category has any expenses, with the tooltip "Has expenses — stays archived for history". Fix the toast text for archived categories.
- **Prior research:** F-D10 ("confirm before deleting a category"): the confirmation now exists, but its copy is wrong. This is the same pattern as U10-6, on a screen U10-6 doesn't list.

### BU2-5: The shared-expense form can never show an amount error; an invalid amount or a currency switch just greys out "Add expense"
- **Severity:** medium
- **Category:** control / state
- **Where:** `/friends/new` and the shared-expense edit form; `src/ui/web/components/friends/shared-expense-form.tsx` (`canSubmit`, `submit`)
- **Steps to reproduce:** 1. Type `1000.50`, tick Ben and Chitra, choose "Exact amounts". The boxes fill with 333.5 each and the form says "Shares add up." 2. Change the currency to JPY. 3. Alternatively, type `abc` or `12.345` as the amount.
- **Expected:** A message on the amount ("¥ has no decimals"), and the shares re-scaled or flagged.
- **Actual:** `toMinor` returns null, so `totalMinor` is 0 and `canSubmit` is false. The submit button greys out, the "Shares add up / still to assign" line disappears, and nothing says why. The amount error is only ever set inside `submit`, which can't run while the button is disabled, so no invalid-format amount is ever explained. After the switch to JPY the share boxes still read 333.5, an invalid yen value, with no warning.
- **Evidence:** `exact-jpy-390.png`; script output `after JPY ['…=333.5' ×3] [] … submit disabled true`.
- **Why it matters:** People using two currencies, the reason F-B1 added the picker, get a form that won't submit and doesn't say why.
- **Suggested fix:** Validate the amount on change or blur with the same parser and show the error. Keep the submit button enabled and validate on submit (U07-3), or list the blocking reasons next to it. When the currency's decimals change, re-format or clear the exact shares.
- **Prior research:** same family as U20-14 (household amount gives no feedback) and U07-3. This screen and the currency-switch case are new.

### BU2-6: A group with only you can be created; its "Add expense" opens a form that can't be submitted and says "Add a friend first" to someone who has friends
- **Severity:** medium
- **Category:** flow / copy / state
- **Where:** `/friends/groups/new`, `/friends/new?group=<id>`; also `/friends/new` for a user with no friends
- **Steps to reproduce:** 1. As Asha, who has two friends, create the group "Solo" and pick nobody. It saves and opens the group page with a primary "Add expense" button. 2. Press Add expense.
- **Expected:** Creating a group needs at least one other person, or the form warns "Nobody else is in this group yet". The add form explains what's missing and links to group settings.
- **Actual:** "Group created", "1 person · you". The add form shows the full form with "Who's on this? (1)" and a dashed box reading "Add a friend first — or invite someone to your household.", which is wrong: she has friends, but the group is empty. "Add expense" stays disabled with no reason. A fresh user with no friends gets the same complete but unusable form, with no link to add a friend.
- **Evidence:** `solo-group-390.png`, `solo_friends_new_group_…-390-light.png`, `fresh_friends_new-390-light.png`.
- **Why it matters:** A dead end with misleading instructions right after a success toast.
- **Suggested fix:** Require `memberIds.length ≥ 1` in `groupInput` (or warn in the form). When `candidates.length ≤ 1` and a group is selected, say "Nobody else is in Solo — add people in Group settings" with a link. When there are no friends, replace the form with an empty state that has an Add friend action.
- **Prior research:** new.

### BU2-7: The balance headline starts with a lowercase "you" whenever you owe in the first currency
- **Severity:** low
- **Category:** copy
- **Where:** `/friends/[id]` balance card; `src/ui/web/components/friends/balance.tsx:62` (`BalanceSentence`)
- **Steps to reproduce:** As Ben, who owes Asha ₹800 and is owed $30, open `/friends/<Asha>`.
- **Expected:** "You owe Asha Verma ₹800 · Asha Verma owes you $30".
- **Actual:** "you owe Asha Verma ₹800 · Asha Verma owes you $30". The lowercase string was written for the middle of a sentence and is used at the start of the paragraph too.
- **Evidence:** `b_friends_xr1HTb7cm3iIEpRASIy05p2lfY942fcw-360-dark.png`, `settle-after-390.png`.
- **Why it matters:** This is the page's headline; it looks unfinished.
- **Suggested fix:** Capitalise when `i === 0`.
- **Prior research:** new.

### BU2-8: The direction wording on Friends rows changes with the number of currencies ("₹800 owed" vs "₹100 owed to you")
- **Severity:** low
- **Category:** copy
- **Where:** `/friends` People list; `balance.tsx` `BalanceLabel` (single-currency vs multi-currency branch)
- **Steps to reproduce:** Look at Ben (₹ owed to you, $ you owe) next to Chitra (₹ only).
- **Expected:** The same words for the same direction: "owed to you" / "you owe".
- **Actual:** Ben: "₹800 owed" / "$30 you owe". Chitra: "₹100 owed to you". A bare "owed" doesn't say who owes whom, which is the whole point of the line.
- **Evidence:** `a_friends-390-light.png`, `d_friends-768-dark.png`.
- **Why it matters:** Direction is the thing people misread on a balance screen, and the code's own comment says "a balance is meaningless without its direction".
- **Suggested fix:** Use "owed to you" in the multi-currency branch, or "owes you", to match the person page.
- **Prior research:** new.

### BU2-9: Without a household, your avatar is blue in the shell and amber on every shared expense, with different initials
- **Severity:** low
- **Category:** state / identity colour
- **Where:** nav Me tab, `/account`, desktop sidebar footer (`src/ui/web/screens/app/layout.tsx:20` uses `MEMBER_COLORS[0]`) vs shared-expense chips, the split list and group screens (`friends.self()` uses the identity colour)
- **Steps to reproduce:** As Asha (no household, identity colour `#eda100`), compare the Me tab or sidebar avatar with "You" on `/friends/new` or a group.
- **Expected:** One colour and the same initials for yourself everywhere, and the colour your friends see.
- **Actual:** Shell: blue `#2a78d6` "A" on phones, blue "AV" in the sidebar. Shared ledger: amber "AV", which is also what Ben and Chitra see for her. Several fresh accounts get the same default blue (Dev and Farhan both have `#2a78d6` as their identity colour), so the shell colour can match a friend's.
- **Evidence:** `fresh_friends_new-390-light.png` (orange "EF" in the form, blue "E" in the tab bar), `a_friends_groups_…-1280-light.png` (blue sidebar "AV", amber elsewhere).
- **Why it matters:** Colour is the identity cue on these screens. Not matching yourself is confusing.
- **Suggested fix:** In the shell, use the account's identity colour (`user.color`) when there is no membership.
- **Prior research:** related to U03-9 (colours not unique). The self-mismatch is new.

### BU2-10: The add-friend form keeps a stale server error under a new validation error
- **Severity:** low
- **Category:** state / copy
- **Where:** `/friends` → Add a friend; `friend-forms.tsx` `AddFriendForm` (`serverError` is cleared only once client validation passes)
- **Steps to reproduce:** 1. Add an email you already requested: "You have already sent them a request". 2. Type `not-an-email` and press Add.
- **Expected:** Only "Enter a valid email address".
- **Actual:** Both messages show, one above the other: "Enter a valid email address" and "You have already sent them a request". The old message also stays while you edit the field.
- **Evidence:** `ben-addfriend-errors-390.png`; script output for `"not-an-email"`.
- **Suggested fix:** Clear `serverError` on input change and at the start of every submit.
- **Prior research:** new. The labelling side is U08-12.

### BU2-11: The page for someone you share history with says "Add them as a friend" but has no button and hides their email
- **Severity:** low
- **Category:** flow / copy
- **Where:** `/friends/[id]` when `canShare` is false (an ex-friend, or a friend-of-a-friend from a group)
- **Steps to reproduce:** Asha removes Chitra (once square), then opens `/friends/<Chitra>`.
- **Expected:** An "Add friend" or "Send request" button. The server knows the user id even if the email stays hidden (F-B10).
- **Actual:** The text reads "You are not friends with Chitra Rao, but you share history … Add them as a friend to split something new." No control, and no email on the page, so you need to know their email from somewhere else.
- **Evidence:** `removed-friend-page-390.png`.
- **Suggested fix:** Add a "Send friend request" action that works by user id (a new additive endpoint, or reuse the request flow server-side).
- **Prior research:** new. F-B5 (settle with history-only people) is confirmed fixed on this page.

### BU2-12: A former member's /me keeps household tiles every month, and says nothing about the household having been left
- **Severity:** low
- **Category:** copy / state
- **Where:** `/me` for a user who left their household (`me.tsx:84-99`: tiles show whenever `householdCurrency !== null`)
- **Steps to reproduce:** Esha (personal INR) creates "Esha flat" in USD, pays $1,200 and leaves. Open `/me`.
- **Expected:** The tiles appear while they mean something ("Paid for Esha flat (left 8 Dec)"), and drop out once nothing is paid in the month.
- **Actual:** "Paid for the household $1,200 · Dec · shared things" and a full-width "Total out of pocket — · ledgers use different currencies" for someone with no household, and no household name. The code keeps these for every later month (the condition is "ever had a membership"), so from January she will see "$0" and "—" tiles indefinitely. Her personal "today" also follows the time zone of the household she left (America/New_York): `/api/v1/me/summary` returned `today: 2026-12-08` while it was already the 9th in IST for her INR ledger.
- **Evidence:** `former_me-360-light.png`, `former_me-360-dark.png`.
- **Suggested fix:** Name the household and mark it as left. Hide both tiles when `paidForHousehold === 0` and there is no active membership. Consider a personal time-zone setting, or the device zone, for people with no household.
- **Prior research:** product-review.md defect #11 (personal ledger needs a household) is fixed. These leftovers are new.

### BU2-13: Polish: every new group gets 🏖️; /me has three routes to the same Budgets page; the budget card repeats its own label
- **Severity:** polish
- **Category:** visual / copy
- **Where:** `/friends` Groups list, `/friends/groups/new` (`GROUP_EMOJI[0]` default); `/me` header; `/me/categories` "Monthly budget" card
- **Actual:** "Solo" and "Goa trip" both show 🏖️ and look alike in the list (`after-remove-390.png`). On `/me` the section tab "Budgets", the outline "Budgets" button and the inline "Set one" link sit within 150px of each other and all go to `/me/categories` (`fresh_me-390-light.png`). On `/me/categories` the card titled "Monthly budget" contains a field also labelled "Monthly budget".
- **Suggested fix:** Pick the default group emoji from the name or rotate it, and require a choice on create. On phones, drop the header "Budgets" button where the section tab exists. Retitle the card "Overall budget" (or drop the field label).
- **Prior research:** product-review §7 noted that the Budgets button collided with the pacing badge. That collision is fixed at 390, but the duplication remains.

---

## Prior research re-checked on these screens
| Claim | Status |
|---|---|
| product-review #11: personal ledger needs a household | **Fixed.** `/me`, `/me/**`, `/friends` work with no household (fresh signup) and after leaving. Leftovers in BU2-12. |
| stress-test "Not fixed: `/friends` and `/me` require a household" | **Fixed.** |
| F-B1: balances per currency, currency picker | **Fixed.** ₹ and $ stay on separate lines, a settlement reduces only its own currency, and the form has a currency picker (but see BU2-5). |
| F-B5: settle with anyone you share history with | **Fixed** (BU2-11: you can't re-add them from that page). |
| F-B9: settle-up confirm, overpay warning, undo | **Fixed.** The confirmation and "That is ₹200 more than the ₹800 you owe…" work, and Undo appears. Toast and row issues as U10-5. Group divergence: BU2-1. |
| F-B10: group rosters hide non-friends' emails | **Holds.** Ben sees Chitra by name only. |
| F-B12: no truncated amounts at 360px | **Holds** for two-currency rows at 360. |
| F-D10: confirm before deleting a category | Confirmation exists, **copy is wrong** (BU2-4). |
| product-review §7: "for 8 days" wording | **Still open** (BU2-2). |
| product-review §7: Budgets button collides with the pacing badge on Me | **Fixed** at 390. Duplication remains (BU2-13). |
| F-E5: Friends badge for pending requests | **Present.** Badge "1" for Dev's request (staleness: U29-6). |
