# `@wepaid/core`

WePaid's business logic as one workspace package, shared by the web app (repo root) and the mobile app (`apps/mobile`, to come; it consumes this folder as source, see [docs/mobile.md](../../docs/mobile.md)). It's pure TypeScript whose only dependency is `zod`: no database, no Next.js, no React. Consumers compile it from source; there is no build step.

```
packages/core/src/
  domain/        entities and pure rules: money, dates, stats, budget, split, balances
  application/   use cases, ports, validation (zod), errors, dto (read-model types)
  api/           typed client for /api/v1: bearer tokens, plain fetch (see docs/api.md)
```

## What each consumer may import

| Consumer | May import | Why |
|---|---|---|
| **Mobile app** | `@wepaid/core/domain/*` | Money formatting (`formatMoney`, lakh grouping), date helpers, split and balance maths, so the phone shows exactly the web's numbers. |
| | `@wepaid/core/application/validation` | The zod schemas, so forms apply the server's rules on-device. |
| | `@wepaid/core/application/dto` | Types for what the API returns (type-only). |
| | `@wepaid/core/api/client` | `createApi({ baseUrl, tokens })`, one typed method per endpoint. |
| **Web app** | all of it | The use cases run on the server via `src/infrastructure/container.ts`. |

The mobile app must **never** import use cases or ports. The server enforces every rule; the phone is a client of `/api/v1`. When the Expo app exists, give it the same allowlist in its lint config. Inside this package, the ESLint layer rules in the root `eslint.config.mjs` keep `domain` pure and the API client free of everything but its allowlist.

## Using the API client

1. Call `createApi({ baseUrl, tokens })` once at startup. Back `tokens` with `expo-secure-store` or the Keychain; `memoryTokenStore()` is only for tests.
2. `api.auth.signIn(...)` stores the bearer token. Then call `api.me()`: `membership === null` means onboarding (create or join a household). The personal ledger works without a household.
3. Native and script clients send no `Origin` header and need no CORS setup.

## Scripts

```bash
npm test -w @wepaid/core        # the package's own tests (no database)
npm run typecheck -w @wepaid/core
```

The root `npm run check` also runs these tests, plus the web app's integration tests in `src/integration/`.
