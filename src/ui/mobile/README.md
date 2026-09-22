# `src/ui/mobile` — the native app's home

This folder is reserved for the Android/iOS client (React Native / Expo, or a
Capacitor shell). It is **a pure client of the HTTP API** — nothing in here may
touch the database, Better Auth, Next.js, or `src/interface`. The ESLint layer
rules (`eslint.config.mjs`) enforce that.

What mobile *may* import from the rest of the repo:

| Import | Why it is safe |
|---|---|
| `@/domain/*` | Pure TypeScript: money formatting, date helpers, stats, budget pacing, constants. No I/O. |
| `@/application/validation` | The zod schemas — validate forms on-device with the exact rules the server applies. |
| `@/application/dto` | Type-only barrel of the read models the API returns (summaries, contexts, inputs). |

Everything else (`@/interface`, `@/infrastructure`, `@/ui/web`, `next/*`) is off-limits.

## What's here today

```
src/ui/mobile/
  README.md          this file
  api/http.ts        transport: base URL, bearer-token store, JSON + error mapping
  api/client.ts      typed wrappers for every /api/v1 endpoint (see docs/api.md)
  api/types.ts       wire-shaped types (Dates become ISO strings over JSON)
```

`api/` is deliberately framework-free — plain `fetch` — so it drops into Expo,
React Native, or a Capacitor web view unchanged. Token persistence is injected
(`TokenStore`) so the app can back it with `expo-secure-store` / Keychain.

## Bootstrapping the app (when you start it)

1. Create the app *inside this folder* (e.g. `npx create-expo-app@latest app`),
   or point an existing Expo project's `tsconfig` `paths` at this repo's `@/*`.
2. Configure `createApi({ baseUrl, tokens })` once at startup.
3. Sign in with `api.auth.signIn` → the token is stored → call `api.me()`.
   `membership === null` ⇒ show onboarding (create / join household). The
   personal ledger (`api.personal.*`) works without a household.
4. Reuse `@/domain/money` (`formatMoney`) and `@/domain/dates` for display so
   numbers match the web app to the paisa.

## Backend requirements

- Native HTTP clients need no CORS. A browser-based shell (Expo web, Capacitor)
  must add its origin to `TRUSTED_ORIGINS` on the server.
- The server is the single source of truth for authorization: every endpoint
  scopes by the caller's household, so the client never sends a household id.
