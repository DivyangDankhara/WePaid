# BU4: Cross-cutting sweeps of the web app (responsive 320–1920, dark-mode flash, forced colours, zoom/reflow, text spacing, touch ergonomics, icons/imagery, visual consistency, validation as a set, microcopy, money and date display)

Method: Playwright (Chromium, deviceScaleFactor 1) against http://localhost:3000 as alex@demo.local and my own users `bu4-<n>@hammer.local`.
Scripts in `/tmp/claude-0/s/578837205815/scratchpad/hammer/BU4/` (`overflow.cjs`, `clip.cjs`, `tablet.cjs`, …); screenshots in
`/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/`. Already-filed issues are referenced by id and not repeated.

Baseline that holds (not findings): with the demo data, none of the 22 signed-in routes (plus 404) overflows horizontally
(`documentElement.scrollWidth == clientWidth`, and no element outside the viewport outside a scroller) at 320, 360, 390, 414, 768,
1024, 1280 or 1920, light or dark. The page-level overflow that exists comes from long names (U05-1, U05-2, U09-10) and big amounts (U05-3).

### BU4-1: Four different currencies all print as a bare "$" on Friends, so a multi-currency balance reads "$12.50 · $20 · $5 · $50" with no way to tell USD from AUD, CAD or SGD
- **Severity:** medium
- **Category:** money display / correctness of meaning
- **Where:** `/friends` (totals card and People rows), `/friends/:userId` (headline lines, shared history, settle-up "owes" hint), group pages; every width, both themes. Code: `packages/core/src/domain/constants.ts:60-70` (`en-US`, `en-AU`, `en-CA`, `en-SG` locales), `packages/core/src/domain/money.ts` `formatMoney` (default `currencyDisplay: "symbol"`, so each locale prints its *own* dollar as "$").
- **Steps to reproduce:**
  1. Sign in as `bu4-1@hammer.local` / `hammer-pass-1` (friends with `bu4-2@hammer.local`).
  2. The two share six expenses, one each in USD 100, CAD 40, AUD 25, SGD 10, JPY 5000, EUR 1234.50 (created through `POST /api/v1/shared`, all allowed by the shared-expense currency picker).
  3. Open `/friends`, then the friend's page, at 390×844.
- **Expected:** every amount that is not in the viewer's own currency says which currency it is ("US$50", "A$12.50", "CA$20", "S$5", or "$50 USD"), as the settle-up picker already does with its "¥ JPY" label.
- **Actual:** the "You are owed" stack and the People row read `¥2,500 · $12.50 · $20 · 617,25 € · $5 · $50`. The friend page says "La Dollar owes you $12.50 ·", "…$20 ·", "…$5 ·", "…$50" on four separate lines, and the shared-history rows read "You paid $25", "You paid $40", "You paid $10". Only the row label I typed ("AUD dinner") tells them apart. `new Intl.NumberFormat("en-AU",{style:"currency",currency:"AUD"}).format(25)` → "$25.00" (same for en-CA/CAD, en-SG/SGD).
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/multi-cur-friends-390.png`, `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/multi-cur-friend-390.png`; `GET /api/v1/balances` for bu4-1 returns six currencies (USD 5000, CAD 2000, AUD 1250, SGD 500, JPY 2500, EUR 61725 minor).
- **Why it matters:** this ledger exists to say who owes whom. "$50" versus "$5" in different currencies can't be settled correctly; an Australian and a Canadian friend see each other's balances as the same unit. The ordering of the stack (JPY, AUD, CAD, EUR, SGD, USD) also follows the API, not the user's currency.
- **Suggested fix:** in `formatMoney`, add a `display` option and use `currencyDisplay: "narrowSymbol"` only for the viewer's home currency; for any other currency on the friends ledger use the en locale's standard symbol (`new Intl.NumberFormat("en", {style:"currency", currency})` gives "A$1,500.00", "CA$1,500.00", "SGD 1,500.00", but plain "$1,500.00" for USD, so USD needs `currencyDisplay: "code"` or an explicit "US$" when another dollar is on screen), or append the ISO code. Sort multi-currency stacks with the viewer's currency first.
- **Prior research:** new. (C01-x covers the *input* side of "$" being ambiguous; BU2-8 covers the wording of multi-currency rows.)

### BU4-2: The amount field in a euro household rejects euros written the way the app writes them ("1.234,56" → "Use numbers only, like 1,250.50")
- **Severity:** medium
- **Category:** validation / money input / copy
- **Where:** `/expenses/new`, `/me/expenses/new`, the expense edit sheet and the item form's purchase price in any EUR household (and EUR shared expenses). Code: `packages/core/src/domain/money.ts` `NUMBER_SHAPES` (no `1.234,56` shape), `localeFor("EUR") = "de-DE"` in `constants.ts:63`; the hint text is hard-coded in `packages/core/src/application/amount.ts:14`.
- **Steps to reproduce:**
  1. Sign in as `bu4-3@hammer.local` / `hammer-pass-1` (household "Utc Euro home", EUR, UTC).
  2. Every amount on Home and Expenses is shown German-style: "1.234,56 €", "15.000 €", "2.516.236 €".
  3. Open `/expenses/new` and type amounts in that same style, then submit.
- **Expected:** the field accepts the format the household's own screens print (or at least the hint matches it: "like 1.250,50"), and "1.500" (which the app itself prints for fifteen hundred euros) is not read as 1.5.
- **Actual (measured, `eur.cjs`):**
  - `1.234,56` → no preview, error **"Use numbers only, like 1,250.50"** (an en-US example in a de-DE household).
  - `1.500` → error **"Use at most 2 decimal places"** (the app shows 1500 € as "1.500 €").
  - `12,500` → accepted as **12.500 €** (twelve thousand five hundred); `12,50` → 12,50 €; `1500,5` → 1.500,50 €.
  - Editing an existing 1.234,56 € expense prefills the field with "1234.56" (`toInputValue`), so the same amount is shown three ways on one sheet.
- **Evidence:** `node /tmp/claude-0/s/578837205815/scratchpad/hammer/BU4/eur.cjs bu4-3.json /expenses/new` output above; `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/cur/u3_home-360.png` (German formatting throughout).
- **Why it matters:** German/French/Spanish users type thousands with dots; they are told their number is not a number, with an example in a convention the app itself doesn't use. "12,500" silently means 12 500 €, the opposite of what a de-DE reader expects (the preview does show "12.500 €", which is the only safeguard).
- **Suggested fix:** pick per-currency separators from the display locale (`Intl.NumberFormat(locale).formatToParts(1234.5)` gives group "." and decimal ","), add a `^\d{1,3}(\.\d{3})+(,\d{1,2})?$` shape for comma-decimal locales, build the hint from `formatMoney(125050, currency)` ("like 1.250,50 €"), and make `toInputValue` emit the locale's decimal separator. Alternatively, format EUR in an English locale (`en-IE`: "€1,234.56") so display and input agree.
- **Prior research:** new (U05-5 / U18-4 cover the EUR chart axis only).

### BU4-3: The same money is rounded on Home but exact on Me: "$12" vs "$12.39" for the same household spend, and "$0 this month" when you spent $0.05
- **Severity:** low
- **Category:** money display / consistency
- **Where:** `/home` (headline, "Where it went", "Who paid", "Your personal spending" card) vs `/me` (headline, "Paid for the household", "Total out of pocket", 12-month axis). Code: `src/ui/web/screens/app/home.tsx` uses `formatMoney(…, { round: true })` via its `money()` helper; `src/ui/web/screens/app/me.tsx` calls `formatMoney` without `round`.
- **Steps to reproduce:** sign in as `bu4-2@hammer.local` (USD household with expenses $12.34 and $0.05 this month, and a $0.05 personal expense); open `/home`, then `/me`. Repeat with `bu4-3@hammer.local` (EUR).
- **Expected:** one rule for headline/tile money across the dashboards (BU1-4 asks the same for People), and a non-zero amount never printed as zero.
- **Actual:**
  - Home headline **$12**, "Who paid … of $12", "Car $12"; the Recent rows below it are $12.34 and $0.05. `/me` shows the same household figure as "Paid for the household **$12.39**".
  - Home's personal card: "**$0 this month**, just yours", while `/me` says "**$0.05**". EUR: Home "**1 €** this month" for 0,99 €; headline "1.236 €" over rows 1.234,56 € + 0,99 €.
  - `/me` 12-month axis prints ticks "$0.1", "$0", "0": two zeros for different values (compact notation with one decimal).
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/cur/u2_home-360.png`, `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/usd-me-390.png`, `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/cur/u3_home-360.png`.
- **Why it matters:** two screens a tap apart disagree on the same total, and "$0 this month" tells someone who did log spending that nothing was recorded. Rounding is fine for INR/JPY headlines; for USD/EUR/GBP the cents are a large share of small amounts.
- **Suggested fix:** decide once (e.g. round only stat tiles and headlines ≥ 100 units, never round a non-zero value to zero: show "<$1"), put it in a shared `HeadlineMoney` helper used by Home, Me and People, and give the chart axis a `nice` tick step of at least one whole unit.
- **Prior research:** BU1-4 (People only); docs/reviews/07-ux-flows.md §4 asked People to round. The cross-screen mismatch and the round-to-zero case are new.

### BU4-4: In forced-colours (Windows contrast themes) every bar and budget meter disappears, and nothing marks the current tab, section or range
- **Severity:** medium
- **Category:** a11y (WCAG 1.4.11 non-text contrast, 1.4.1 use of colour) / forced colours
- **Where:** `/home` ("Where it went", "Who paid" bars), `/people` (person cards' share bars), `/me` and `/me/categories` (budget meters), `/items/:id` (year bars); the phone bottom bar, the `SectionTabs` (Overview · Expenses · Items · People, Overview · My expenses · Budgets), the People range switch (This month / This year / All time) and the desktop sidebar. Code: bars are `div`s whose only paint is `bg-*` (`src/ui/web/components/app/bar-list.tsx`, `src/ui/web/screens/app/people.tsx`, `src/ui/web/screens/app/items.tsx`, `src/ui/web/components/personal/budget-meter.tsx`); selected states are `bg-background`/`bg-muted` only. No `forced-colors` rule exists anywhere in `src/ui/web` (`grep -rn forced-color src/ui/web` → nothing).
- **Steps to reproduce:**
  1. Playwright context `{ forcedColors: 'active', colorScheme: 'light' }` (or Edge with a Windows contrast theme), signed in as alex, 1280×900 and 390×844.
  2. Read computed styles of the bar fills/tracks (`main [style*=width]` under 12px tall) and of `a[aria-current=page]` vs its siblings (`fc2.cjs`, `fc3.cjs`).
- **Expected:** bars and meters keep a visible fill against their track (e.g. `forced-color-adjust: none` with `CanvasText` fill, or a `1px solid CanvasText` border on the track), and the current tab/section/range is shown by more than a background (border, underline, `Highlight` fill or weight).
- **Actual:**
  - Every bar fill **and** track computes to `rgb(255,255,255)` (Canvas) with `border: 0px` on `/home`, `/people`, `/me`, `/me/categories`: the bars, their lengths and the "trending over"/over-budget meters are gone; only the numbers remain. (The SVG 12-month chart keeps its `fill`, so it survives.)
  - Current page in the section tabs, the range switch and the sidebar: `background rgb(255,255,255)`, border 0, weight 500, no underline; siblings: transparent over the same Canvas, weight 500. Bottom bar: the current item ("Home", `aria-current=true`) and the rest are identical (`color rgb(0,0,159)` LinkText, weight 500). So there is no visual "you are here" anywhere in the navigation.
- **Evidence:** `node /tmp/claude-0/s/578837205815/scratchpad/hammer/BU4/fc2.cjs` and `fc3.cjs` output (e.g. `active /home {"bars":[{"fill":"rgb(255, 255, 255)","track":"rgb(255, 255, 255)","border":"0px 0px"…`, `People | page | rgb(255, 255, 255) | 0px … | 500` next to `Items |  | rgba(255, 255, 255, 0) | 0px … | 500`). Headless screenshots don't paint forced colours, so the evidence is computed style, as in U09-1.
- **Why it matters:** contrast-theme users (low vision, migraine, photophobia) lose the app's main visualisations and every "where am I" cue; a budget that is over shows nothing at all (combine with U12-1: the meter's ARIA also caps at 100%).
- **Suggested fix:** one block in `globals.css`: `@media (forced-colors: active) { [data-slot=meter-track], .bar-track { border: 1px solid CanvasText } [data-slot=meter-fill], .bar-fill { forced-color-adjust: none; background: CanvasText } a[aria-current=page], [aria-selected=true], [data-active] { outline: 2px solid Highlight; outline-offset: -2px } }` (adding data-slots to the bar/meter parts), plus an underline or weight change for the current tab that works in all modes.
- **Prior research:** U09-1 covers chips/swatches only; bars, meters and navigation state in forced colours are new.

### BU4-5: At 320 CSS px (400% zoom of a 1280 window) people's names are cut to one letter, and text-spacing overrides push three pages 3–5px sideways
- **Severity:** low
- **Category:** layout / a11y (WCAG 1.4.10 reflow, 1.4.12 text spacing)
- **Where:** 320×800, light and dark: `/friends` (People list), `/people` ("Total per person" row), `/settings` (member rows; also at 360/390); text-spacing at 320: `/home`, `/items/:id`, `/people`, `/` (landing).
- **Steps to reproduce:** 1. Sign in as alex; set the window to 320×800 (or 1280 wide at 400% zoom). 2. Open `/friends`, `/people`, `/settings`. 3. For 1.4.12, inject `* { line-height:1.5!important; letter-spacing:.12em!important; word-spacing:.16em!important } p { margin-bottom:2em!important }` and compare `scrollWidth`.
- **Expected:** a three-letter name fits at 320; badges wrap under the name rather than squeezing it; no horizontal scroll with text spacing.
- **Actual:**
  - `/friends`: "Sam" is drawn as "**S…**" (text 30px, box 18px) because the "Household" badge sits on the same line; Meera's email is cut too.
  - `/people`: the phone "Total per person" row reads "**Y…** ₹1,20,171 · **Pri…** ₹36,564 · **S…** ₹1,19,903": the only per-person total on the page with no readable names.
  - `/settings`: "priya@demo.local · member since 9 Aug 2026" gets 100px at 320 and 140–170px at 360/390, so "member since …" is never visible for Priya or Sam on any phone (the action icons take the rest of the row).
  - With text spacing at 320: page `scrollWidth − clientWidth` = 3px (`/home`, `/`), 4px (`/items/:id`), 5px (`/people`). Nothing is clipped (the probe found no new `overflow:hidden` clipping on any of the 23 routes at 390 or 320), so this is minor.
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/w320/_friends_320_light.png`, `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/w320/_people_320_light.png`, `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/w320/_settings_320_light.png`; `clip.cjs` output (`{"ell":1,"txt":"Sam","sw":30,"cw":18}`, `{"txt":"priya@demo.local · member since 9 Aug 2026","sw":251,"cw":100}`); `ts.cjs 320`.
- **Why it matters:** low-vision users at 400% zoom get "S…" and "Y…" in the money-who-owes-whom rows; a single letter is not a name.
- **Suggested fix:** let the Household badge wrap below the name (`flex-wrap`) or turn it into an icon with an `sr-only` label below `sm`; give the totals row a two-column grid (`grid-cols-[auto_1fr]`) instead of truncating names; put "member since" on its own line in Settings rows.
- **Prior research:** new (U05-1/U09-10 cover long names; these are three-letter names).

### BU4-6: Tablets (768–1023px) get the phone layout stretched to full width: one column of 736–991px cards, 600–900px bars, and a five-item bottom bar spread across the screen
- **Severity:** low
- **Category:** layout / responsive (awkward breakpoint)
- **Where:** every signed-in screen at 768×1024, 900×1024 and 1023×800 (iPad portrait, small laptops, split-screen), both themes. Code: `src/ui/web/components/app/app-shell.tsx:41,59,68` (sidebar only at `lg`, main `max-w-5xl`), `src/ui/web/screens/app/home.tsx:127` and `friends.tsx:57` (two columns only at `lg`), `nav.tsx:257` (bottom bar at full width).
- **Steps to reproduce:** sign in as alex; open `/home`, `/expenses`, `/people` at 768, 900 and 1023 wide; then at 1024.
- **Expected:** a tablet layout: either the sidebar from `md`, or the content column capped at a readable width (~640–720px) with two-column card grids from `md`, and a bottom bar whose items stay grouped.
- **Actual (`tablet.cjs`):**
  - 768: three cards on Home each **736px** wide, one per row; the "Where it went" and "Who paid" bars run ~600px for a ₹520 vs ₹8,534 comparison; stat tiles are 240px each with the figure in the left third. 900: cards **868px**. 1023: cards **991px**, bars ~900px.
  - At 1024 the layout flips to the sidebar with two 344px cards side by side, so one pixel changes the card width from 991 to 344px.
  - The bottom bar's five targets sit at x = 186/285/384/483/582 (768) and 313/412/511/611/710 (1023): a phone bar centred in a wide screen, with the section tabs above stretched to the full width (four 184px tabs at 768).
  - Expense rows at 1000px put the label at x≈72 and the amount at x≈970: 900px of empty row between what and how much.
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/tab/_home_768_light.png`, `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/tab/_home_1024_light.png`, `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/expenses-1000-dark.png`, `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/home-1000.png`.
- **Why it matters:** iPads and half-width desktop windows are a common way to review household spend; long rows are hard to scan (eye has to jump 900px from label to amount), and bar charts that fill 900px exaggerate small differences.
- **Suggested fix:** cap `main` at `max-w-2xl` below `lg` (or switch the shell to the sidebar at `md`), use `md:grid-cols-2` for the Home/Friends card grids and `md:grid-cols-3` for stat tiles, and give the bottom bar `max-w-md mx-auto` for its items.
- **Prior research:** U06-4 notes the 768/1024 filter wrapping and U06-6 the title jump; the stretched single-column tablet layout is new. docs/mobile-design-brief.md does not cover tablets.

### BU4-7: Microcopy: the same action has three names between the button, the page title and the submit; "People" names two different lists
- **Severity:** low
- **Category:** copy / terminology
- **Where:** labels collected from every route at 390 and 1280 (`copy.cjs`, `copy.txt`).
- **Steps to reproduce:** follow each create flow and read the entry button, the page/dialog title and the submit button.
- **Expected:** one verb and one noun per action (e.g. "Add item" → "Add item" → "Add item"), and one meaning per section title.
- **Actual:**

  | Flow | Entry point | Page / dialog title | Submit |
  |---|---|---|---|
  | Item | "Add item" (`/items`), "Add your first item", "Not listed? Add an item" | "Add an item" | "Add item" |
  | Shared expense | floating "Add shared expense", friend page "Add expense" | "Add a shared expense" | "Add expense" |
  | Group | "New group" (page header), plus "New" or, with no groups, "Create one" in the Groups card | "New group" | "Create group" (edit: "Save group") |
  | Category | "New category" | dialog "New category" / "Edit <name>" | "Add category" / "Save" |
  | Household | onboarding tab "Create a household" | "New household" | "Create household" |
  | Friend | card "Add a friend" | – | "Add" |
  | Edit | item: "Edit Car"; shared expense: "Edit"; household expense: sheet | – | "Save changes" / "Save" |

  - "People" is the household members page (`/people`, sidebar "People") **and** the friends list card on `/friends` ("People · Tap someone to see what you have shared"), which lists non-household friends. In a no-household account the Friends page's "People" card is the only "People" there is.
  - On an empty `/items` the page shows "Add item" in the header and "Add your first item" in the empty state 240px below it: two primary buttons for one action.
  - Section labels on `/account` are upper-case ("ACCOUNT", "THEME", "YOUR MONEY") while card titles everywhere else are sentence case; screen readers read them letter-spaced as headings "ACCOUNT".
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/hammer/BU4/copy.txt`; `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/empty-montage.png` (empty Items with two CTAs, Friends "People" card).
- **Why it matters:** a mismatch between the button you pressed and the page you land on makes people wonder whether they are in the right place ("New group" → "Create group" is fine; "Add shared expense" → title "Add a shared expense" → button "Add expense" in a household-looking form is the one that confuses, see U29-7). "People" on Friends invites the question whether household members are friends.
- **Suggested fix:** use "Add <thing>" everywhere for creating (Add item, Add group, Add category, Add shared expense) and repeat the entry label as the page title and submit label; rename the Friends card to "Friends" (or "Your friends"); drop the header "Add item" when the empty state shows; use sentence case for the `/account` section labels (or the `text-xs uppercase` style consistently, with `aria-label` in sentence case).
- **Prior research:** BU1-10 covers the five names of the personal overview (Me / Your spending / Personal / Your money); BU3-17 the invite sign-up copy. The verb/title/submit mismatch and the double "People" are new.

### BU4-8: Dates: September is "Sept" among three-letter months, and "Today/Yesterday" exists only in two of the three ledgers
- **Severity:** polish
- **Category:** copy / date display
- **Where:** `packages/core/src/domain/dates.ts:128-131` (`en-GB` short-month formatters); `src/ui/web/components/friends/shared-expense-list.tsx:137,172,181` (`formatDate`, no `relativeDay`) vs `expense-list.tsx:71` and `personal-expense-list.tsx:73` (`relativeDay`).
- **Steps to reproduce:** 1. As alex open `/expenses?month=2026-09` and `/home` (chart ticks). 2. Open `/friends/:userId` for a friend with something shared today or yesterday, and `/home` "Recent".
- **Expected:** one abbreviation style ("Sep", as the code comments in `dates.ts` say: `"2026-09-21" → "21 Sep"`), and the same relative-day rule wherever a list shows dates.
- **Actual:**
  - Current ICU's `en-GB` short month for September is **"Sept"**: day headers read "29 Sept, 28 Sept, … 1 Sept", the chart ticks "Jan Mar May Jul **Sept** Nov", while every other month is three letters. Node: `new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short"}).format(new Date(Date.UTC(2026,8,9)))` → "9 Sept". It also makes the output depend on the ICU version (older runtimes and Hermes may print "Sep"), so web and mobile can disagree.
  - Household and personal lists group by day and say "Today"/"Yesterday"; the shared-with-friends lists put a "5 Dec" date column on every row and never say "Today"; the shared-expense detail page and the expense sheet use "5 Dec 2026" (always with year).
  - The time-zone sweep (UTC, America/Los_Angeles and Pacific/Kiritimati households, `bu4-1..3@hammer.local`) found household "Today/Yesterday" and month labels correct for each zone. I re-confirmed BC1-1 in the UI (a no-household user in Los Angeles adds an expense at 22:31 on 8 Dec with the form's default date 2026-12-08, and the list files it under "Yesterday", because the personal ledger uses Asia/Kolkata) and U08-9 (household form defaults to the device day); not re-filed.
- **Evidence:** `node /tmp/claude-0/s/578837205815/scratchpad/hammer/BU4/txt.cjs alex.json "/expenses?month=2026-09" "\\d+ Sept?\\b"` → `['29 Sept', '28 Sept', …]`; `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/multi-cur-friend-390.png` (date column); `tz4.cjs` output.
- **Why it matters:** small, but "Sept" stands out in a column of "Aug/Oct", and recency reads differently in each ledger.
- **Suggested fix:** format short months from a fixed table (`["Jan", …, "Sep", …]`) or use `en-US` month names with a day-first pattern; use `relativeDay` (with the viewer's zone) in `shared-expense-list.tsx` too.
- **Prior research:** new ("Sept" appears in U01/U03/U18 tick lists but was not flagged).

### BU4-9: Icons and imagery: `/favicon.ico` is a 404 HTML page, the app-icon orange isn't the brand orange, the yen sign is a full-width fallback glyph, and arrows come in three forms
- **Severity:** polish
- **Category:** icons / imagery / consistency
- **Where:** `src/app/icon.svg`, `src/app/apple-icon.tsx`, `src/app/opengraph-image.tsx`, `public/icons/*.png` (all `#e5602c`); `src/ui/web/styles/globals.css:166,187` (`--brand`); `packages/core/src/domain/constants.ts` (`JPY` → `ja-JP`); `src/ui/web/screens/app/home.tsx`, `me.tsx` ("→" text), `components/ui/card.tsx` callers (lucide `ArrowRight`), `screens/app/account.tsx:26,31,61` (chevrons 20 vs 16px).
- **Steps to reproduce / Actual:**
  1. `curl -s -o /dev/null -w '%{http_code} %{content_type} %{size_download}' http://localhost:3000/favicon.ico` → **`404 text/html 16735`**: every browser, feed reader or link unfurler that asks for the conventional path gets the full not-found page (and a server render). `<link rel="icon" href="/icon.svg…">` exists, so browsers that read the HTML are fine.
  2. App icon, apple-touch icon, maskable icon and OG image fill: **#e5602c** (oklch 0.650 0.178 40). In-app `--brand` (the logo tile in the header/sidebar): **#ef6c22** light, **#f98942** dark with a near-black mark (`--brand-foreground: oklch(0.2 0 0)`). So the installed icon (white mark on #e5602c) sits next to an in-app logo that is a different orange, and in dark mode a different mark colour.
  3. JPY households: `formatMoney` with `ja-JP` prints the full-width **"￥"** (U+FFE5). Geist has no glyph for it; the fallback is drawn 1 em wide: at 48px the sign is **48px** vs 29px for "¥" and 32px for "$", which reads as "￥ 251,500" with a gap in every headline and row (`yen.cjs`; `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU4/cur/u1_home-360.png`).
  4. "See all" links: "All items" and "People" use a 14px lucide `ArrowRight` in a button-styled CardAction; "All expenses →", "All personal expenses →" and "Older →" use a text "→" in a plain link; `/account` uses 20px chevrons on the profile row and 16px on the others. Icon inventory (`icons.cjs`): sizes 12/14/16/20/24px all at stroke 2, except the bar's "+" (2.5); that part is consistent.
- **Expected:** a real `/favicon.ico` (or a redirect to `/icon.svg`); one brand orange in assets and UI; a half-width yen (format JPY with the `en` locale: "¥1,500"; `ja-JP` gives "￥" even with `narrowSymbol`) or a font that covers U+FFE5; one "see all" pattern.
- **Why it matters:** brand polish and scan-ability; the full-width yen makes every JPY figure look mis-spaced.
- **Suggested fix:** add `src/app/favicon.ico`; regenerate the icons from `--brand` (#ef6c22) or move `--brand` to #e5602c; for JPY switch the display locale to `en` (→ "¥1,500"); use the CardAction `ArrowRight` for all "see all" links.
- **Prior research:** BU3-11 covers the OG image URL (`metadataBase`); U18-4 the JPY axis units. These items are new.

### BU4-10: Validation as a set: client errors are consistent, but server errors come back four different ways, drop focus on every form, and some show the auth library's raw text
- **Severity:** low
- **Category:** validation / a11y / copy
- **Where:** all web forms. Code: inline `FieldError` server errors in `auth-forms.tsx:58,147`, `item-form.tsx:228`, `expense-form.tsx:391`, onboarding; plain (non-alert) inline text in the add-friend card (`friend-forms.tsx`); toasts in `settings-forms.tsx:73` (household save), `account-forms.tsx:29` (account name), `friend-forms.tsx:84,121,499`, `expense-sheet.tsx:88`, `item-danger-zone.tsx:49,76`; raw library text in `account-forms.tsx:29,76` (`error.message` from Better Auth).
- **Steps to reproduce:** `valid.cjs` (empty submit on 12 forms) and `srv.cjs` / `af.cjs` (server-side failures) at 390×844:
  1. Join with code `ZZZZZZZZ` on `/onboarding` (no-household user).
  2. Add friend `nobody-here@hammer.local`, then your own email, on `/friends`.
  3. Sign in as alex with a wrong password; sign up with `alex@demo.local`.
  4. On `/profile`, change password with a wrong current password.
- **Expected:** one pattern: a server error that belongs to a field appears under that field as an alert and focus goes to it (or stays on the submit); form-level errors appear in one place above the submit; wording in the app's voice.
- **Actual:**
  - **What works:** an empty submit on login, sign-up, onboarding, household expense, personal expense, item, group and household-settings forms shows field errors and moves focus to the first invalid field (`INPUT#email`, `#name`, `#amount`…). Wording is short and consistent ("Enter an amount", "Pick an item", "Give it a name", "Name your household").
  - **Server errors, four presentations:** inline alert under the form (join: "No household has that invite code"; login; sign-up; change password), inline text that is not an alert and not tied to the input (add friend: "Nobody is using WePaid with that email yet", "That is your own email"), a toast (household settings save, account name, settle-up, group save, expense sheet delete), or nothing (U20-1 offline).
  - **Focus after a server error is `<body>` on every form tested** (join, add friend ×2, login, sign-up, change password): the submit is disabled while pending, loses focus, and nothing restores it. U12-5 reported this for sign-in only.
  - **Raw library text:** a wrong current password shows "**Invalid password**" under *Current password* (Better Auth's message), and a failed name change would toast whatever `error.message` says; the rest of the app writes its own messages ("That is your own email").
  - Two forms avoid errors altogether by disabling their submit when empty (`/friends/new`, `/profile` name): no message says why (U07-3, BU2-5).
- **Evidence:** script output in this section's steps (`join bad code {"focus":"BODY#","errs":["No household has that invite code"]}`, `nobody-here@hammer.local {"card":"Add a friend | Add | | Nobody is using WePaid with that email yet …","focus":"BODY#"}`, `change pw wrong current {"focus":"BODY#","errs":["Invalid password"]}`).
- **Why it matters:** screen-reader and keyboard users lose their place after every failed submit; sighted users have to learn where each form puts its errors (a toast at the top of a phone covers the header for 4 s, U10-4).
- **Suggested fix:** a shared `useServerError(form)` helper: map `fieldErrors` from `ApiError` onto `form.setError` with `shouldFocus: true`, render form-level errors in one `FieldError` above the actions, and refocus the submit when the request fails; map Better Auth codes (`INVALID_PASSWORD` → "That's not your current password") instead of showing `error.message`; reserve toasts for success and undo.
- **Prior research:** U12-5 (sign-in focus), U08-5 (no `aria-invalid`), U08-12 (add-friend errors not announced), BU3-9 (stale server error). The cross-form inventory, the focus loss on the other five forms and the raw library text are new.

## Checked, no new finding
- **Dark-mode flash:** next-themes' inline script is the first element in `<body>` and sets `class="dark"` and `color-scheme` before any content parses; `/`, `/login`, `/home`, `/onboarding` and the 404 load straight into the stored theme with the OS in the opposite scheme (`flash.cjs`). Native date inputs follow (`color-scheme: dark`). The offline page follows only the OS (U02-1).
- **Text spacing (WCAG 1.4.12)** at 390 and 320 on 23 routes: no text clipped by `overflow:hidden` or fixed heights (`ts.cjs`); only the 3–5px page overflow at 320 noted in BU4-5.
- **Reflow at 640px (200% of 1280)** and all eight widths: no page overflow with demo data.
- **Touch targets:** the sub-44px list matches U07-4/U09-7/U20-6; the only sub-24px target without 24px spacing is "+ Purchase price, date and notes" (208×20, `/items/new`), already in U07-4.
- **On-screen keyboard (390×450):** fields hidden behind the bottom bar/sticky row on `/settings` (currency), `/profile` (confirm password), friend settle-up date and item edit purchase date are all the missing `scroll-padding` of U06-15/U11-4.
- **Time zones:** UTC, Los Angeles and Kiritimati households show the right "Today/Yesterday" and month for their own zone; KWD (3-decimal currency) is not a supported currency, so it could not be tested.
- **Lucide icons:** all stroke 2 (bar "+" 2.5), sizes 12/14/16/20/24 by role; no mismatched icon families.
