# BU3: landing, auth, onboarding, loading/empty/error states, PWA, motion (web, light + dark, 360/390/1280)

Own users: bu3-1@hammer.local (owner of "BU3 House"), bu3-2@hammer.local (joined it with a messy invite code), bu3-3@hammer.local (no household; now bu3-1's friend).
Scripts: /tmp/claude-0/s/578837205815/scratchpad/bu3/*.cjs. Screenshots: /tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU3/.

Already filed elsewhere and confirmed again here, not re-filed: BC3-15 (unknown friend/group/shared-expense id shows "Something went wrong"), U12-3/U05-6 (no h1/main on auth and 404), U12-16 (compare table not keyboard-scrollable), U08-13 (invite code field stays 16px), U18-5 (Home invite card shares a bare code), U03-13 (green "On track" on the landing), U10-9 (sheets/dialogs ignore reduced motion), U02-1 (theme-color follows the OS, not the in-app theme; the offline page does the same), U08-6/U20-1 (offline submits give no feedback).

### BU3-1: "Try again" on the error page never re-fetches, so it can't recover from anything that went wrong on the server
- **Severity:** medium
- **Category:** state
- **Where:** src/ui/web/screens/app/error.tsx:8-20 (`reset` is passed to the button), every (app) route
- **Steps to reproduce:**
  1. Sign in as bu3-1 and open `/friends/<id of bu3-3>` before they are friends. You get "Something went wrong · Reference 1962968596 · Try again" (that this is an error and not a 404 is BC3-15).
  2. Fix the cause on the server: bu3-1 sends a friend request with `POST /api/v1/friends`, and bu3-3 accepts it with `POST /api/v1/friends/requests/:id`.
  3. Tap **Try again**.
  4. Reload the page.
- **Expected:** Try again fetches the page again and shows the friend's page.
- **Actual:** after step 3 the page still says "Something went wrong | Reference 1962968596 | Try again". After step 4 the page shows "BU3 Three · You and BU3 Three are all settled". `reset()` only re-renders the boundary's children on the client using the server payload that already failed. The Next 16 docs (`node_modules/next/dist/docs/app/api-reference/file-conventions/error.md`, lines 117-157) say: "In most cases, you should use `retry()` instead". `retry()` re-fetches and became stable in v16.3; this app runs 16.5.1.
- **Evidence:** `node /tmp/claude-0/s/578837205815/scratchpad/bu3/retry.cjs` → `after Try again: Something went wrong | Reference 1962968596 | Try again` / `after reload: BT | BU3 Three | … all settled`. Screenshot: shots/BU3/error-try-again-after-fix.png
- **Why it matters:** the error page's only button does nothing after a database blip, a deploy restart or a timeout. The installed app (display: standalone) has no browser reload button, and iOS standalone has no pull-to-refresh, so the only way out is to switch tabs or kill the app.
- **Suggested fix:** `export default function AppError({ error, retry })` and `onClick={() => retry()}`. Also add a `global-error.tsx`: today there is no error boundary at all outside `(app)`, so landing, /login, /signup and /onboarding fall back to Next's unbranded error page.
- **Prior research:** new

### BU3-2: An invite link opened by someone who is already signed in loses the code: they land on "Create a household" with an empty Join field
- **Severity:** medium
- **Category:** nav
- **Where:** src/ui/web/screens/auth/signup.tsx:19-22 (`if (await getMembership()) redirect(next ?? "/home")`) → /home → `requireMember()` → `/onboarding` with no `join`/`code`
- **Steps to reproduce:**
  1. Sign up as a new user (bu3-1) and don't create or join a household. This is the state onboarding itself invites: "Not now? These work without a household: Your own money · Friends". It is also the state of everyone who has left a household.
  2. Open the invite link a housemate sent: `/signup?code=ABCD2345`.
- **Expected:** you go to `/onboarding?join=1&code=ABCD2345`, on the Join tab with the code filled in. A member of another household should at least be told the link is for joining another household.
- **Actual:** `307 /home` → client redirect → `/onboarding`. The selected tab is "Create a household", the code field doesn't exist (`[role=tab][aria-selected=true]` = "Create a household", `#invite-code` absent), and the household-name field has autofocus. The code is gone; the person has to go back to the chat and copy it by hand. A signed-in member is silently sent to their own /home.
- **Evidence:** `curl -b <bu3-1 cookie> /signup?code=ABCD2345` → `307 http://localhost:3000/home`. In the browser the chain is `/home → /home → /onboarding → /onboarding` (firstrun.cjs). Screenshot: shots/BU3/invite-link-signedin-t150.png
- **Why it matters:** the invite link is the documented join path (docs/reviews/07-ux-flows.md §1 asked for `/signup?code=` and `/join/{code}`). Anyone who signed up before being invited, or who has an account on that phone, hits this.
- **Suggested fix:** in SignupPage (and LoginPage), when signed in and `code`/`join` is present, redirect to `/onboarding?join=1&code=…` instead of `next ?? "/home"`. For a current member, show "You're already in <household>. Leave it to join another." A `/join/[code]` route that does this branching would also give a shorter link.
- **Prior research:** docs/reviews/07-ux-flows.md §1 (invite deep link); stress-test F-F5 ("the 'I have an invite code' link goes somewhere useful", claimed fixed). The signed-out path works; the signed-in path is new.

### BU3-3: On phones the landing page's comparison table shows the competitor column and pushes the WePaid column off-screen
- **Severity:** medium
- **Category:** layout
- **Where:** `/` #compare, 360 and 390, both themes. src/ui/web/components/landing/landing.tsx:363-388 (`overflow-x-auto` around `min-w-[40rem]`)
- **Steps to reproduce:** at 390x844 open `/#compare`.
- **Expected:** the column that sells the product (WePaid) is readable on a phone, which is where most visitors arrive from a shared link.
- **Actual:** the table is 640px wide inside a 350px (390) or 320px (360) scroller. Its columns start at x=20 (row label), x=178 ("Splitting apps") and x=325 (WePaid). The scroller ends at x=370 (390) or x=340 (360), so only 45px or 15px of the WePaid column shows: the logo tile and the first letter of each cell ("A sh", "Wha", "— N"). There is no fade, shadow or "scroll →" cue, and every row's WePaid text is cut mid-word. The whole page has no other horizontal scroller, so nobody expects one here.
- **Evidence:** shots/BU3/landing-390-dark-part-04.png (lower half). cmp.cjs: `390 {"wrapW":350,"tableW":640,"thLeft":[20,178,325]}`, `360 {"wrapW":320,…}`
- **Why it matters:** the section's whole point ("Why not just split?") is lost on phones; what you can read is the Splitwise column.
- **Suggested fix:** below `sm`, render each row as a stacked card ("Settling up at home — Splitting apps: Required, every time · WePaid: Never"), or drop the "Splitting apps" column and show it as a muted second line. At minimum put WePaid in the second column and add an edge fade. (U12-16 covers the keyboard/axe side of the same scroller.)
- **Prior research:** U12-16 (a11y only); the visual cut-off is new

### BU3-4: The landing page says "Free and open source" but the repository has no licence
- **Severity:** low
- **Category:** copy
- **Where:** `/` hero checklist (landing.tsx:146, "Free and open source"), DETAILS "Your data, one file … Open source." (landing.tsx:67)
- **Steps to reproduce:** `ls LICENSE*` in the repo root; `grep -i licen README.md package.json docs/*.md`.
- **Expected:** an "open source" claim is backed by a licence file (and a link from the page to the source).
- **Actual:** no LICENSE/COPYING file, no `license` field in package.json (which is `"private": true`), and no mention of a licence in README or docs. The page doesn't link to the source either.
- **Evidence:** both commands return nothing.
- **Why it matters:** without a licence the code is all-rights-reserved, so the claim is false. Self-hosters, the audience the "one file you control" pitch targets, check exactly this.
- **Suggested fix:** add a LICENSE (and `"license"` in package.json) and link "open source" to the repository, or remove the claim from both places.
- **Prior research:** new

### BU3-5: The landing page's friends preview contradicts both the app and its own numbers ("you owe −₹350", Kabir's balance, "4 friends")
- **Severity:** low
- **Category:** copy
- **Where:** `/` #friends, all widths/themes. src/ui/web/components/landing/preview.tsx:313-353 (`FriendsPreview`)
- **Steps to reproduce:** open `/#friends`.
- **Expected:** per the file's own header ("built from the app's own components so the landing page never drifts from the product"), it looks and adds up like a real group page.
- **Actual:**
  - "you owe **−₹350**": a double negative, rendered with `signed tone`. The real app (src/ui/web/components/friends/balance.tsx:38-39) always shows `Math.abs` with the words "owes you"/"you owe", never a signed amount, and Bina's "owes you +₹1,200" carries the same redundant sign.
  - The arithmetic is wrong. You paid the ₹4,800 dinner, so Kabir owes you ₹1,200; Kabir paid the ₹1,400 cab, so you owe him ₹350. The net is "Kabir owes you ₹850", not "you owe ₹350". The code comment claims "Consistent numbers".
  - "4 friends · split equally", but the group is you plus three friends (₹4,800 ÷ 4 = ₹1,200 each counts you).
  - Dev's badge "Paid you back · settled" is wording the app doesn't use; it says "all settled".
- **Evidence:** shots/BU3/landing-390-dark-part-03.png
- **Why it matters:** this is the only explanation visitors get of the ledger that does split money. A wrong balance and a "−" after "you owe" make the feature look unreliable.
- **Suggested fix:** render `Balance` from src/ui/web/components/friends/balance.tsx. Make Kabir "owes you ₹850" (or add a settlement line that explains −₹350). Say "You + 3 friends".
- **Prior research:** stress-test F-F6 (landing copy matches the product, claimed fixed); this drift is new

### BU3-6: Comparison table promises "Paid vs share, per thing", the fair-share comparison the web UI deliberately doesn't show
- **Severity:** low
- **Category:** copy
- **Where:** `/` #compare, row "Per-person totals" (landing.tsx:78)
- **Steps to reproduce:** read the row, then open /people and the Home "Who paid" card as alex.
- **Expected:** consistent with AGENTS.md ("Household spending is not split … never fair share, ahead/behind or a delta"); the People page shows what each person paid and their % of the spend.
- **Actual:** "Paid vs share, per thing" reads as paid against each person's fair share, which is exactly what was removed. The same table also says "Settling up at home: — Never — nobody owes anybody" (a minus icon followed by two em dashes).
- **Evidence:** shots/BU3/landing-1280-light-part-02.png (table)
- **Why it matters:** it sets up an expectation (who's ahead or behind) that the product decision rules out, and it contradicts the hero copy three sections earlier ("Nothing is split").
- **Suggested fix:** "What each person paid, and their % of the spend, per thing". Drop the minus icon before "Never".
- **Prior research:** product decision Oct 2026 in AGENTS.md; new

### BU3-7: Creating an account drops `?next=`: a signed-out visitor sent to a friend link ends on onboarding, not the page
- **Severity:** low
- **Category:** nav
- **Where:** src/ui/web/components/auth/auth-forms.tsx:94-114 (SignupForm always `router.push(onboarding)`; `next` is used only for the "Sign in" link)
- **Steps to reproduce:**
  1. Signed out, open `/friends` (or a `/friends/<id>` link someone sent) → `/login?next=%2Ffriends`.
  2. Tap "Create an account" → `/signup?next=%2Ffriends`.
  3. Sign up (bu3-1).
- **Expected:** you land on `/friends`. Friends and personal pages work without a household (AGENTS.md), and the login card itself says "Sign in to pick up where you left off".
- **Actual:** you land on `http://localhost:3000/onboarding`; `next` is discarded.
- **Evidence:** signup.cjs output `redirected to …/login?next=%2Ffriends` … `after signup landed http://localhost:3000/onboarding`
- **Why it matters:** someone invited to split a dinner ("add me as a friend") has to find Friends again from the onboarding footer.
- **Suggested fix:** after sign-up push `next` when it is a non-household path (friends, /me, /account), otherwise onboarding; or pass `next` through onboarding's "Not now" links.
- **Prior research:** stress-test F-F5 ("sign-in returns you to the page you opened", claimed fixed for sign-in only); the sign-up leg is new

### BU3-8: No "show password" toggle anywhere on the web (sign in, sign up, change password), though the mobile app has one
- **Severity:** low
- **Category:** control
- **Where:** /login, /signup, /profile → change password. src/ui/web/components/auth/auth-forms.tsx:55,144; src/ui/web/components/profile/account-forms.tsx:89-100
- **Steps to reproduce:** open /login at 390; list the buttons in the card.
- **Expected:** a visibility toggle on password fields, as apps/mobile/src/components/password-toggle.tsx provides on the native sign-in and sign-up screens.
- **Actual:** the only button is "Sign in"; every password field is a bare `type="password"`. A sign-up typo in the single (unconfirmed) new-password field can't be seen, and with no email reset (no mail server) a mistyped password means a locked-out account.
- **Evidence:** auth.cjs: `pw toggle? [ 'Sign in' ]`; `grep -rn 'type="password"\|Eye' src/ui/web` finds only the five inputs.
- **Why it matters:** sign-up happens on phones with autocorrect keyboards; there is no "forgot password" flow to recover from a typo.
- **Suggested fix:** port the mobile `PasswordToggle` to a web `PasswordInput` (an eye button with `aria-pressed` and label "Show password", `touch:min-h-11`) and use it in all five places.
- **Prior research:** new (web/mobile parity gap)

### BU3-9: A server error stays on screen next to the new client-side error after you change the input
- **Severity:** low
- **Category:** state
- **Where:** /login, /signup, /onboarding (Join). auth-forms.tsx and onboarding-forms.tsx: `setServerError(null)` runs only inside `handleSubmit`'s success path, so a client validation failure keeps the old message
- **Steps to reproduce:**
  1. /login: alex@demo.local + wrong password → "Invalid email or password".
  2. Fix the password, mistype the email as `alex@demo`, press Enter.
  3. Similarly, on /signup try alex@demo.local (taken), then change the email to `new@`. On Join, try `ZZZZ2222`, then `ABCD!234`.
- **Expected:** only the current problem is shown.
- **Actual:** `[ 'Enter a valid email', 'Invalid email or password' ]` (step 2); signup `[ 'Enter a valid email', 'An account with this email already exists. Sign in instead' ]`; join `[ 'Codes use only letters and numbers', 'No household has that invite code' ]`. The stale message refers to input that is no longer there.
- **Evidence:** stale.cjs and join.cjs output; shots/BU3/login-stale-error-390.png, shots/BU3/join-error-360.png
- **Why it matters:** two contradictory errors; "already exists" next to a different email is plain wrong.
- **Suggested fix:** clear `serverError`/`emailTaken` in an `onChange`/`watch` subscription, or call `setServerError(null)` before `handleSubmit` runs validation.
- **Prior research:** new

### BU3-10: The service worker shows the offline page only for network failures; a 5xx or a proxy's 502 is shown raw in the installed app
- **Severity:** low
- **Category:** state
- **Where:** public/sw.js:31-38 (`return (await event.preloadResponse) ?? (await fetch(event.request))`; only a thrown fetch falls back)
- **Steps to reproduce:**
  1. As alex, load /home so the SW controls the page.
  2. Navigate to any page that answers 5xx, e.g. `/items/%E0%A4` (C44-8), or restart the Docker container behind a reverse proxy.
- **Expected:** the branded "can't reach WePaid" page with its auto-retry (offline.html polls /api/health every 5 s).
- **Actual:** `status 500 fromSW true body: Internal Server Error`: a bare text page with no way back in a standalone window. A proxy's 502/503 during a restart or a Vercel deploy would look the same.
- **Evidence:** `node /tmp/claude-0/s/578837205815/scratchpad/bu3/sw5xx.cjs`; shots/BU3/sw-5xx-passthrough.png
- **Why it matters:** self-hosted at home (the pitch) means restarts and updates; the installed app then shows a dead end instead of the friendly retrying screen that already exists.
- **Suggested fix:** in the navigate handler, `if (res.status >= 502 && res.status <= 504) return offline page` (or a variant saying "WePaid is restarting"), keeping 500/404 from the app itself. The rest of the offline behaviour checks out (see the end of this file).
- **Prior research:** new

### BU3-11: Social preview image points at `http://localhost:3000` because no `metadataBase` is set
- **Severity:** low
- **Category:** ops
- **Where:** src/ui/web/screens/root-layout.tsx:11-17 (no `metadataBase`); every page's `og:image`/`twitter:image`
- **Steps to reproduce:** `curl -s http://localhost:3000/ | grep og:image`
- **Expected:** an absolute URL on the public host (BETTER_AUTH_URL is already the "address people open").
- **Actual:** `<meta property="og:image" content="http://localhost:3000/opengraph-image?16dca38e871a3da9"/>`. Next's docs (generate-metadata.md:434) say that without `metadataBase` "social images use a fallback origin". Outside Vercel that origin is localhost, so a link to a Docker/LAN/Tailscale install shared on WhatsApp shows no preview image. Confidence: partial. Here the server runs on localhost, so the value can't distinguish a correct base from the fallback, but no code sets one.
- **Evidence:** curl output above; `grep -rn metadataBase src` → nothing.
- **Why it matters:** the "send the invite code" CTA lives in chats; the OG card (shots/BU3/og.png, otherwise good) never shows on self-hosted installs.
- **Suggested fix:** `metadataBase: new URL(process.env.BETTER_AUTH_URL ?? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)` with a localhost fallback.
- **Prior research:** new

### BU3-12: Every route still loads behind the same dashboard-shaped skeleton (stat tiles on Friends, Expenses, forms)
- **Severity:** low
- **Category:** state
- **Where:** src/app/(app)/loading.tsx → src/ui/web/screens/app/loading.tsx; it is the only `loading.tsx`
- **Steps to reproduce:** as alex at 390, delay RSC requests by 2 s (softnav.cjs), then tap Expenses, Friends or People.
- **Expected:** a skeleton shaped like the page you are going to (a list for Expenses and Friends, cards for People), as promised in the review.
- **Actual:** every route shows the title + 2+1 stat tiles + two 256px panels. Friends has no stat tiles; Expenses is a list. When the content arrives the whole layout swaps. CLS stays 0 because nothing above moves, but it reads as "Home is loading". All 8 blocks pulse (`animate-pulse`) even with `prefers-reduced-motion: reduce` (see BU3-13).
- **Evidence:** shots/BU3/softnav-390_friends-pending.png, shots/BU3/softnav-390_expenses-pending.png
- **Why it matters:** on slow mobile data, which is the target user, every tab change flashes the wrong page shape.
- **Suggested fix:** add `loading.tsx` for /expenses, /me/expenses, /friends, /people and /items/[id] with list/card skeletons; keep the dashboard one for /home and /me only.
- **Prior research:** docs/product-review.md "Feedback: one dashboard-shaped skeleton for every route" and docs/reviews/08-visual-a11y.md Top 10 #9 (per-route loading.tsx). Still open.

### BU3-13: There is still no global reduced-motion rule: the skeleton pulse, the landing's blinking caret and the hero tilt run with `reduce`
- **Severity:** low
- **Category:** motion
- **Where:** src/ui/web/styles/globals.css (no `prefers-reduced-motion` anywhere); src/ui/web/components/ui/skeleton.tsx (`animate-pulse`); landing preview.tsx:253 (caret `animate-pulse`, infinite); landing.tsx:157 (`lg:transition-transform lg:hover:rotate-0`); nav.tsx FAB/"+" transform transitions
- **Steps to reproduce:** Playwright context with `reducedMotion:'reduce'`. Open `/` and list `document.getAnimations()` and transitions; then do a slow soft navigation in the app.
- **Expected:** non-essential motion stops (the roadmap's "global reduced-motion rule").
- **Actual:** landing: `document.getAnimations() → ['pulse']` (a 2 s infinite caret blink) plus a transform transition on the tilted hero card. In-app during loading: `pulse ×8`. Transform transitions on the desktop "Add" FAB and the phone "+" button. Only two places opt out: the landing ledger's `motion-safe:` entry animation and nav.tsx's scroll-to-top.
- **Evidence:** motion.cjs / motion2.cjs output
- **Why it matters:** an endless blinking element on the first screen a vestibular-sensitive visitor sees. WCAG 2.3.3 and 2.2.2 (the blink never stops).
- **Suggested fix:** in globals.css `@media (prefers-reduced-motion: reduce) { *, ::before, ::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; scroll-behavior: auto !important } }`, or `motion-safe:` on the skeleton and caret. Sheets/dialogs are U10-9.
- **Prior research:** docs/reviews/08-visual-a11y.md ("Zero prefers-reduced-motion handling", Top 10 #5); docs/product-review.md roadmap weeks 7-9. Still open apart from two spots.

### BU3-14: The 404 page speaks only to household members: "anywhere in this household", "Back home" goes to sign-in for visitors, and the tab says "WePaid"
- **Severity:** polish
- **Category:** copy
- **Where:** src/ui/web/screens/not-found.tsx; `/anything` (404) and `/items/<unknown>` (rendered in the shell but HTTP **200**, title "WePaid")
- **Steps to reproduce:** signed out, open `/nonexistent` and tap "Back home". Signed in, open `/items/nope`.
- **Expected:** neutral copy ("That page doesn't exist"), a button that suits the visitor (Landing or Home), and a `<title>` of "Page not found · WePaid".
- **Actual:** "That link does not go anywhere in this household." is shown to anonymous visitors and to people with no household. "Back home" → `/home` → `/login`. The tab title is "WePaid" on every 404, so history and the tab switcher can't tell it apart. `/items/nope` streams the not-found UI with status 200 (because of the (app) `loading.tsx`).
- **Evidence:** nf.cjs: `anon Back home -> http://localhost:3000/login`; `alex /items/nope 200 … title= WePaid`. Screenshot: shots/BU3/nf-anon_nonexistent.png
- **Why it matters:** minor, but it is the page every stale or deleted link ends on.
- **Suggested fix:** `export const metadata = { title: "Page not found" }`; copy "That page doesn't exist or was deleted"; link to `/` when signed out.
- **Prior research:** U12-3 covers the missing `<main>`; the rest is new

### BU3-15: The landing page ignores the left/right safe-area insets in landscape (`viewport-fit=cover`), so the logo and headline sit under the notch
- **Severity:** polish
- **Category:** layout
- **Where:** `/` at 844x390 landscape (iPhone-like), src/ui/web/components/landing/landing.tsx (sections use `px-5 sm:px-8`; only the header honours `--safe-top`)
- **Steps to reproduce:** Playwright with CDP `Emulation.setSafeAreaInsetsOverride {left:47,right:47}`, then open `/`.
- **Expected:** content starts at least 47px in, as the app shell does (`pl-[max(1rem,var(--safe-left))]`).
- **Actual:** `env(safe-area-inset-left)=47px`, but the logo and h1 start at x=32. The right side's "Get started" also ends inside the right inset.
- **Evidence:** safe.cjs output `/ {"insetLeft":"47px","logoX":32}`; shots/BU3/landscape-safe_.png
- **Why it matters:** the first letters of the headline are under the notch on landscape iPhones.
- **Suggested fix:** use the app shell's gutter on the landing container: `pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))]` (sm: 2rem).
- **Prior research:** new

### BU3-16: The landing page is rendered on every request with `no-store`, so it can never be cached
- **Severity:** polish
- **Category:** performance
- **Where:** src/ui/web/screens/landing.tsx:21-26 (`await getMembership()` reads the session cookie to redirect members)
- **Steps to reproduce:** `curl -sD - -o /dev/null http://localhost:3000/`
- **Expected:** the marketing page is static/CDN-cacheable; signed-in visitors are redirected by the proxy (which already handles auth redirects) or on the client.
- **Actual:** `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`. Every anonymous visit runs a server render plus a session lookup (on Vercel a function invocation and a Turso round trip, which includes cold starts). Measured locally on simulated slow 4G with 4x CPU it is still fine (LCP 1.03 s, 162 KB JS, 25 KB HTML), so this is cost and cold-start risk, not a visible problem today.
- **Evidence:** perf.cjs `/ load 1719 {"lcp":1028,…} bytes(KB) {Document:25, Script:162, Font:69}`
- **Suggested fix:** move the "member → /home" redirect into src/proxy.ts (cookie presence) and make `/` static.
- **Prior research:** new

### BU3-17: The invite-link sign-up says "Next you'll enter the invite code you were sent" when the code is already in the link and gets filled in
- **Severity:** polish
- **Category:** copy
- **Where:** `/signup?code=…`, auth-forms.tsx:117-121; the onboarding Join card then says "Ask whoever set it up for the 8-character invite code" above the prefilled code
- **Steps to reproduce:** open `/signup?code=frt5-vy6g`, sign up.
- **Expected:** "Then you'll join with the code from your invite (FRT5-VY6G)."; the Join card says "Check the code and tap Join".
- **Actual:** both screens ask the person to find and enter a code they already have. The join itself works: an en dash, spaces and lowercase are normalised, the Join tab opens with the code focused, and "frt5–vy6g" joined BU3 House.
- **Evidence:** join.cjs output; shots/BU3/join-prefilled-360.png
- **Suggested fix:** branch the copy on `code`.
- **Prior research:** new

## Checked and found sound (no finding)
- **Offline / service worker:** SW registers and controls the page, caches only `/offline.html` (`wepaid-offline-v3`). A soft navigation while offline and a hard reload both show the branded offline page (correct in dark). Back online, it reloads itself to the same URL in ~150 ms (`/api/health` poll). Navigating to /login offline shows it too. `sw.js` and `offline.html` are served `max-age=0`, so updates are picked up.
- **CLS:** 0 on a hard load of 16 routes at 390 and 1280 (alex), and 0 during throttled soft navigations; landing 0 (1280: 0.000004).
- **Load:** landing LCP 1.0 s, /login 0.97 s on simulated slow 4G + 4x CPU; fonts via next/font (no swap shift).
- **Auth:** Enter submits both forms (button outside the form via `form=`). Trailing-space and upper-case emails sign in. A duplicate email (any case) gets "already exists · Sign in instead". The password rules are enforced with clear text ("At least 8 characters, not counting spaces"). `autocomplete` is email/current-password/new-password/name.
- **Join codes:** spaces, hyphen, en dash, lowercase all normalised; wrong length → "Codes are 8 characters"; unknown → "No household has that invite code".
- **First run:** a new owner's Home shows a welcome, the invite code with Copy (bare code: U18-5) and "Add your first item". Every empty screen (/expenses, /items, /people, /me, /me/expenses, /friends, /expenses/new with no items) has an explanatory empty state with an action.
- **Manifest/icons:** 192/512/maskable PNGs and the SVG exist and load; the maskable glyph is inside the safe zone; the OG image renders well (shots/BU3/og.png).
