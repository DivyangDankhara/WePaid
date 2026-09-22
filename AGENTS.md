<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Sharehold conventions

- Money is integer minor units (`amountMinor`, paise). Parse with `toMinor`, print with `formatMoney` (`src/lib/money.ts`). Never floats.
- Dates are `YYYY-MM-DD` strings; helpers in `src/lib/dates.ts`. Month grouping must stay timezone-proof.
- Every server action and `(app)` page starts with `requireMember()` (`src/lib/session.ts`) and scopes queries by `householdId`. That is the whole authorization model — keep it.
- Personal (per-user) data lives in `personal_*` tables keyed by `userId`, never by membership; pages/actions go through `requirePersonal()` in `src/lib/personal-queries.ts`. Budget maths is in `src/lib/budget.ts`.
- Aggregations are pure functions in `src/lib/stats.ts` with tests; pages compose them over `getExpenseRows()`. Add logic there, not in components.
- Zod schemas in `src/lib/validation.ts` are shared by forms and actions; empty strings are normalised to `null` in the action layer.
- UI is shadcn (Base UI primitives, not Radix): use the `render` prop instead of `asChild`. Charts follow the dataviz rules (single hue, ≤24px bars, table fallback).
- Schema changes: edit `src/db/schema.ts`, run `npm run db:generate`, commit the SQL in `drizzle/`. Migrations apply on boot via `src/instrumentation.ts`.
- `npm run check` (lint + types + unit tests) must pass; `npx playwright test` needs a seeded DB and the system Edge.
