# The mobile app (Expo)

> **Status: paused (October 2026).** On phones the household uses the web app (https://we-paid.vercel.app), installed to the home screen: iPhone → Safari → Share → *Add to Home Screen*; Android → Chrome → menu → *Install app*. The Expo app below works and stays in the repo; pick it up from here when a native-only feature is wanted (notifications, Face ID, offline).

The WePaid app for Android and iOS lives in `apps/mobile`. It is an Expo SDK 57 project that talks to the same `/api/v1` as everything else and shares the money, date and validation code with the web through `@wepaid/core`.

## Run it

```bash
npm run dev                       # repo root: the web app and API on port 3000
cd apps/mobile && npm install
npx expo start                    # scan the QR code with Expo Go on your phone
```

**Which server the app talks to.** In development there is nothing to set: the app uses port 3000 on the computer running Metro. That is `localhost` in the browser; on a phone it is the computer's Wi-Fi address, which Expo passes along (`src/lib/api.ts` → `serverUrl()`).
- Keep the phone on the same Wi-Fi.
- Allow Node through the Windows firewall when it asks.
- If the phone can't connect, the "Can't reach WePaid" screen shows the address it tried.

To use another server, such as the deployed one ([deploy.md](deploy.md)), copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_URL=https://…`. Release builds need it, over HTTPS.

**iPhone + Expo Go:** a physical iPhone opens a project only when Expo CLI and Expo Go are signed in to the same (free) Expo account:
1. Sign up at expo.dev/signup.
2. Run `npx expo login` in `apps/mobile` (`npx expo whoami` checks it).
3. In Expo Go, tap the account icon at the top right and sign in to the same account.
4. Tap **Try again**.

Android needs no account for this.

A native app sends no `Origin`, so it needs no CORS or `TRUSTED_ORIGINS` entry.

**Web preview:** `npx expo start --web` runs the app in a browser, handy for quick checks. It is a browser on another origin, so start the server with `TRUSTED_ORIGINS=http://localhost:8081`. The token lives in `localStorage` there, not the Keychain, and some native pieces fall back: a plain date field, JS tabs at the bottom.

Checks before committing, from `apps/mobile`:

```bash
npm run check                                            # expo lint + tsc (the app and the core code it uses)
npx expo export --platform android --platform ios        # production bundles, compiled to Hermes bytecode
```

`npm run check` at the repo root covers the server side, including the contract test below.

## What it does (first release)

Deliberately small: the petrol-pump case.

| Screen | File | Server |
|---|---|---|
| Welcome: three swipeable slides on the orange hero (what WePaid is for), "Get started" / "I already have an account" | `src/app/welcome.tsx`, `src/components/onboarding/illustrations.tsx` | none |
| Sign in / create account, with show/hide password | `src/app/sign-in.tsx`, `sign-up.tsx` | `/api/auth/*` |
| Household setup: choose join or start; 8-box invite code (pasting works); name + currency (the phone's time zone); a celebration that shows the new code to share before Home | `src/app/onboarding.tsx`, `src/components/onboarding/*` | `POST /household/join`, `POST /household` |
| Home: the month's total vs last month, who paid and their part of the spend, where it went, recent | `src/app/(tabs)/index.tsx` | `GET /summary`, `GET /expenses?limit=5` |
| Expenses, grouped by day, 50 per page as you scroll | `src/app/(tabs)/expenses.tsx` | `GET /expenses` (`X-Has-More`) |
| Add / edit / delete an expense | `src/app/expense/new.tsx`, `expense/[id].tsx` | `POST`, `GET`, `PATCH`, `DELETE /expenses` |
| Add an item (so a new household is never stuck) | `src/app/item/new.tsx` | `POST /items` |
| Account: invite code with the share sheet, sign out. Home shows the same invite card while you are the only member. | `src/app/(tabs)/account.tsx` | `GET /household/members` |
| "Can't reach WePaid", with retry | `src/app/offline.tsx` | `GET /me` |

People, item details, personal spending, friends and settings stay on the web for now.

**Launch.** `src/lib/session.tsx` reads the stored token and calls `GET /me`:
- no token, or a 401: sign-in;
- `membership === null`: onboarding;
- otherwise: Home;
- no answer at all: the offline screen, **not** sign-in.

The root layout guards each group with `Stack.Protected`, so the router follows the session by itself. Any request that comes back 401 later signs the app out (`src/lib/query-client.ts`).

## How it's built

| Need | Choice |
|---|---|
| Framework | Expo SDK 57: React Native 0.86, **React 19.2.3** (pinned by the SDK), Hermes, React Compiler |
| Navigation | `expo-router`: native tabs on the phone (`(tabs)/_layout.tsx`), JS tabs in the web preview (`_layout.web.tsx`) |
| Server data | `@tanstack/react-query` 5: one hook per read in `src/lib/queries.ts`; saving an expense refreshes the lists, the totals and the label suggestions |
| API | `createApi()` from `@wepaid/core/api/client` (`src/lib/api.ts`) |
| Token | `expo-secure-store` (Keychain / Keystore) as the client's `TokenStore` |
| Forms | plain state + the shared zod schemas (`src/lib/validate.ts`): the same messages as the server, shown under each field before sending |
| Dates | `@react-native-community/datetimepicker`: Today and Yesterday one tap away, any other day in the phone's picker |
| Styling | `StyleSheet` with the web's colour tokens converted to hex (`src/constants/theme.ts`), light and dark. NativeWind was left out: its stable release is still on Tailwind 3, and v5 was only a release candidate |
| Polish | `react-native-svg` (the WePaid mark, `src/components/logo.tsx`), `expo-linear-gradient` (the orange hero), `react-native-reanimated` (entrances, floating tiles, page dots; off when the phone asks for reduced motion), `expo-haptics` (a buzz on join, create, save; `src/lib/haptics.ts`) |

Rules the code keeps:
- Amounts are sent as typed (`"1,500.50"`) and parsed by the server. They are always shown with `formatMoney`.
- A new expense's date is the phone's `todayISO()`; "Today" and "Yesterday" in the list follow the household's time zone.
- Touch targets are at least 48 pt, and every control has a screen-reader label and role.
- Accessibility props are the cross-platform ones (`role`, `aria-label`, `aria-checked`, `aria-disabled`, `aria-busy`, `aria-hidden`, `aria-live`), which React Native and react-native-web both understand; the legacy `accessibilityState`/`importantForAccessibility` props are dropped by the web preview. iOS has no live regions, so form problems are also announced (`src/lib/announce.ts`), and a failed submit moves focus to the first invalid field.
- The web preview is not a screen-reader test: check VoiceOver and TalkBack on a device before a release.

## How it sits in the repo

**`apps/mobile` is its own Expo project, not an npm workspace.** It has its own `package.json`, lockfile and `node_modules`, and it uses `packages/core` as source code through `"@wepaid/core": "file:../../packages/core"` (a symlink). The reasons:

- **React versions stay independent.** Expo pins React (19.2.3); the web runs 19.3. In one shared install, npm would put React Native next to the web's React, and React Native refuses to run on a different version.
- **Web builds stay lean.** Vercel and Docker install only the web app.
- **Expo's tools work better alone.** `npx expo install`, `expo-doctor` and EAS work best on a project that owns its dependencies.

The root `tsconfig.json`, ESLint and Tailwind ignore `apps/`, and `.dockerignore` and `.vercelignore` leave it out.

The wiring, verified with a production bundle's source map (one `zod`, one `react`, core compiled from `packages/core`, nothing from the web's `node_modules`):

- **`metro.config.js`**
  - Metro watches `packages/core` and resolves packages only from the app's `node_modules`.
  - Bare imports inside core (`zod`, `@wepaid/core/...`) resolve as if the app had written them.
  - A package that would come from the web app's `node_modules` at the repo root fails with an "install it here" error, so the web's React can never sneak in.
- **`tsconfig.json`:** core is type-checked as part of the app, and `paths` points `zod` at the app's copy.
- **`eslint.config.js`:** the app may import only `@wepaid/core` `domain/*`, `application/{dto,validation}` and `api/client`, never use cases or ports. The server enforces every rule.

**Keep `zod` on the same major version as `packages/core`.** When core gains a dependency, add it to the app with `npx expo install`.

## What has been checked

- **Server contract:** `src/integration/mobile-client.test.ts` drives `createApi()` against the real route handlers through the flow above, requests shaped like React Native's.
  - It caught a real bug: the client's types for single expenses didn't match the server (fixed in core).
- **Native bundles:** `npx expo export` for Android and iOS compiles to Hermes bytecode, so everything the app imports from core is Hermes-compatible JavaScript. That includes the invite code's Unicode regex.
- **The whole flow in a browser:** the web preview, against a local server, in a phone-sized Edge window:
  - sign-in, including a wrong password;
  - Home; add, list, edit, delete;
  - the invite code and sign-out;
  - signing up and joining with a pasted code (lowercase, en dash);
  - a brand-new household adding its first item and expense.

**Not yet checked on a real phone.** Hermes gets `Intl` from the phone's OS, so confirm these once on an Android phone and an iPhone:

- [ ] Amounts show lakh grouping: `₹1,50,000`.
- [ ] The currency symbol in the amount field is `₹` (uses `formatToParts`).
- [ ] Just after midnight IST, a new expense defaults to the new day and the list says "Today".
- [ ] Airplane mode shows "Can't reach WePaid", not a crash or the sign-in screen.
- [ ] The date picker, the share sheet and the native tab bar look right in light and dark mode.

## Before a store release (decide later)

- Expo account (EAS Build, EAS Update): `npx eas-cli@latest build`.
- Google Play developer account (one-off $25).
- Apple Developer Program ($99 a year) for iOS. EAS builds without a Mac.
- Bundle id (e.g. `app.wepaid`) in `app.json`.
- Icon and splash are done: `assets/images` holds the WePaid mark, rendered from the web's `src/app/icon.svg`:
  - `icon.png`: 1024 px, no transparency, as iOS requires;
  - Android adaptive foreground, background and monochrome layers;
  - `splash-icon.png`: the white mark on orange.
