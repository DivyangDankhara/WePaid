# Stress test — 23 September 2026

Seven agents stress-tested WePaid in parallel against an isolated server and database (`data/stress.db`). None of them touched the real `data/wepaid.db`.

- **API security:** authorization, fuzzing and error shapes.
- **Household domain:** 1,170 expenses, with every total recomputed independently.
- **Friends ledger:** hundreds of random splits and settlements, checked against balance invariants.
- **Desktop UI:** every screen, real add/edit/delete flows, accessibility.
- **Mobile and dark mode:** 390px and 360px viewports, both themes.
- **New-user journeys:** multi-account flows through the real UI.
- **Static code review:** transactions, authorization, money handling, performance.

About **140 raw findings** reduced to the **63 distinct fixes** below. Many bugs were found independently by 3–4 agents; the *Sources* column cites every report that saw each one. Full repros, exact numbers and file:line references are in the agent reports (`api-report.md`, `household-report.md`, `friends-report.md`, `code-report.md`, `ui-desktop-report.md`, `ui-mobile-report.md`, `journeys-report.md`).

### What held up

- **Cross-household and cross-user access.** A 45-case attack matrix, 335 checks that non-participants can't see an expense, and 18 that non-members can't see a group. No cross-household or cross-user leak; unknown ids get 404.
- **Household arithmetic.** 0 mismatches over 1,170 expenses in dashboard, People, item summaries and the personal ledger, down to who gets the leftover paisa.
- **Friends arithmetic on valid input.** Every share summed to its expense, A's view of B mirrored B's view of A on all four endpoints, and all balances netted to zero.
- **Browser health.** No console errors, page errors or hydration warnings on any screen, viewport or theme.

Severity: **critical** = loses or corrupts money or breaks the app for a household · **high** = wrong data or a broken core flow · **medium** = real but bounded · **low** / **polish**.

---

## A · Money input and validation

| ID | Sev | Fix | Sources |
|---|---|---|---|
| F-A1 | critical | Parse amounts strictly and cap them at ₹100 crore (`MAX_AMOUNT_MINOR`). Today a pasted card number is saved (the request returns 500), and every summary for the household returns 500 from then on. Junk like `"1e3"` becomes ₹13 and `"12,50"` becomes ₹1,250. | API-1, HH-1, CODE-4, UI-D-1, API-5, HH-9, CODE-10, FR-9, UI-D-10 |
| F-A2 | medium | Bound dates: expenses, settlements and personal expenses must fall between 2000-01-01 and today + 1 day; purchase dates from 1950. Future dates currently pin to the top of every list, and Home and People disagree about them. | API-19, HH-11, UI-D-4, JRN-6 |
| F-A3 | low | Names trimmed to 1–60 characters with friendly messages; passwords can't be all spaces. | API-11, JRN-14, JRN-19, CODE-22 |
| F-A4 | medium | Invite codes are normalised (spaces, dashes and case removed) before the length check. | JRN-5 |
| F-A5 | low | Input schema for editing a member's "member since" date (used by F-C2). | — |

## B · Friends ledger

| ID | Sev | Fix | Sources |
|---|---|---|---|
| F-B1 | critical | **Keep a separate balance per currency.** ₹100 and $100 currently cancel to "settled", a ¥5 settlement clears a ₹5 debt, and one person unfriended another while still owing $50. Balances become per-currency, a settlement reduces only its own currency, and the shared-expense form gets a currency picker. | FR-1, CODE-2, API-4, JRN-1 |
| F-B2 | critical | Editing a shared expense silently drops people the editor isn't friends with; if the dropped person was the payer, every debt flips direction. The fix keeps existing participants. | CODE-1, FR-8 |
| F-B3 | high | Editing enforces the same rules as creating: the payer is on the expense, the group exists, and everyone is in the group. Today an edit can leak a stranger's group name or return 500. | CODE-5, FR-2, FR-4, API-2, API-3 |
| F-B4 | high | Settlements validate `groupId`. Today they write into any group, block its deletion, and return 500 for unknown ids. | FR-3, CODE-6, API-2 |
| F-B5 | high | You can view and settle a balance with anyone you share history with. 22 of 45 pairs in the scale run had balances that nobody could settle. | FR-5, CODE-7 |
| F-B6 | medium | Removing someone from a group checks their balance with the whole group, not just with you. | FR-6, CODE-8 |
| F-B7 | medium | The per-friend ledger and group view paginate. They are silently cut at 200 expenses and 100 settlements today. | FR-7 |
| F-B8 | medium | Shared-expense, share and group-member writes run in transactions. Crossing friend requests no longer return 500. | CODE-3, FR-12, CODE-14 |
| F-B9 | medium | Settle-up asks for confirmation, warns when the amount exceeds what's owed, and can be undone in the app. | UI-M-3, FR-10 |
| F-B10 | low | Group rosters don't show the emails of people who aren't your friends. | CODE-20, API-12 |
| F-B11 | low | No per-counterparty lookup loop; the balance history loads once per request. | CODE-17 |
| F-B12 | low | UI fixes: real member colours, dialogs instead of `window.confirm`, no keyboard pop when viewing, no truncated amounts at 360px, 16px inputs, search wildcards escaped, `?month` validated. | UI-M-8, JRN-21, UI-M-16, UI-M-3, UI-M-10, UI-M-5, CODE-23, API-18 |
| F-B13 | low | Dead code removed (`impactFor`, `balanceBetween`). | CODE-25 |

## C · Household membership and summaries

| ID | Sev | Fix | Sources |
|---|---|---|---|
| F-C1 | high | **When a member leaves, their past share no longer moves onto everyone else.** Today it jumps about ₹45k per member and the deltas stop summing to zero; this is a gap in the per-expense fair-share change. Fair share now includes former members. | HH-2, JRN-2 |
| F-C2 | medium | Membership periods: rejoining opens a new period, so time away isn't charged and history isn't erased. The owner can correct "member since", which replaces the same-calendar-day founder rule. | HH-3, HH-4, JRN-8, CODE-12, JRN-23 |
| F-C3 | medium | Ownership integrity: a household can't end up with no owner. The invite code rotates when a member is removed or the last one leaves. Transferring ownership is atomic. | HH-7, API-7, CODE-13, HH-10, API-9, CODE-14 |
| F-C4 | high | **Changing currency rescales every amount 100×** (₹13,373.25 → ¥1,337,325). The fix blocks changes across currencies with different decimal places once amounts exist; a change within the same class is an explicit, confirmed relabel. | API-6, HH-8, CODE-11, JRN-3 |
| F-C5 | medium | The database runs with WAL and a busy timeout. Household create and join run in transactions (today a double click creates two memberships). | CODE-3, CODE-14 |
| F-C6 | medium | Summaries: `?month` validated, the item year total respects the month, cost of ownership is right with odd purchase dates, and "paid for household" survives leaving. | API-18, HH-15, HH-16, HH-17, HH-19 |
| F-C7 | medium | No whole-history loads. The item summary reads only that item, and Home doesn't load history twice. | CODE-19 |
| F-C8 | low | "Today" comes from one place and follows the configured time zone. | CODE-24 |
| F-C9 | medium | **Screens:** Home prompts the owner to invite the family, headline money is rounded to whole rupees, and ahead/behind is the main number. People gets a former-members section, clearer copy, stable member order and a matrix that works on phones. Settings shows emails only to the owner and gets a share-invite button and confirmations for code regeneration and currency changes. Profile colour swatches are announced by name. | JRN-4, UI-D-8, UI-D-19, JRN-16, UI-M-14, UI-D-21, CODE-20, JRN-17, UI-D-16 |
| F-C10 | low | The seed's `--fresh` refuses to run in production and only wipes demo-owned records. | CODE-18 |
| F-C11 | low | Household server actions validate their argument types. | CODE-21 |

## D · Expenses, items and personal ledger

| ID | Sev | Fix | Sources |
|---|---|---|---|
| F-D1 | critical | Every money write goes through one parser (`parseAmountOrThrow`). JPY decimals give a field error instead of silently wiping the value. | API-10, HH-12 + F-A1 |
| F-D2 | medium | Participants: a PATCH that leaves out the list keeps it, "everyone" is detected by who's in the set rather than the list length, and departed members can't be newly added. | HH-6, CODE-9, HH-5, API-13 |
| F-D3 | medium | `PATCH /items` is partial and no longer wipes the purchase price. | HH-18 |
| F-D4 | medium | Transactions for expense + participant writes and for first-use personal profile creation. | CODE-3 |
| F-D5 | medium | Personal-ledger currency changes follow the same rule as F-C4. | CODE-11 |
| F-D6 | low | Labels match existing casing ("groceries" becomes "Groceries"); search escapes wildcards; `?month` validated. | HH-13, HH-14, CODE-23, API-18 |
| F-D7 | high | Expense filters: changing a filter resets to page 1 (today it shows "Nothing matches" under a non-zero total), a filter picked while search is debouncing isn't lost, and search stays in sync after Back. | UI-D-2, UI-D-3, UI-D-11 |
| F-D8 | high | Phone forms: the submit button is full height (22px today), the item form doesn't overflow sideways, a real icon picker, no keyboard pop when viewing, and 16px inputs. | UI-M-1, UI-M-2, UI-M-3, UI-D-14, UI-M-5 |
| F-D9 | medium | Focus returns to the amount after "Save & add another", radio groups work with arrow keys, and payer chips in the edit sheet wrap. | UI-D-9, UI-D-17, UI-D-15 |
| F-D10 | low | Feedback: confirm before deleting a category, toasts for item changes, correct cost-of-ownership hint, `/me` bar scale, one-off labels don't become permanent chips, and a path to add an item from the expense form. | UI-D-13, UI-D-12, UI-D-20, UI-D-23, JRN-15, UI-M-10 |
| F-D11 | low | Server actions validate their argument types. | CODE-21 |

## E · Design system and app shell

| ID | Sev | Fix | Sources |
|---|---|---|---|
| F-E1 | medium | Contrast: green/red money ≥ 4.5:1 in light mode (3.2–4.3:1 today), visible input borders (1.3:1 today), text on the brand colour in dark mode, and the chart's current month. | UI-D-5, UI-M-11, UI-M-9, UI-M-12, UI-M-13 |
| F-E2 | medium | Avatar initials use the correct WCAG luminance (2.2–4.4:1 today). | UI-D-6, UI-M-8 |
| F-E3 | medium | A visible focus ring, including on selected chips. | UI-D-7 |
| F-E4 | medium | Touch targets ≥ 44px on phones; 16px form text so iOS doesn't zoom. | UI-M-4, UI-M-5 |
| F-E5 | medium | Shell: the header respects the notch, sheets are full width with safe-area padding, the top bar sits on the content grid, landmarks and headings are in place, and Friends shows a badge for pending requests. | UI-M-6, UI-M-7, UI-D-22, UI-D-18, JRN-13 |
| F-E6 | low | 12px minimum text in shared components. | UI-M-15 |

## F · Platform, auth, onboarding and landing

| ID | Sev | Fix | Sources |
|---|---|---|---|
| F-F1 | medium | Sign-out and revocation take effect immediately (up to 5 minutes today); bearer tokens must carry their signature; explicit rate-limit rules. | API-14, JRN-11, API-15, CODE-16 |
| F-F2 | medium | Better Auth hooks enforce name length and reject blank passwords server-side. | API-11, JRN-14, CODE-22 |
| F-F3 | medium | Sign-in and sign-up work from `fetch` clients without an `Origin` header (the documented sample client gets 403 today). | API-8 |
| F-F4 | low | JSON 404/405 for unknown `/api/v1` routes and methods, 415 for non-JSON bodies, and the user resolved once per request. | API-16, CODE-22, CODE-19 |
| F-F5 | medium | Onboarding: the invite field accepts pasted codes, the "I have an invite code" link goes somewhere useful, sign-in returns you to the page you opened, the duplicate-email error links to sign in, and removed members are told why. | JRN-5, JRN-9, JRN-7, JRN-20, JRN-18 |
| F-F6 | medium | Landing and FAQ copy match the product (friends, splitting between some members). | JRN-10 |
| F-F7 | low | `TZ` set in the Dockerfile; manifest theme. | CODE-24, UI-M-17 |
| F-F8 | low | Lint layer rules become allowlists and catch the imports they miss today. | CODE-25 |

---

## Not fixed in this round

**By design or accepted risk**
- The friend-request error and sign-up both reveal whether an email has an account (FR-11, CODE-15). That's inherent to inviting by email, and sign-up already reveals it. There's no email verification because there's no mail server.
- `/api/auth/*` errors use Better Auth's shape (API-17). This will be documented rather than changed.
- `/friends` and `/me` require a household (a known item from an earlier review).

**Features that need a product decision first** (the agents' improvement ideas — worth doing, but they're features, not fixes)
- Recurring expenses and bill templates with a "due this week" card (HH-IMP-2).
- A rename/merge tool for labels (HH-IMP-1; the case-normalisation part is in F-D6).
- Default participants per item (HH-IMP-5).
- Household-defined item categories (HH-IMP-6).
- Item merge and "mark as sold" (HH-IMP-7).
- Household budgets (HH-IMP-8).
- Currency *conversion* rather than a lock (HH-IMP-4).
- Smarter entry (HH-IMP-10).

---

## Outcome

Six fix agents worked on separate files in parallel. **62 of the 63 fixes are done; F-F4 is partly done.** After all six packages landed, together:
- `npm run check` passes: lint clean, types clean, 536 unit tests (175 before).
- The production build succeeds.
- The Playwright suite passes (26 passed, 1 opt-in screenshot test skipped) against a freshly seeded, isolated database.
- A browser pass at 1280px and 390px in both themes found no horizontal overflow on any screen and no console errors. That includes the item form, which used to overflow by 96–126px.

**Left open, all small:**
- **`/login?next=` after visiting a page while signed out.** It works after server actions, but not after plain page loads. That needs a `src/proxy.ts`, which the project deliberately doesn't have. Until then those visits land on a plain `/login`.
- **Malformed percent-encoding** in an `/api/v1` URL gets Next.js's plain-text error, not JSON. It needs the same proxy.
- **JSON 405** on routes that don't export a method. A `methodNotAllowed` helper exists; wiring it means touching about 40 route files.
- **"You were removed from <household>" on onboarding (JRN-18).** Nothing yet records *removed* as distinct from *left*.

**Deployment notes**
- The database now runs in **WAL mode**. Back up `wepaid.db` together with its `-wal` and `-shm` files, or checkpoint first.
- Migrations `0003_expense_participants` and `0004_member_periods` apply on the next boot. `0004` backfills one membership period per member, so everyone's current numbers stay the same.
- Behind a reverse proxy, set `AUTH_TRUSTED_PROXIES` / `AUTH_IP_HEADERS` (see `.env.example`); otherwise sign-in rate limits collapse into one shared bucket.
