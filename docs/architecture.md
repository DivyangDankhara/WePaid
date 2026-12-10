# Architecture: Clean Architecture, one backend, many clients

> **Workspace layout.** The repo is an npm workspace. The web app lives at the root. `packages/core` (`@wepaid/core`) holds `domain`, `application` and the typed API client (`api`): pure TypeScript shared with the mobile app. Paths below that mention `domain` or `application` refer to `packages/core/src/…`.

WePaid follows Clean Architecture. Dependencies point **inward only**: the
domain knows nothing about the database or the web, the application layer
knows nothing about Next.js, and the UI reaches the backend through a single
facade. The web app is just one client of that backend; a native mobile app
talks to the same use cases over `/api/v1` with a bearer token.

```
packages/core/src/           @wepaid/core, shared by web and mobile (pure TypeScript, zod only)
  domain/                    ← entities + pure business rules (no I/O, no framework)
  application/               ← use cases, ports (interfaces), validation, errors
  api/                       ← typed /api/v1 client (bearer tokens, plain fetch)
src/                         the web app and the API server (Next.js)
  infrastructure/            ← Drizzle repositories, Better Auth, DB client, container
  interface/                 ← adapters: HTTP controllers, web server actions/session
  ui/web/                    ← Next.js screens + components (server & client)
  integration/               ← use cases against the real database and migrations
  app/                       ← Next.js file-system routing: one-line re-exports only
apps/mobile/                 the Expo app: a pure client of /api/v1 (not an npm workspace)
```

```
            ┌────────────────────────── ui ───────────────────────────┐
            │  ui/web  (screens, components)     core/api (mobile client)│
            └───────────┬───────────────────────────────┬─────────────┘
                        │ in-process                    │ HTTPS + Bearer
                        ▼                               ▼
            ┌──────────────────────── interface ──────────────────────┐
            │  interface/web/*      server actions, session (cookies)  │
            │  interface/http/*     REST controllers (cookie | bearer) │
            │  interface/app.ts     the facade: `app.<usecases>.<fn>`  │
            └───────────────────────────┬─────────────────────────────┘
                                        ▼
            ┌─────────────────────── application ─────────────────────┐
            │  use-cases/*   expenses, items, household, personal,     │
            │                friends, accounts, summaries — ALL logic  │
            │                + authorization                           │
            │  ports/*       Repositories, SessionGateway (interfaces) │
            │  validation.ts zod schemas · errors.ts ApiError · dto.ts │
            └───────────────────────────┬─────────────────────────────┘
                                        ▼
            ┌───────────────────────── domain ────────────────────────┐
            │  entities · money · dates · stats · budget · constants   │
            └─────────────────────────────────────────────────────────┘
                                        ▲ implements ports
            ┌─────────────────────── infrastructure ──────────────────┐
            │  repositories/drizzle-*  db/{schema,client,migrate}      │
            │  auth/better-auth        auth/session-gateway            │
            │  container.ts            ← the composition root          │
            └─────────────────────────────────────────────────────────┘
```

## Layer by layer

### `packages/core/src/domain` — pure
Plain TypeScript types (`entities.ts`) and pure functions: money (integer minor
units, `toMinor`/`formatMoney`), dates (`YYYY-MM-DD`, month ranges), `stats.ts`
(item/member totals; the per-expense fair share is computed for the frozen API only, the web shows who paid), `budget.ts` (pacing),
`split.ts` (dividing an amount so the parts always sum to the total) and
`balances.ts` (netting who-owes-whom into one figure per person and currency). Fully
unit-tested. Imports nothing from other layers or from Node/Next. Safe to bundle
into a mobile app.

### `packages/core/src/application` — use cases and ports
- `ports/repositories.ts` declares what the use cases need from persistence
  (`HouseholdRepository`, `MemberRepository`, `ItemRepository`,
  `ExpenseRepository`, `PersonalRepository`, `FriendRepository`). `ports/session-gateway.ts`
  declares how a caller is identified from request headers.
- `use-cases/*.ts` are factories — `createExpenseUseCases(repos)` etc. —
  bundled by `createUseCases(repos)`. Every function takes an explicit context
  (`UserContext`, `MemberContext`, `PersonalContext`) plus raw input, validates
  with the zod schemas in `validation.ts`, enforces household/user scoping, and
  returns plain data or throws `ApiError(status, code, message, fieldErrors)`.
  This is the *entire* authorization model; transports add nothing.
- `use-cases/summaries.ts` builds the read models (dashboard, item, people,
  personal). Web pages render them; the API returns them verbatim — there is no
  second aggregation path.
- `use-cases/friends.ts` owns the third ledger: friendships, groups, shared
  expenses and settlements. Two invariants live here — **consent** (you may only
  name an accepted friend or a household member on an expense) and
  **containment** (a shared expense is visible only to its participants and never
  reaches household totals, even when everyone on it lives in the same house).
- `dto.ts` is a type-only barrel of those read models and input types so UI
  code (web or mobile) can import shapes without importing use-case modules.

### `src/infrastructure` — adapters that implement the ports
`repositories/drizzle-*.ts` implement each repository with Drizzle over
libSQL/SQLite. `auth/better-auth.ts` configures Better Auth (email/password,
`bearer()` for native clients, `nextCookies()` for the web); `auth/session-gateway.ts`
adapts it to `SessionGateway`. `db/` holds the schema, client, migrations and a
health probe. **`container.ts` is the composition root** — the only place that
wires concrete implementations to use cases:

```ts
export const repositories = drizzleRepositories;
export const sessionGateway = betterAuthSessionGateway;
export const useCases = createUseCases(repositories);
export const health = { database: checkDatabase };
```

Swapping the database means writing another `repositories/` implementation and
changing one line here.

### `src/interface` — transports
- `app.ts` re-exports the container as `app` (use cases), `sessionGateway`,
  `health`. Everything above this layer imports **only** `@/interface/app`.
- `context.ts` resolves `UserContext` / `MemberContext` / `PersonalContext` from
  headers (cookie *or* bearer).
- `http/handlers.ts` (`withUser`, `withMember`, `withPersonalCtx`, `json`,
  `errorResponse`, CORS) and `http/controllers/*` — the REST controllers, one
  exported function per endpoint, each ~3 lines: resolve context → call use case
  → JSON.
- `web/session.ts` (`requireMember`, `requireUser`, `requirePersonal`, which
  `redirect()` when unauthenticated), `web/actions/*` (server actions: resolve
  context → call use case → `revalidatePath`/`redirect`), `web/action-result.ts`
  (`ApiError` → `{ ok: false, error, fieldErrors }`).

### `src/ui/web` — the Next.js front end
`screens/**` are the page/layout components (server components that call
`app.*` directly for reads, client components that call server actions for
writes). `components/**` (shadcn + app components), `lib/` (`auth-client`,
`utils`), `styles/globals.css`. Web UI may import `@/interface/*`,
`@wepaid/core/application/{dto,validation}`, and `@wepaid/core/domain/*` — never infrastructure.

Accessibility and ergonomics are handled in `globals.css` and the primitives,
so individual screens don't need to repeat them:

- **Tokens with checked contrast.** `--positive`/`--negative` money is ≥ 4.5:1
  in both themes, `--input` borders are ≥ 3:1, and `--brand-foreground` is the
  ink for anything on the brand colour. Use them rather than hard-coded
  colours.
- **One focus ring.** A global `:focus-visible` ring (2px, offset). Don't add
  `outline-none` or a private ring.
- **The `touch:` variant.** It applies on phones (< 640px) and coarse-pointer
  devices. Primitives use it to reach 44px targets and 16px form text (which
  stops iOS zooming on focus). Use `touch:min-h-11` on a hand-made control,
  and keep desktop density with plain classes.
- **12px minimum** for text, badges included.

### `packages/core/src/api` — the mobile app's client
Contains a framework-free typed client for `/api/v1` (`api/client.ts`,
`api/http.ts`, `api/types.ts`); `packages/core/README.md` describes how to bootstrap an app with it.
It may import only `@wepaid/core/domain/*` and `@wepaid/core/application/{dto,validation}`, and must stay runnable in React Native.

### `src/app` — routing only
Next.js needs files at fixed paths, so every `page.tsx`, `layout.tsx` and
`route.ts` is a one-line re-export:

```ts
// src/app/(app)/expenses/page.tsx
export { default, metadata } from "@/ui/web/screens/app/expenses";
// src/app/api/v1/expenses/route.ts
export { listExpenses as GET, createExpense as POST } from "@/interface/http/controllers/expenses";
export { preflight as OPTIONS } from "@/interface/http/handlers";
```

Metadata files that Next requires physically in `app/` (`icon.svg`,
`apple-icon.tsx`, `opengraph-image.tsx`, `manifest.ts`) stay there.

## The dependency rule is enforced

`eslint.config.mjs` applies `no-restricted-imports` per layer, so `npm run lint`
fails if, for example, a use case imports Drizzle, a screen imports a
repository, or a controller bypasses the container. Test files are exempt.

| layer | may import |
|---|---|
| `domain` | nothing outside `domain` |
| `application` | `domain` |
| `infrastructure` | `application`, `domain` |
| `interface` | `application`, `domain`, and from `infrastructure` only the composition root (`@/infrastructure/container`); `repositories`, `db` and `auth` are denied by name |
| `ui/web` | `interface`, `application` (dto/validation), `domain`, `ui/web` — an allowlist |
| `core/api` | `domain`, `application` (dto/validation), its own files — an allowlist; no npm packages |
| `app` | `ui/web/screens`, `interface/http` — an allowlist; only `app/api/auth/**` may import `infrastructure/auth/better-auth` |
| `proxy.ts` | `next/server` and `interface/web/request-path` only: it runs before routing and must not load the app, the database or auth |

In every layer, a `..` anywhere in an import path and file-system paths (`src/…`, `/…`) are refused, so an import can't slip past these rules by path; `import()` is refused too, except the web UI lazily loading its own modules by a literal `@/ui/web/` path. The API client may not use browser globals (`URL`, `window`, `localStorage`…). `src/lint/layer-rules.test.ts` checks the rules themselves.

## Tests that guard the seams

- `packages/core/src/**/*.test.ts` — pure rules and use-case logic, no database (`npm test -w @wepaid/core`).
- `src/integration/*.test.ts` — use cases against the real repositories and migrations.
- `src/interface/web/actions/actions.test.ts` — the web transport over an
  in-memory DB (authorization, edge cases).
- `src/interface/http/api.test.ts` — the HTTP transport: real Better Auth
  sign-in, bearer token, route handlers invoked as plain functions.
- `src/integration/mobile-client.test.ts` — the contract the mobile app relies
  on: `@wepaid/core`'s own client driving the real handlers.
- `e2e/*` — the web UI in a real browser (Playwright, desktop + phone).

## Where to add things

| I want to… | Touch |
|---|---|
| Add a field to expenses | `infrastructure/db/schema.ts` (+ `npm run db:generate`), `domain/entities.ts`, `application/validation.ts`, `application/use-cases/expenses.ts`, the Drizzle repo if the query changes; both transports pick it up |
| Add a new endpoint | use case (logic) → `interface/http/controllers/*` (3 lines) → `src/app/api/v1/.../route.ts` (re-export) → optionally a server action |
| Add a new dashboard number | `domain/stats.ts` (pure, tested) → `application/use-cases/summaries.ts` → screen + API get it |
| Change who can do what | the use case — never in a screen, action or controller |
| Change how an expense splits | `domain/split.ts` (pure, tested) → `use-cases/friends.ts` |
| Swap SQLite for Postgres | new `infrastructure/repositories/*` implementing the ports, one line in `container.ts` |
| Start the mobile app | `apps/mobile` (Expo) importing `@wepaid/core` — see `packages/core/README.md` |

## Deployment shape for mobile

The backend is the same Next.js process; mobile apps point at its public URL.
Requirements: HTTPS, `BETTER_AUTH_URL` set to that URL, and — only for
*browser-based* shells like Capacitor/Expo-web — their origin added to
`TRUSTED_ORIGINS` for CORS. Pure native HTTP clients send no Origin and need no
CORS entry. The endpoint contract is in `docs/api.md`.
