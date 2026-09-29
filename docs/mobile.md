# The mobile app (Expo)

Where things stand before the first line of the Expo app, and how it plugs into this repo. The app will live in `apps/mobile`.

## Ready on the backend

- **API `v1` is frozen** ([api.md → Versioning](api.md#versioning)): additive changes only; anything breaking goes to `/api/v2`.
- **A typed client** in `@wepaid/core/api/client`, one method per endpoint. It runs in React Native as is: no `URL`/`URLSearchParams`, Node or DOM-only APIs. Errors come back as `ApiClientError` with `isUnauthenticated`, `needsHousehold` and `isNetworkError`.
- **A contract test**, `src/integration/mobile-client.test.ts`, drives that client against the real route handlers through the first-release flow below. Requests go out the way React Native sends them (no `Origin`). If the server drifts from what the app expects, `npm run check` fails.
- **Shared rules and formatting**: money (`formatMoney`, lakh grouping), dates, time zones and the zod form schemas come from `@wepaid/core`, so the phone shows the web's numbers to the paisa. What the app may import is listed in [packages/core/README.md](../packages/core/README.md#what-each-consumer-may-import).
- **Every household has a time zone** that decides its "today". Send the phone's zone when creating a household.

## First release

Deliberately small: the petrol-pump case.

1. Sign up, sign in, sign out.
2. Onboarding: create a household or join one with a code (pasted codes with spaces or dashes are fine).
3. Home: this month's total, compared with last month, who paid and the top items (`api.summaries.dashboard()`).
4. Add an expense: amount, item, who paid, date, label (suggestions from `api.expenses.labels()`).
5. The expense list with edit and delete (`api.expenses.list()`, paged with `hasMore`).

Items, people, personal spending, friends and settings stay on the web for now. The web app is installable on a phone meanwhile.

## Stack

Checked on 2026-09-29. Let `npx expo install` pick the exact patch versions.

| Need | Choice | Notes |
|---|---|---|
| Framework | Expo SDK 57 | React Native 0.86, **React 19.2.3** (pinned by the SDK) |
| Navigation | `expo-router` | file-based, like the web app's routes |
| Server data | `@tanstack/react-query` 5 | wraps `api.*`; caching, retries, pull-to-refresh |
| Token storage | `expo-secure-store` | Keychain / Keystore, as the client's `TokenStore` |
| Forms | `react-hook-form` 7 + `@hookform/resolvers` 5 | with the zod schemas from `@wepaid/core/application/validation` |
| Validation | `zod` 4 | same major as `packages/core` |
| Styling | decide at setup | NativeWind if it supports SDK 57 by then, otherwise `StyleSheet` |

## How it sits in the repo

**`apps/mobile` is its own Expo project, not an npm workspace.** It has its own `package.json`, lockfile and `node_modules`, and it uses `packages/core` as source code. The reasons:

- **React versions stay independent.** Expo pins React to the SDK's version (19.2.3), while the web app runs 19.3. In one shared install, npm would hoist React Native next to the web's React, and React Native refuses to run on a different React. The alternative, pinning the web to Expo's React, would tie every web upgrade to Expo's release schedule.
- **Web builds stay lean.** Vercel and Docker keep installing only the web app, with no React Native or Expo.
- **Expo's tools work better alone.** `npx expo install`, `expo-doctor` and EAS work best with a project that owns its own dependencies.

The root is already set up for this. `tsconfig.json`, ESLint and Tailwind ignore `apps/`, and `.dockerignore` and `.vercelignore` leave it out.

### Setting it up

This recipe hasn't been tried yet. Check each step when the app is created.

```bash
npx create-expo-app@latest apps/mobile          # SDK 57 template, TypeScript
cd apps/mobile
npm install ../../packages/core                  # → "@wepaid/core": "file:../../packages/core" (a symlink)
npx expo install expo-secure-store @tanstack/react-query react-hook-form @hookform/resolvers zod
```

`metro.config.js`: let Metro see `packages/core`, and resolve core's own imports (like `zod`) from the app's `node_modules`, so there is exactly one copy of each:

```js
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const coreRoot = path.resolve(projectRoot, "../../packages/core");
const config = getDefaultConfig(projectRoot);

config.watchFolders = [coreRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, "node_modules")];
// A bare import inside packages/core resolves as if the app had written it.
config.resolver.resolveRequest = (context, moduleName, platform) =>
  context.originModulePath.startsWith(coreRoot) && !moduleName.startsWith(".")
    ? context.resolveRequest({ ...context, originModulePath: path.join(projectRoot, "package.json") }, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);

module.exports = config;
```

`tsconfig.json`: the same idea for type-checking, so core's `zod` types come from the app:

```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": { "strict": true, "paths": { "zod": ["./node_modules/zod"] } }
}
```

Keep `zod` on the same major version as `packages/core`. When core gains a dependency, add it to the app too.

Lint: give the app a `no-restricted-imports` rule allowing only `@wepaid/core/domain/*`, `application/{dto,validation}` and `api/client`, never use cases or ports.

## Signing in and the token

```ts
import * as SecureStore from "expo-secure-store";
import { createApi, type TokenStore } from "@wepaid/core/api/client";

const KEY = "wepaid.session";
const tokens: TokenStore = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (t) => (t ? SecureStore.setItemAsync(KEY, t) : SecureStore.deleteItemAsync(KEY)),
};

export const api = createApi({ baseUrl: process.env.EXPO_PUBLIC_API_URL!, tokens });
```

On launch: if a token is stored, call `api.me()`.

- `isUnauthenticated`: go to sign-in.
- `membership === null`: go to onboarding.
- Anything else: Home.
- `isNetworkError`: show "offline, retry", **not** sign-in.

The client stores the token from sign-in or sign-up by itself; `api.auth.signOut()` clears it. A session lasts 90 days and each use extends it, so someone who opens the app every few weeks never has to sign in again.

Creating a household: `timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone`.
New expense date: `todayISO()` from `@wepaid/core/domain/dates` (the phone's own calendar).
Amounts: send what the person typed as `amount` (e.g. `"1,500.50"`). The server parses it strictly; run `expenseInput` from the shared schemas first for instant field errors.

## A server to talk to

- **Easiest:** the deployed Vercel URL ([deploy.md](deploy.md)). `EXPO_PUBLIC_API_URL=https://…` works on any phone, any network.
- **Your own PC:** run `npm run dev -- -H 0.0.0.0` and set `EXPO_PUBLIC_API_URL=http://<PC's LAN IP>:3000`, with the phone on the same Wi-Fi. Development builds allow plain HTTP; release builds need HTTPS.
- **No CORS or `TRUSTED_ORIGINS` needed:** a native app sends no `Origin`. Only Expo *web* would need its origin listed.

## Check on the first real device

Hermes, React Native's JavaScript engine, gets `Intl` from the phone's OS. These all work in Node, but confirm them once on an Android phone and an iPhone:

- [ ] `formatMoney(15000000, "INR")` shows `₹1,50,000` (lakh grouping), and the compact form (`notation: "compact"`) looks right.
- [ ] `currencySymbol("INR")` gives `₹` (uses `formatToParts`).
- [ ] `todayISO(new Date(), "Asia/Kolkata")` gives the right day just after midnight IST (uses `Intl.DateTimeFormat` with `timeZone`).
- [ ] Joining with a code pasted as `gb3r–uy6y` (en dash) works (the schema's `\p{Pd}` regex).
- [ ] Airplane mode gives `isNetworkError`, not a crash or the sign-in screen.

## Before a store release (decide later)

- Expo account (EAS Build, EAS Update).
- Google Play developer account (one-off $25).
- Apple Developer Program ($99 a year) for iOS. EAS builds without a Mac.
- App name, bundle id (e.g. `app.wepaid`) and icon; the WePaid mark exists as an SVG.
