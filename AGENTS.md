<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Sharehold conventions

- **Clean Architecture, enforced by ESLint** (`eslint.config.mjs`): `src/domain` → `src/application` → `src/infrastructure` → `src/interface` → `src/ui/{web,mobile}`; `src/app` is Next.js routing only (one-line re-exports from `@/ui/web/screens/*` and `@/interface/http/controllers/*`). Never import outward; `npm run lint` fails if you do. Full map in docs/architecture.md.
- Money is integer minor units (`amountMinor`, paise). Parse with `toMinor`, print with `formatMoney` (`src/domain/money.ts`). Never floats.
- Dates are `YYYY-MM-DD` strings; helpers in `src/domain/dates.ts`. Month grouping must stay timezone-proof.
- **All domain logic and authorization lives in `src/application/use-cases/*`** — factories over the `Repositories` port (`createXUseCases(repos)`), functions take a `MemberContext`/`UserContext`/`PersonalContext` + raw input and throw `ApiError`. Transports (`src/interface/web/actions/*`, `src/interface/http/controllers/*`) are 3-line wrappers — never put logic in either. Read-models for dashboards live in `use-cases/summaries.ts` and feed both screens and the API. Update docs/api.md when endpoints change.
- Everything above `application` gets the use cases through the facade `import { app } from "@/interface/app"` (`app.expenses.create(ctx, input)` …). Concrete implementations are wired once in `src/infrastructure/container.ts`; nothing else imports `@/infrastructure/repositories/*` or `@/infrastructure/db/*`.
- Persistence goes through the ports in `src/application/ports/repositories.ts`, implemented by `src/infrastructure/repositories/drizzle-*.ts`. Add a query to the port first, then the Drizzle implementation.
- Screens and actions resolve the caller with `requireMember()` / `requireUser()` / `requirePersonal()` (`src/interface/web/session.ts`, redirecting); controllers use `withMember` / `withUser` / `withPersonalCtx` (`src/interface/http/handlers.ts`, 401/403). Both sit on `src/interface/context.ts` → `SessionGateway`, which accepts a session cookie or a bearer token.
- Personal (per-user) data lives in `personal_*` tables keyed by `userId`, never by membership. Budget maths is in `src/domain/budget.ts`.
- Aggregations are pure functions in `src/domain/stats.ts` with tests. Add logic there, not in components.
- Zod schemas in `src/application/validation.ts` are shared by forms, actions and controllers; UI code imports types from `@/application/dto`, never from `@/application/use-cases/*`.
- `src/ui/mobile` may import only `@/domain/*` and `@/application/{dto,validation}` — it is a pure client of `/api/v1` (`src/ui/mobile/api/client.ts`).
- UI is shadcn (Base UI primitives, not Radix): use the `render` prop instead of `asChild`. Components live in `src/ui/web/components`, `cn` in `src/ui/web/lib/utils`. Charts follow the dataviz rules (single hue, ≤24px bars, table fallback).
- Schema changes: edit `src/infrastructure/db/schema.ts`, run `npm run db:generate`, commit the SQL in `drizzle/`. Migrations apply on boot via `src/instrumentation.ts`.
- `npm run check` (lint + types + unit tests) must pass; `npx playwright test` needs a seeded DB and the system Edge.
