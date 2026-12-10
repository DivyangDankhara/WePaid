# BU5: Mobile app (Expo, apps/mobile): screens, tokens, brief conformance, web-preview vs native

Scope: every screen in `apps/mobile/src` (welcome, sign-in/up, onboarding join/create/celebrations, Home, Expenses, add/edit/delete expense, new item, Account, offline), the theme tokens, `docs/mobile-design-brief.md` and `docs/mobile.md`, and the Expo log error. Driven with Playwright (Chromium, DPR 1, `isMobile`/`hasTouch`) against the Expo web preview at http://localhost:8081 at 390×844 and 360×780 in light and dark. Each issue is checked against the React Native source to say whether it also happens natively. Scripts are in `/tmp/claude-0/s/578837205815/scratchpad/BU5/`. Screenshots are in `/tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BU5/`. Data changes used my own users `bu5-1@hammer.local` (owner of "BU5 Home"), `bu5-2` (joined it) and `bu5-3`, password `hammer-pass-1`. alex@demo.local was used read-only.

Context: docs/mobile.md says the app is **paused (October 2026)**, so severities assume it may ship again. Not repeated here: U03-12 (white avatar initials), U09-14 (chip radio semantics), BC3-5 (offset paging duplicates).

What holds:
- The tokens match the web's OKLCH values (ΔE2000 ≤ 1.2 for all twelve I converted).
- Dark mode passes AA everywhere I measured.
- Reanimated entrances respect reduced motion (`ReduceMotion.System` is the default in 4.5.1), and the floating tiles check `useReducedMotion`.
- Pasting an invite code with spaces or an en dash works, and so does Backspace.
- The client runs the same zod messages as the web.
- Text is ≥ 12 px everywhere.
- Native touch targets reach 48 pt through `hitSlop`.
- An offline save keeps the form and says "Can't reach WePaid…".
- Delete asks first and names the amount and date.
- Pagination loads pages 2–4 on scroll (`offset=50/100/150`).

---

### BU5-1: In light mode the brand orange carries small text: 13 primary buttons, links, Show/Hide, tab labels and the header back button are 3.07:1
- **Severity:** medium
- **Category:** contrast (native and web preview alike)
- **Where:** `apps/mobile/src/constants/theme.ts:16-18` (`brand #ef6c22`, `brandForeground #ffffff`) used by `components/button.tsx:20` (variant `brand`), `components/password-toggle.tsx:14`, `app/sign-in.tsx:90`, `app/sign-up.tsx:101`, `app/(tabs)/_layout.tsx:8` (`tintColor={theme.brand}`), `_layout.web.tsx:15`, `app/_layout.tsx:41` (`headerTintColor`). The 13 brand buttons: Get started, Sign in, Create account, Join household, Create household, Share the invite, Go to Home, Add expense ×2 (Home and the form's submit), Add, Add the first one, Add an item, Add item.
- **Steps to reproduce:**
  1. Open http://localhost:8081/welcome at 390×844 in light mode.
  2. Read "Get started". Go to Sign in and read "Show" and "Create an account".
  3. Sign in and read the active tab label "Home" and the header back arrow on Add expense.
- **Expected:** WCAG AA (4.5:1 for 14–16 px text) in both modes, as the brief requires ("Contrast of at least WCAG AA in both modes"). The web's own token comment forbids this pairing: "White is 3.1:1 here: fine for the logo mark and large text, not for small text" (`src/ui/web/styles/globals.css:168-169`), and the web's buttons "stay neutral".
- **Actual:**
  - White on `#ef6c22` is **3.07:1** for the 16 px/500 button labels.
  - `#ef6c22` text on white is **3.07:1** for "Show"/"Hide" (14 px/500), "Create an account"/"Sign in" (14 px/600), the active tab label (14 px on the web preview, the system tab font natively) and the iOS "Back" title.
  - Dark mode is fine: `#161616` on `#f98942` is 7.48:1 and brand text on `#0a0a0a` is 8.19:1.
  - Disabled brand buttons (opacity 0.55) drop to 1.85:1 in light. Disabled controls are exempt, but "Join household" sits disabled until 8 characters are typed, so it is the first thing seen.
- **Evidence:** `node /tmp/claude-0/s/578837205815/scratchpad/BU5/contrast.mjs` (all token pairs, both themes); screenshots `welcome-1-390-light.png`, `signin-wrong-light.png`, `home-alex-390-light.png`, `onb-join-empty-360-light.png`.
- **Why it matters:** Every primary call to action in the light theme fails AA, and so do the only cue for the password toggle and the selected tab. Low-vision users in sunlight (the petrol pump case) get the weakest contrast on the most important buttons.
- **Suggested fix:**
  - Follow the web. Use `foreground` text on `brandSoft` for brand-flavoured buttons, or a dark ink on brand (`#0a0a0a` on `#ef6c22` is 6.4:1).
  - Alternatively add a `brandText` token at about `oklch(0.55 0.17 45)` (≥ 4.5:1 on white) for links, Show/Hide, tab and header tint, and keep `#ef6c22` for fills and bars.
- **Prior research:** U03-12 noted the white-on-orange "Add expense" button in passing (3.07:1). The web token comment documents the limit. New as a mobile-wide finding.

### BU5-2: No request timeout: on a stalled network the app sits on the splash screen indefinitely (Android), or until the OS gives up (iOS)
- **Severity:** medium
- **Category:** state / performance (native; reproduced on the web preview)
- **Where:**
  - `packages/core/src/api/http.ts` has no `AbortController`/timeout.
  - `apps/mobile/src/lib/session.tsx:52-64` awaits `api.me()` before leaving `loading`.
  - `app/_layout.tsx:31-33` hides the splash only when `status !== 'loading'`.
  - React Native's Android client sets `connectTimeout(0)`, `readTimeout(0)` and `writeTimeout(0)`, which means no limit (`node_modules/react-native/ReactAndroid/.../OkHttpClientProvider.kt:52-54`). iOS passes `timeoutInterval = 0` from fetch (`Libraries/Network/RCTNetworking.mm:335`).
- **Steps to reproduce:**
  1. Run `node /tmp/claude-0/s/578837205815/scratchpad/BU5/hang.cjs`. It signs alex in and routes `GET /api/v1/me` to a request that never answers, the way a captive portal or a dead cell does.
  2. Wait 25 s.
- **Expected:** After a few seconds (8–10 s) the launch check gives up and shows "Can't reach WePaid" with Try again, as docs/mobile.md promises for "no answer at all". Saves get the same limit.
- **Actual:**
  - After 25 s the web preview still shows the signed-out Welcome slides with "Get started" (`hang-me-25s.png`).
  - Natively the splash screen stays up the whole time, so the app looks frozen. On Android it has no end.
  - The same applies after launch. A stalled save keeps "Add expense" spinning with no way out but closing the sheet, and every query shows an endless spinner.
  - Airplane mode is fine because fetch fails at once. The problem is the half-working network.
- **Evidence:** hang.cjs output `after 25s with /me hanging: http://localhost:8081/ 🚗 | 🍳 … Everything your home shares, in one place`; the OkHttp lines quoted above.
- **Why it matters:** The brief's core scenario is "at the petrol pump … sometimes on a weak signal". That is exactly when the app freezes on its splash screen.
- **Suggested fix:** Give `createApi` a `timeoutMs` option, about 10 s for reads and 15 s for writes, using `AbortController` (available in Hermes and RN). Map the abort to `network_error` so the offline screen and the "Can't reach WePaid" messages fire. Consider hiding the splash after about 3 s with a "Connecting…" state.
- **Prior research:** new. docs/mobile.md lists only "Airplane mode shows Can't reach WePaid" as unchecked.

### BU5-3: The five-second "Add expense" screen hides its Save button below the fold, behind a keypad with no return key
- **Severity:** medium
- **Category:** layout / flow (native and web)
- **Where:** `apps/mobile/src/components/expense-form.tsx:100-176` (one column: Amount, Item, Paid by, Date, Label + 8 suggestions, Note, then the submit button), `app/expense/new.tsx`.
- **Steps to reproduce:**
  1. Sign in as alex (5 items). Tap "Add expense" on Home at 390×844, then at 360×780.
  2. Measure the submit button (`addpos.cjs`).
- **Expected:** Brief: "It must take about five seconds: amount, item, done". Save should be reachable without scrolling, for example in the header (`headerRight`) or as a sticky footer above the keyboard.
- **Actual:**
  - The submit button's top is at **y = 824** (bottom 872) in an 844 px viewport at 390, and in a 780 px viewport at 360. It is off-screen in both before the keyboard even opens.
  - Natively the iOS sheet adds the status bar and sheet inset (about 50 pt more), so the button sits about 870 pt down.
  - Amount autofocuses with `keyboardType="decimal-pad"`, about 290 pt tall on an iPhone 14, which leaves about 550 pt visible. Save is about 320 pt below that.
  - The iOS decimal pad has no return key, so `onSubmitEditing` can't fire and the keyboard can't be dismissed from it. The ScrollView has no `keyboardDismissMode`.
  - The person has to tap empty space and scroll to finish.
- **Evidence:** `add-alex-360.png`, `add-empty-390-light.png`; addpos.cjs output `390 844 save button top 824 bottom 872` / `360 780 save button top 824`.
- **Why it matters:** This is the app's most frequent action, done one-handed at a counter. Each expense costs an extra dismiss-and-scroll, and a person may think the screen has no Save at all.
- **Suggested fix:**
  - Put "Save" in the native header (`headerRight`) of `expense/new` and `expense/[id]`, or in a footer pinned above the keyboard (`KeyboardStickyView`, or `InputAccessoryView` on iOS).
  - Move Label/Note under a "More" disclosure.
  - Set `keyboardDismissMode="interactive"` on the form's ScrollView.
- **Prior research:** new. The brief's `add-expense` artboard asks for a quick screen; docs/reviews/07-ux-flows.md covers the web form only.

### BU5-4: The Add expense and New item modals have no Cancel/Close; the web preview's back link is named "(tabs), back"
- **Severity:** low (iOS behaviour inferred from react-native-screens, not run on a device)
- **Category:** nav / a11y
- **Where:** `apps/mobile/src/app/_layout.tsx:56,58` (`presentation: 'modal', headerShown: true`, no `headerLeft`/`headerRight`). `expense/[id]` sets `headerBackTitle: 'Back'`; the modals set nothing.
- **Steps to reproduce:**
  1. On the web preview, open Add expense and dump the accessibility tree. The header shows `link "(tabs), back"`; New item shows the same.
  2. Natively on iOS, open Add expense.
- **Expected:** A visible "Cancel" (iOS sheets, Apple HIG) and a sensible accessible name.
- **Actual:**
  - Web preview: the back link's name leaks the route group, `(tabs), back`. Expense detail is fine ("Go back").
  - iOS: native-stack presents `modal` screens in their own navigation controller, so there is no back button. The only way out is the swipe-down gesture. VoiceOver users need the escape scrub, and nothing on screen says so.
  - A swipe discards a typed amount without asking.
  - Android shows a back arrow, so it is fine.
- **Evidence:** aria snapshots from `add.cjs`/`exp.cjs` (`- link "(tabs), back"`); `item-new-390-light.png`.
- **Why it matters:** Users on iOS can't see how to leave the screen, and screen-reader users of the preview hear "(tabs)".
- **Suggested fix:** `options={{ presentation: 'modal', headerLeft: () => <HeaderButton title="Cancel" onPress={router.back} /> }}` for both modals. Set `title`/`headerBackTitle` so no route-group name leaks. Consider `gestureEnabled: false` while the form is dirty, or a discard confirmation.
- **Prior research:** new.

### BU5-5: A failed "load more" wipes the whole Expenses list and replaces it with "Couldn't load this"
- **Severity:** medium
- **Category:** state (native and web: `app/(tabs)/expenses.tsx:27`)
- **Where:** `apps/mobile/src/app/(tabs)/expenses.tsx:26-27` (`if (pages.isError) return <ErrorState …/>`), `lib/queries.ts:26-32`.
- **Steps to reproduce:**
  1. Run `partial.cjs`, case 3. It signs alex in and makes `offset=50` fail at the network level.
  2. Open Expenses and scroll to the bottom.
- **Expected:** The 50 loaded rows stay, and a footer says "Couldn't load more · Try again" (TanStack keeps `data` when `fetchNextPage` fails; check `isFetchNextPageError`).
- **Actual:**
  - After the retries the whole list, header and Add button included, is replaced by a centred "Couldn't load this / Can't reach WePaid… / Try again" (`expenses-page2-fail-light.png`).
  - "Try again" calls `refetch()`, which refetches every page, the failing one included. The scroll position is lost.
- **Evidence:** partial.cjs output `PAGE2 FAIL tail: … Couldn't load this | Can't reach WePaid. Check your connection and try again. | Try again`; screenshot above.
- **Why it matters:** On a patchy connection, scrolling back through history throws away what was already on screen.
- **Suggested fix:** Return the ErrorState only when `pages.isError && !pages.data`. Otherwise render the list, and when `pages.isFetchNextPageError` show a footer with a "Try again" that calls `fetchNextPage()`.
- **Prior research:** new.

### BU5-6: Home says "No expenses yet." when the Recent request fails
- **Severity:** low
- **Category:** state / copy (native and web)
- **Where:** `apps/mobile/src/app/(tabs)/index.tsx:145-151` (`recent.data?.length ? … : recent.isPending ? 'Loading…' : 'No expenses yet.'`).
- **Steps to reproduce:** `partial.cjs` case 1: answer `GET /api/v1/expenses?limit=5` with HTTP 500 and open Home as alex.
- **Expected:** "Couldn't load recent expenses · Try again".
- **Actual:** The hero shows ₹17,758 spent this month and "Where it went" lists four items, while Recent says **"No expenses yet."** (`home-recent-fail-light.png`). `recent.isError` is never checked. The Home card also offers no retry of its own; pull-to-refresh refetches it.
- **Evidence:** partial.cjs output `RECENT FAIL: Recent | All | No expenses yet.`.
- **Why it matters:** It contradicts the numbers above it and could make someone think their expenses were lost.
- **Suggested fix:** Branch on `recent.isError` and show a muted line with a small "Try again" (`recent.refetch()`).
- **Prior research:** new.

### BU5-7: An item created from the expense form is not selected on return; saving then fails with "Pick an item"
- **Severity:** low
- **Category:** flow / parity
- **Where:** `apps/mobile/src/components/expense-form.tsx:73,120` (implicit single-item selection; "New item" chip pushes `/item/new`), `app/item/new.tsx:39-43` (`router.back()` with no result).
- **Steps to reproduce:**
  1. As bu5-1 (one item, "Scooter", auto-selected), open Add expense and type 300.
  2. Tap "New item", create "Kitchen BU5" (Space) and tap Add item.
  3. Back on the form, tap Add expense.
- **Expected:** The new item is picked, as on the web ("Straight back here with the new item picked once it is saved", `src/ui/web/screens/app/expense-new.tsx:37`).
- **Actual:** Neither item is selected. Scooter was only selected implicitly while it was the sole item. Submitting shows "Pick an item" (`newitem.cjs` output; `form-after-new-item.png`).
- **Evidence:** `after - radiogroup "Item": radio "Kitchen BU5" … radio "Scooter"` (no `[checked]`); `submit: … New item | Pick an item`.
- **Why it matters:** It adds an extra tap and an error message in the "five-second" flow, right after the user did what was asked.
- **Suggested fix:** Have `useCreateItem` return the item, and pass its id back. For example, `router.back()` plus a `setParams`/shared store, or open item/new with a callback. Then `set('itemId', id)`. Also store the implicit single-item choice in state so it survives a list change.
- **Prior research:** new (web parity).

### BU5-8: "Show password" turns on autocapitalisation and autocorrect for the password
- **Severity:** low
- **Category:** control / security-ish (native)
- **Where:** `apps/mobile/src/app/sign-in.tsx:68-78`, `app/sign-up.tsx:78-89`. The Password `Field` sets `secureTextEntry={!showPassword}` but no `autoCapitalize="none"`, `autoCorrect={false}` or `spellCheck={false}`, so React Native's defaults (`sentences`, on) apply once it is visible.
- **Steps to reproduce:**
  1. On http://localhost:8081/sign-in, type a password and tap "Show".
  2. Inspect the input.
- **Expected:** The password field stays verbatim whether hidden or shown, as the invite-code field already does (`autoCorrect={false}`).
- **Actual:** After "Show" the input is `type=text autocapitalize=sentences autocorrect=on spellcheck=true` (auth.cjs output `pw after show: text,sentences,on,true`). On a phone the keyboard capitalises the first letter ("hunter2" becomes "Hunter2"), may autocorrect it, and the predictive keyboard can learn the password. iOS and Android only switch these off while `secureTextEntry` is true.
- **Evidence:** auth.cjs output above; RN `TextInput` defaults.
- **Why it matters:** People tap Show because typing a password is error-prone, and the toggle makes it more error-prone. "Invalid email or password" follows, with no clue why.
- **Suggested fix:** Add `autoCapitalize="none" autoCorrect={false} spellCheck={false}` to both password fields (and `autoCorrect={false}` to Email).
- **Prior research:** new.

### BU5-9: Errors are not announced on iOS, and focus never moves to the first invalid field
- **Severity:** low
- **Category:** a11y (native iOS; web preview partly)
- **Where:** `components/field.tsx:60-63` and `app/sign-in.tsx:79-83` rely on `accessibilityLiveRegion`, which React Native supports on **Android only**. Nothing in `apps/mobile/src` calls `AccessibilityInfo.announceForAccessibility`, and no submit handler focuses a field. `onboarding.tsx:243-247` (create problem), `expense/[id].tsx:40-44` (delete problem) and `item/new.tsx:69-79` have no live region at all.
- **Steps to reproduce:**
  1. With VoiceOver on, tap "Sign in" with empty fields, then with a wrong password. Or read the code above.
  2. On the web preview, inspect the inputs after an error.
- **Expected:** The error is announced and focus moves to the first invalid field, as the web does with `aria-invalid` and `aria-describedby`.
- **Actual:**
  - iOS: nothing is announced. "Invalid email or password" and "Enter a valid email" appear silently. The field error is only reachable as the field's `accessibilityHint`, which is read after a pause when the field is focused.
  - Web preview: inputs have `aria-invalid=null` and `aria-describedby=null`. The live regions are created together with their text, which screen readers often skip (share.cjs output).
- **Evidence:** share.cjs output `[ 'polite:Enter a valid email', 'polite:Enter your password' ]`, `Email invalid=null describedby=null`.
- **Why it matters:** Blind iPhone users tap Sign in and nothing seems to happen.
- **Suggested fix:** Add a small `announce(msg)` helper: `AccessibilityInfo.announceForAccessibility` on iOS, live region on Android. On a failed submit, `ref.focus()` the first invalid Field and set `accessibilityState={{ invalid: true }}`-style text ("Email, invalid: Enter a valid email").
- **Prior research:** new.

### BU5-10: Empty invite-code boxes are drawn at 1.26:1, so the input's shape is barely visible
- **Severity:** low
- **Category:** contrast (non-text), native and web
- **Where:** `apps/mobile/src/components/onboarding/code-boxes.tsx:34` (empty box border = `theme.border`; typed = `theme.input`).
- **Steps to reproduce:** Open onboarding → "Join your household" at 360×780 in light and dark.
- **Expected:** The input's boundary at ≥ 3:1 (WCAG 1.4.11), like every other `Field`, which uses `input` (3.36:1 light, 3.58:1 dark).
- **Actual:** The eight empty boxes are `#e5e5e5` on white, **1.26:1**, and `#ffffff1a` on `#171717`, also 1.26:1. On the web preview `autoFocus` did not take (`document.activeElement` was null), so no box is highlighted either (`onb-join-empty-360-light.png`). Natively autoFocus should apply, and the brand "current" border then marks one box.
- **Evidence:** contrast.mjs `NON-TEXT border … vs background 1.26`; screenshot above.
- **Why it matters:** It is the only control on the step, and low-vision users see a blank area under the text.
- **Suggested fix:** Use `theme.input` for empty boxes, and keep the 2px brand border for the current one.
- **Prior research:** new.

### BU5-11: The Expo error "`NaN` is an invalid value for the opacity css style property" comes from the Welcome page dots dividing by a zero window width during static rendering
- **Severity:** low (web-preview-only; no native impact)
- **Category:** correctness / ops
- **Where:** `apps/mobile/src/app/welcome.tsx:118-126` (`Dot`: `Math.abs(scrollX.get() / width - index)` → `0/0 = NaN` → `interpolate` → `width: NaN`, `opacity: NaN`), together with `:57` (`pictureScale = (width - 24) / 310`) and `:84` (`style={{ width }}`). `app.json` → `"web": { "output": "static" }`, so Expo pre-renders routes in Node, where `useWindowDimensions()` returns `{ width: 0, height: 0 }`. The `λ` prefix in expo.log marks the server render.
- **Steps to reproduce:**
  1. `curl -s http://localhost:8081/welcome | grep -o 'opacity:NaN\|width:NaNpx\|scale(-0.0774[0-9]*)'`
  2. Open /welcome with JavaScript disabled (`ssr.cjs`).
- **Expected:** The pre-rendered HTML is a sensible first paint.
- **Actual:**
  - The HTML has three dots with `width:NaNpx;opacity:NaN`, three slides with `width:0px`, and the slide picture at `transform:scale(-0.0774)` (mirrored and tiny).
  - Until the bundle hydrates, each slide's title and text wrap one letter per line and all three slides overlap (`welcome-ssr-nojs.png`). The same NaN dots are in the HTML for `/`.
  - React logs one warning for this (it warns once per process), so `width:NaNpx` is hidden behind the opacity message.
  - Natively the window width is never 0, so phones are unaffected. The same pages also log 5× "[Reanimated] Property [transform] may be overwritten by a layout animation" in dev on every platform: `components/onboarding/illustrations.tsx:53-57` and `:89` put `entering` and a `rotate` transform on the same `Animated.View`.
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/hammer/expo.log:15`; `/tmp/claude-0/s/578837205815/scratchpad/BU5/welcome.html`; `welcome-ssr-nojs.png`; welcome.cjs console output.
- **Why it matters:** The first paint of the web preview is garbled, and the log error looks like a real bug and hides other server-render warnings. No user impact on phones.
- **Suggested fix:**
  - Guard the zero size with `const w = width || 390` (or render the pager only when `width > 0`), and compute `distance` as `width ? … : index === 0 ? 0 : 1`.
  - Or set `web.output: "single"` since the web build is only a preview.
  - For the warning, wrap the rotated tile in a plain `View` that holds the rotate, with the `entering` animation on an inner `Animated.View`.
- **Prior research:** new.

### BU5-12: A deep link or reload to any signed-in screen lands on Home; on the web a signed-in user first sees the Welcome slides
- **Severity:** low
- **Category:** nav (cold-start deep links natively; reload on the web preview)
- **Where:** `apps/mobile/src/app/_layout.tsx:43-59`. While `status === 'loading'` only the welcome/sign-in/sign-up guard is true, so expo-router redirects any other URL to the anchor. When `/me` answers it moves to `(tabs)` index and the original URL is gone.
- **Steps to reproduce:** As alex, open `/account`, `/expenses`, `/expense/new` and `/item/new` directly (`deep.cjs`). Then hold `/me` for 1.5 s (`flash.cjs`).
- **Expected:** The app opens the requested screen once the session is known. Signed-in users never see the signed-out welcome.
- **Actual:**
  - All four URLs end on `http://localhost:8081/`.
  - Signed out, `/sign-up` is kept, because that guard is true while loading.
  - With `/me` taking 1.5 s, the web preview shows the Welcome slides with "Get started" from 100 ms to 2,000 ms before Home.
  - Natively the splash screen hides the flash, but a cold-start `wepaid://expense/new` (scheme set in app.json) or any future share link is dropped the same way.
- **Evidence:** deep.cjs output (`/account -> http://localhost:8081/` …); flash.cjs output (`100 ms OTHER:Everything your home shares…`, `2000 ms HOME`).
- **Why it matters:** Links can never take someone to a specific expense or to Add expense, for example a home-screen shortcut for the five-second add.
- **Suggested fix:** While loading, render nothing (or a neutral splash view) instead of putting the guarded routes behind the welcome group. Or remember the initial URL (`Linking.getInitialURL()` / `useURL`) and `router.replace` to it once `ready`.
- **Prior research:** new.

### BU5-13: The web preview drops most accessibility props, so audits of :8081 do not reflect the app (and Share throws)
- **Severity:** low (web-preview-only)
- **Category:** a11y / test-gap
- **Where:**
  - react-native-web 0.21 maps `aria-*` props, not the legacy `accessibilityState`, `accessibilityElementsHidden`, `importantForAccessibility` or `accessibilityHint` that the app uses everywhere: `components/chip.tsx:21-23`, `button.tsx:30`, `onboarding/illustrations.tsx:51,88,115`, `onboarding/code-boxes.tsx:19`, `components/avatar.tsx:9`.
  - `lib/share.ts` calls `Share.share` without a catch.
- **Steps to reproduce:**
  1. `aria.cjs`: open Add expense as alex and list the `[role=radio]` elements.
  2. `a11y-welcome.cjs`: ARIA snapshot of /welcome.
  3. `share.cjs`: tap "Share invite" on Account.
- **Expected:** The preview's accessibility tree matches what TalkBack/VoiceOver get.
- **Actual:**
  - Every radio has `aria-checked=null`, including the pre-selected "You", and no element has `aria-disabled` or `aria-busy`. The disabled "Join household" is exposed as enabled.
  - The "decorative" illustrations are read out (`text: 🚗 🍳 🚿 🏍️ 🫧 🏠 Home`, and the boxed invite letters one by one).
  - Every card title is `heading [level=1]`.
  - The `accessible` + `accessibilityLabel` summaries on Home rows ("You: paid ₹6,261, 35% of the month's spend") don't appear.
  - Share raises an uncaught `pageerror: Share is not supported in this browser` (desktop Chromium has no `navigator.share`).
  - On the web, `hitSlop` is ignored, so chips are 40 px tall and the Show/Hide toggle is 39×34 px. Natively they reach 48/54 pt.
- **Evidence:** aria.cjs output (`You aria-checked=null …`); a11y-welcome.cjs snapshot; share.cjs output.
- **Why it matters:** docs/mobile.md lists "the whole flow in a browser" as the app's main verification. Axe or screen-reader passes on the preview give false failures (and false passes), and the native a11y semantics are untested.
- **Suggested fix:** Move to the cross-platform `role`, `aria-checked`, `aria-disabled`, `aria-busy`, `aria-hidden` and `aria-label` props, which RN 0.86 supports natively too. Catch `Share.share` (fall back to copying the code on the web). Note in docs/mobile.md that native a11y needs a device pass.
- **Prior research:** new.

### BU5-14: Brief conformance gaps: no skeletons, no item share on Home, an ASCII "-19%", and a duplicated offline message
- **Severity:** low
- **Category:** brief conformance / copy (native and web)
- **Where:** `components/states.tsx:10-17`, `app/(tabs)/index.tsx:49-54, 119-140`, `app/offline.tsx:19-22`, `lib/api.ts` / `packages/core/src/api/http.ts:92`.
- **Steps to reproduce:** Compare the screens with docs/mobile-design-brief.md.
- **Expected and actual:**
  - Brief `loading`: "Skeleton for Home and the list". The app shows a centred `ActivityIndicator` for Home, Expenses, expense detail and the form.
  - Brief Home: "Where it went: this month's top items with amount **and share**". The share is only in the row's accessibility label; nothing visible shows it. The web shows "N% · K expenses".
  - Brief: "Negative amounts use a real minus". Home reads **"-19% vs Nov (₹21,961)"** with an ASCII hyphen (`home-alex-390-light.png`). The web has the same string (`src/ui/web/screens/app/home.tsx:108`).
  - Offline: the heading "Can't reach WePaid" is followed by the body "Can't reach WePaid. Check your connection and try again." (`offline-dark.png`). A failed "Try again" changes nothing on screen, so it looks like the tap did nothing (measured 2.3 s, then the same text).
- **Evidence:** screenshots named above; offline.cjs output.
- **Why it matters:** Small, but these are explicit asks in the brief the app was built from.
- **Suggested fix:**
  - Add a `Skeleton` block for Home and the list.
  - Add a `{pct}%` caption to each "Where it went" row.
  - Format the delta as `−19%` (U+2212) in both apps.
  - Drop the repeated sentence from the offline body. After a failed retry show "Still can't reach WePaid · tried at 14:02".
- **Prior research:** new.

### BU5-15: Sign-up's "email taken" is a raw server sentence under the password, not on the Email field with "Sign in instead" as on the web
- **Severity:** low
- **Category:** copy / parity
- **Where:** `apps/mobile/src/app/sign-up.tsx:37-40, 90-94`; web `src/ui/web/components/auth/auth-forms.tsx:100,129-140`.
- **Steps to reproduce:** On /sign-up, enter an existing email (`bu5-1@hammer.local`) with a valid name and password, then tap Create account (`signup.cjs`).
- **Expected:** As on the web, the Email field is marked invalid and says "An account with this email already exists. Sign in instead", with a link.
- **Actual:** "User already exists. Use another email." (better-auth's text) appears below the password hint. Email isn't marked, and there is no way to sign in from there except the footer link (`signup-duplicate-360-light.png`).
- **Evidence:** signup.cjs output `B … At least 8 characters. | User already exists. Use another email. | Create account`.
- **Why it matters:** Returning users who forgot they had an account get a dead end, and the copy doesn't match the web.
- **Suggested fix:** Map `USER_ALREADY_EXISTS*` codes to `errors.email` with the web's sentence and a "Sign in instead" `Link` (`replace` to /sign-in with the email prefilled).
- **Prior research:** new.

### BU5-16: Small layout polish: invite-code boxes stick out of their card, emoji chips are off-centre, page dots are 1.4:1
- **Severity:** polish
- **Category:** layout (native and web)
- **Where:** `components/onboarding/code-boxes.tsx:17` (box size assumes 48 px of margins; inside a `Card` there are 66), `components/chip.tsx:34-37` (empty label still rendered after a 6 px gap), `app/welcome.tsx:123` (inactive dot = brand at 30%).
- **Steps to reproduce:**
  1. Open Account and Home-alone at 360 and 390 (`boxes.cjs`).
  2. Open New item.
  3. Open Welcome.
- **Expected:** The code row stays inside the card's 16 px padding, emoji sit centred in their pills, and the inactive page dots are visible.
- **Actual:**
  - The code row is **306 px in a 294 px column at 360** (27–333 vs text at 33–327) and 338 in 324 at 390. It overhangs the text column by 6–7 px on each side (`account-alex-360-dark.png`, `home-new-360-light.png`).
  - Emoji-only chips are about 5 px left of centre (`item-new-390-light.png`).
  - Inactive dots are 1.39:1 on white and 1.69:1 on black. The width (8 vs 24 px) still shows the current slide.
- **Evidence:** boxes.cjs output; contrast.mjs; screenshots named.
- **Why it matters:** These are visual rough edges on the first screens a new user sees.
- **Suggested fix:** Measure the row's own width with `onLayout` instead of the window. Skip the label `Text` when `label === ''` (and drop the gap). Use `theme.input`, or 50% opacity, for inactive dots.
- **Prior research:** new.

---

Not filed (checked, fine or not verifiable here): theme tokens match the web; dark-mode contrast is all ≥ 5.8:1 for text; font sizes are ≥ 12; native touch targets are ≥ 44 with `hitSlop`; reduced motion is respected; paste/normalise of invite codes works; zod messages match the web; delete confirmation works; offline save keeps the form. Keyboard avoidance on Android under SDK 57's edge-to-edge and Dynamic Type at 200% (code boxes: glyphs 54 px tall in 47 px boxes, simulated) need a device and are left unfiled.
