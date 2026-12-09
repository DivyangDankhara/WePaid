# BC5: platform and code quality (architecture, tests, deploy/ops, CI, dependencies, docs, Next.js, React, seed, maintainability, mobile lib)

Repo at HEAD f25a3ba. Tools were run from a scratchpad copy (`/tmp/claude-0/s/578837205815/scratchpad/bc5/tools`: madge, knip, @vitest/coverage-v8 5.1.2, license-checker); nothing was installed in the repo.
Already filed elsewhere and not repeated here: BC3-2 (`methodNotAllowed` never wired), BC3-9 (placeholder secret), BC3-16 (reported privately), C44-7 (README /profile), C44-8 (headers on Next's own 500s).

### BC5-1: The layer rules can be bypassed with relative paths, `import()`, absolute paths and bare npm packages; the API client's "no `URL`" rule is not enforced at all
- **Severity:** medium
- **Category:** architecture
- **Where:** eslint.config.mjs:39-127 (`layerRules`), packages/core/tsconfig.json:4 (`"lib": ["esnext", "dom"]`)
- **Steps to reproduce:** feed one-line files to ESLint without creating them, e.g.
  `echo 'import { x } from "../application/validation"; export { x };' | npx eslint --stdin --stdin-filename packages/core/src/domain/zz.ts`
- **Expected:** every import that crosses a layer outward fails `npm run lint`, as AGENTS.md promises ("Never import outward; `npm run lint` fails if you do").
- **Actual:** these all lint clean (0 problems):
  | file (layer) | import | why it slips |
  |---|---|---|
  | packages/core/src/domain/zz.ts | `"../application/validation"` | `noParentPaths` is only applied to api, ui/web, app and proxy, not to domain, application, infrastructure or interface |
  | packages/core/src/application/zz.ts | `"../../../../src/infrastructure/db/client"` | same: core application can reach the web app's database |
  | src/infrastructure/zz.ts | `"../interface/app"` | same |
  | src/interface/zz.ts | `"../infrastructure/db/client"` | same (the `@/` form is caught) |
  | src/interface/zz.ts | `await import("@/infrastructure/db/client")` | `no-restricted-imports` does not look at dynamic `import()` |
  | packages/core/src/domain/zz.ts | `import("@wepaid/core/application/validation")` | same |
  | src/ui/web/zz.ts | `await import("@wepaid/core/application/use-cases")` | same |
  | src/ui/web/zz.ts | `"/home/user/WePaid/src/infrastructure/db/client"`, `"src/infrastructure/db/client"` | the allowlist regex only matches `^@/…` and `^@wepaid/core/…` |
  | src/ui/web/zz.ts | `"@/ui/web/../../infrastructure/db/client"` | `@/ui/web/` prefix passes the allowlist; `noParentPaths` only matches a leading `../` |
  | src/app/zz.ts | `"@/interface/http/../web/actions/x"` | same, for route files |
  | src/ui/web/zz.ts | `"@libsql/client"`, `"better-auth/adapters/drizzle"`, `"server-only"` | ui/web only forbids `drizzle-orm`; any other server package is allowed |
  | packages/core/src/api/zz.ts | `new URL(...)`, `new URLSearchParams()` | globals are not imports; core's tsconfig includes the `dom` lib, so tsc accepts them too |
  `require()` is caught, but only incidentally (by `@typescript-eslint/no-require-imports`). No current file uses these routes (grep of `from "../` and `import("` outside tests finds only `src/instrumentation.ts`, which no layer rule covers), so this is a gap in the guard, not an existing violation.
- **Evidence:** command output in this session; `eslint.config.mjs` comment line 21 says "a "../../" path would slip past these rules" but only 4 of 8 layer blocks add `noParentPaths`.
- **Why it matters:** the architecture is "enforced by ESLint" and the docs tell contributors (and agents) to trust `npm run lint`. A `../` import in domain/application/infrastructure/interface, or a lazy `import()`, silently re-introduces the coupling the rules exist to stop, and the React Native client can pick up `URL`/`URLSearchParams` (which RN does not implement fully) with no warning.
- **Suggested fix:** add `noParentPaths` (and a `^\\.\\./|/\\.\\./` "no `..` anywhere" pattern) to every layer block; add `"no-restricted-syntax": ["error", { selector: "ImportExpression", message: … }]` for `src/**` and `packages/core/src/**` (or allow only literal sources and check them); forbid `@libsql/*`, `better-auth/*` (except `better-auth/react`), `server-only` and absolute/`src/` paths in ui/web; in `packages/core/src/api/**` add `no-restricted-globals: ["error", "URL", "URLSearchParams", "window", "document", "localStorage"]` and drop `dom` from core's `lib` (keep `fetch`/`Headers` types via a small ambient d.ts). Add a test that lints fixture strings like the table above, so the guard itself is tested.
- **Prior research:** new (docs/architecture.md presents the rules as complete).

### BC5-2: The web authorization boundary (`session.ts`) and the friends server actions have no tests at all; the API client is two-thirds untested
- **Severity:** medium
- **Category:** test-gap
- **Where:** src/interface/web/session.ts (0% lines), src/interface/web/actions/friends.ts (0%), src/proxy.ts (0%), src/interface/context.ts (43%), src/interface/web/actions/household.ts (44%), packages/core/src/api/client.ts (34%)
- **Steps to reproduce:**
  1. `DATABASE_URL=file:<scratch>/cov.db <scratch>/tools/node_modules/.bin/vitest run --root /home/user/WePaid --exclude 'src/hammer/**' --coverage.enabled --coverage.provider=v8 --coverage.reportsDirectory=<scratch>/coverage --coverage.reporter=json-summary --coverage.include='src/**' --coverage.include='packages/core/src/**'`
  2. Read `coverage-summary.json`.
- **Expected:** the code AGENTS.md calls "the authorization boundary for every (app) page and web action" is covered by unit tests, at least: signed-out → `/login?next=…` (and the `next-action` Referer branch, which decides where a user lands after an expired session), no household → `/onboarding`, `requirePersonal` without a household.
- **Actual:** 27 files / 581 tests pass. Core is well covered (domain and use cases 85–100% lines; `split.ts`, `budget.ts`, `validation.ts`, `amount.ts` 100%). But:
  | file | lines | branches |
  |---|---|---|
  | src/interface/web/session.ts | 0 | 0 |
  | src/interface/web/actions/friends.ts | 0 | 0 |
  | src/proxy.ts | 0 | 0 |
  | src/interface/web/request-path.ts | 0 | – |
  | packages/core/src/api/client.ts | 33.8 | 27.8 |
  | src/interface/context.ts | 42.9 | 0 |
  | src/interface/web/actions/household.ts | 44.2 | 45 |
  | src/interface/http/controllers/friends.ts | 73.2 | 25 |
  The client methods that are never called by any test include all of `personal.*`, `friends.*`, `groups.*`, `shared.*`, `settlements.*` — which is how BC3-13 (client types that don't match responses) got through. `loginUrl()` (session.ts:38-49) has already needed security fixes (BC3-1, C44-1) and has no unit test; e2e only covers the plain redirect.
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/bc5/coverage/coverage-summary.json`, `/tmp/claude-0/s/578837205815/scratchpad/bc5/cov.txt`.
- **Why it matters:** regressions in who-gets-redirected-where, or in the friend actions' revalidation, would only be caught by hand; the "frozen" API client can drift from the server for every endpoint the mobile app doesn't use yet.
- **Suggested fix:** a `session.test.ts` that mocks `next/headers`/`next/navigation` (the pattern already exists in `actions.test.ts`) for each require* helper and each `loginUrl` branch; extend `actions.test.ts` to the friends actions; add a contract test that calls every `createApi()` method once against the real handlers (`mobile-client.test.ts` style) and asserts the response matches the declared type with a zod schema; add `@vitest/coverage-v8` as a devDependency with a `test:coverage` script and a floor for `packages/core` and `src/interface`.
- **Prior research:** new.

### BC5-3: Dead code: an unwired `listFriends` controller, unused context resolvers, an unused `cn` re-export that AGENTS.md points to
- **Severity:** low
- **Category:** maintainability
- **Where:** src/interface/http/controllers/friends.ts:34; src/interface/context.ts (`resolveMember`, `resolvePersonal`); src/infrastructure/container.ts:13 (`repositories`); src/interface/http/handlers.ts (`errorResponse`, `corsHeaders` only used internally); src/ui/web/lib/utils.ts (whole file); src/ui/web/lib/auth-client.ts (`useSession`)
- **Steps to reproduce:** `npx knip --no-progress --reporter compact` from the scratchpad install, run at the repo root (read-only).
- **Expected:** exported code is used; AGENTS.md's "`cn` in `src/ui/web/lib/utils`" is where `cn` comes from.
- **Actual:** knip reports 16 unused exports and 4 unused types outside the mobile app. Notable:
  - `listFriends` is a controller no route exports (`src/app/api/v1/friends/route.ts` exports `overview` as GET), so it looks like an endpoint but is unreachable and undocumented.
  - `resolveMember`/`resolvePersonal` in `src/interface/context.ts` are never called (handlers use `memberOf`/`personalOf`), and context.ts is the file with 0% branch coverage.
  - `src/ui/web/lib/utils.ts` is `export { cn } from "cn"`, but all 45 components import `cn` straight from the `cn` package (`grep -rl 'from "cn"' src | wc -l` = 45; `grep -rl 'lib/utils"' src` = 0). AGENTS.md ("`cn` in `src/ui/web/lib/utils`") and components.json point at a file nobody uses.
  - Unused shadcn exports (`DropdownMenuSub*`, `FieldLegend`, `SheetTrigger`…) are normal for vendored shadcn and not worth acting on.
  - Also: `src/integration/mobile-client.test.ts:1` references `vite/client` types, but `vite` is not a declared dependency (it arrives through vitest).
- **Evidence:** knip output in this session.
- **Why it matters:** dead controllers and resolvers make readers think there are more paths into the app than there are, and AGENTS.md sends people to the wrong `cn`.
- **Suggested fix:** delete `listFriends`, `resolveMember`, `resolvePersonal`, the `repositories` export; either import `cn` from `@/ui/web/lib/utils` everywhere (what components.json says) or delete utils.ts and fix AGENTS.md; add knip to CI (`knip --include files,exports,dependencies`) with an ignore list for `components/ui/**`.
- **Prior research:** new.

### BC5-4: Type-only import cycle in core: `amount → errors → validation → amount`
- **Severity:** polish
- **Category:** architecture
- **Where:** packages/core/src/application/errors.ts:2 (`import type { FieldErrors } from "@wepaid/core/application/validation"`)
- **Steps to reproduce:** madge with a tsconfig that maps `@wepaid/core/*` (`/tmp/claude-0/s/578837205815/scratchpad/bc5/tsconfig.madge.json`): `madge --circular --extensions ts,tsx --ts-config … src packages/core/src`.
- **Expected:** no cycles (madge on the repo's own tsconfig reports none, but only because it cannot resolve `@wepaid/core/*` and skips those 23 imports).
- **Actual:** `1) application/amount.ts > application/errors.ts > application/validation.ts`. It is `import type`, so harmless at runtime; nothing else cycles.
- **Why it matters:** `errors.ts` is the bottom of the application layer; making it depend on the zod schema module is backwards and a value import there later would create a real init-order cycle.
- **Suggested fix:** move `FieldErrors`/`ActionResult` types into `errors.ts` (or a `types.ts`) and have `validation.ts` re-export them.
- **Prior research:** new.

### BC5-5: Self-hosted SQLite has no backup story; the WAL file makes the obvious "copy the .db" backup unsafe
- **Severity:** medium
- **Category:** ops
- **Where:** README.md (no mention of backup), docker-compose.yml (`wepaid-data:/data` named volume), src/infrastructure/db/client.ts (`configureDatabase` sets WAL), docs/deploy.md "Backups" (Turso only)
- **Steps to reproduce:** `grep -n -i backup README.md` → nothing. `grep -n -i backup docs/*.md` → only the Turso line in deploy.md.
- **Expected:** the README's self-host paths (home machine, Tailscale, Docker) — the ones the household actually uses for money history — say how to back up and restore, e.g. `sqlite3 data/wepaid.db ".backup data/backup.db"` or `VACUUM INTO`, and warn that `wepaid.db` alone is not a consistent copy while `wepaid.db-wal` exists.
- **Actual:** nothing. The data lives in a Docker named volume (`docker compose down -v` deletes it with no warning in the README) or `./data/wepaid.db` with `-wal`/`-shm` side files; the image has no `sqlite3` binary, so even a careful user has no tool inside the container.
- **Why it matters:** one disk failure or one `down -v` loses a year of household money records, and a naïve `cp` of the .db while the server runs can produce a copy missing the last writes or a corrupt one.
- **Suggested fix:** a "Backups" section in the README with a one-liner that works with the container (`docker compose exec wepaid node -e "…VACUUM INTO '/data/backup-$(date +%F).db'"` via libsql, or a tiny `npm run db:backup` script using `VACUUM INTO`), a restore procedure, and a warning next to `down -v`. Optionally a bind mount instead of a named volume in docker-compose.yml so the file is visible on the host.
- **Prior research:** docs/product-review.md lines 55, 96, 126 and docs/reviews/03-implementation.md ("No backup/restore/export … → scripts/backup.ts (VACUUM INTO)"), docs/reviews/06-features-platform.md item 5. The WAL pragmas, `/api/health` and `HEALTHCHECK` from the same list were done; the backup script was not (`scripts/` holds only migrate.ts and seed.ts), and nothing replaced it in the docs. Still open.

### BC5-6: `/api/health` says 200 `{ok:true}` while every page and API call fails with 500 (missing `BETTER_AUTH_SECRET`); there is no start-up check of the environment outside Vercel
- **Severity:** medium
- **Category:** ops
- **Where:** src/interface/http/controllers/health.ts, src/instrumentation.ts (no env check), scripts/migrate.ts:7-21 (checks only when `VERCEL` is set), Dockerfile:46 (`HEALTHCHECK` uses /api/health)
- **Steps to reproduce:**
  1. With the shared build in `.next`, start a throwaway server with no secret on a scratch database:
     `unset BETTER_AUTH_SECRET; DATABASE_URL=file:<scratch>/nosecret.db npx next start -p 3977`
  2. `curl -i http://localhost:3977/api/health`; `curl -o /dev/null -w "%{http_code}" http://localhost:3977/login` and `/`.
- **Expected:** the server refuses to start (or `/api/health` reports 503) when a required setting is missing, so Docker's `HEALTHCHECK`, uptime monitors and "It is live when /api/health answers" (docs/deploy.md) catch it.
- **Actual:** `/api/health` → `HTTP/1.1 200 OK` `{"ok":true}`; `/login` → 500; `/` → 500. The log shows `⨯ unhandledRejection: [BetterAuthError]: You are using the default secret…` on each request. Docker would mark the container healthy. The only env validation that exists is `checkVercelSettings()` in scripts/migrate.ts, which returns immediately unless `VERCEL` is set; `next start`, `npm run dev` with NODE_ENV=production, and the Docker image have none (docker-compose.yml does require the secret via `${BETTER_AUTH_SECRET:?}`, a plain `docker run` does not). Same class of problem: a malformed `BETTER_AUTH_URL` is swallowed by `try {} catch {}` in handlers.ts:22-26 and only shows up as CORS failures.
- **Evidence:** `/tmp/claude-0/s/578837205815/scratchpad/bc5/nosecret.log`; output above (server stopped afterwards).
- **Why it matters:** a self-hoster who forgets the secret (or a restart that loses the env) gets a "healthy" container that nobody can sign in to, and the health signal that docs tell them to trust says everything is fine.
- **Suggested fix:** validate env once in `instrumentation.ts` `register()` with a small zod schema (secret present, ≥32 chars, not the `.env.example` placeholder — see BC3-9; `BETTER_AUTH_URL` a valid http(s) URL if set; `DATABASE_URL` scheme) and throw so the process exits; make `/api/health` also touch the auth config (e.g. import `auth` and check `auth.options.secret`), or add `/api/health?deep=1`. Reuse the same function from scripts/migrate.ts so Vercel and self-host share one check.
- **Prior research:** docs/product-review.md line 96 and docs/reviews/03-implementation.md ("No env validation at startup → zod check in instrumentation.ts"). Not done; still open.

### BC5-7: `npm run db:seed` only refuses when `NODE_ENV=production`, so the pattern deploy.md teaches (`DATABASE_URL=libsql://… npm run …` from a laptop) seeds the live Turso database with public-password accounts
- **Severity:** medium
- **Category:** ops / security
- **Where:** scripts/seed.ts:193 (`if (process.env.NODE_ENV === "production" && !process.argv.includes("--force"))`), docs/deploy.md:49 and "Migrating by hand"
- **Steps to reproduce (code reading; no production database was touched):**
  1. docs/deploy.md tells the operator to run `DATABASE_URL=libsql://… DATABASE_AUTH_TOKEN=… npm run db:migrate` from their machine.
  2. The same shell with `npm run db:seed` has `NODE_ENV` unset (npm does not set it), so the guard on line 193 is false; `runMigrations()` then `auth.api.signUpEmail` create `alex@demo.local` … `meera@demo.local` with password `wepaid-demo`, a household, and friendships — in the production database.
- **Expected:** the seed refuses for any non-local database (`libsql://`, `https://`, `wss://`) unless `--force`, as deploy.md implies ("The demo accounts … refuse to run in production because their password is public").
- **Actual:** the only signal is `NODE_ENV`, which is never set when running scripts by hand. Five accounts with a published password would then be sign-in-able on the public site. Related: `--fresh` deletes demo users and lets friendships cascade (scripts/seed.ts:178 "Friendships … cascade from the user"), so a real user's friendship or pending request with a demo account disappears silently; the header comment promises it stops "if a real user shares anything with a demo account" but friendships are not checked.
- **Why it matters:** an easy, plausible operator mistake publishes known credentials on a money app; deploy.md's statement makes the operator believe they are protected.
- **Suggested fix:** in `main()`, refuse when `!databaseUrl().startsWith("file:")` unless `--force`, with the same message; add friendships (and pending requests) with non-demo users to `wipeDemo`'s problem list; fix the sentence in deploy.md.
- **Prior research:** new.

### BC5-8: The mobile app's lockfile ships vulnerable zod 4.6.5 (and 21 other advisories); `@wepaid/core` allows it, and nothing in CI or Dependabot looks at apps/mobile
- **Severity:** low (the Expo app is paused, docs/mobile.md) — medium once it ships
- **Category:** dependency
- **Where:** apps/mobile/package-lock.json, apps/mobile/package.json (`"zod": "^4.6.5"`, `"eslint-config-expo"` under `dependencies`), packages/core/package.json (`"zod": "^4.6.5"`), .github/dependabot.yml (only `directory: /`), .github/workflows/ci.yml (no audit step)
- **Steps to reproduce:**
  1. `cd apps/mobile && npm audit --omit=dev`
  2. `npm ls zod --all` in apps/mobile and at the root.
- **Expected:** the shared validation code runs on a non-vulnerable zod in every consumer; mobile security advisories reach someone.
- **Actual:** `22 vulnerabilities (13 moderate, 8 high, 1 critical)` in production deps. Direct ones: `zod <4.6.6` (high, GHSA-mrhx-c7xc-m3w5, memory exhaustion validating oversized constrained collections — the zod schemas in `@wepaid/core/application/validation` run on-device), `expo-router` (high, via `query-string`/`decode-uri-component`), `expo` (moderate). Transitive: `cross-spawn` (critical, Windows), `node-forge`, `ws`, `source-map-js`, `terser` … mostly Expo CLI/build tooling. Installed zod: mobile `zod@4.6.5` ×3 and `zod@3.25.76` (Expo CLI); root `zod@4.6.7` ×12 (root audit: 0 vulnerabilities, with and without `--omit=dev`). `@wepaid/core` declares `^4.6.5`, so it does not stop a consumer resolving the vulnerable version. Dependabot's comment says mobile is left out on purpose and security alerts come from repo settings; there is no CI audit to back that up. `eslint-config-expo` is a lint tool listed as a runtime dependency.
- **Evidence:** audit output in this session (summary table: severity / package / range / direct).
- **Why it matters:** low today (paused, and the server re-validates every input), but the zod fix is a patch bump that should go with the shared package, and the critical/high tooling advisories affect anyone building the app on Windows.
- **Suggested fix:** bump core's range to `^4.6.7` and run `npx expo install --fix` + `npm update zod` in apps/mobile; move `eslint-config-expo` to devDependencies; add an `npm audit --omit=dev --audit-level=high` step to the mobile and root CI jobs (non-blocking for dev-only tooling), or a Dependabot entry for `/apps/mobile` limited to security updates.
- **Prior research:** new (C44 reviewed the root dependency bump only).

### BC5-9: Mobile session: removal from the household leaves the app "ready" with every screen failing (403 `no_household` is never handled); a 500 from `/me` is shown as "Can't reach WePaid"
- **Severity:** low (app paused)
- **Category:** state
- **Where:** apps/mobile/src/lib/query-client.ts:12-14 (`handle` only reacts to `isUnauthenticated`), apps/mobile/src/lib/session.tsx:52-63 (`refresh`), apps/mobile/src/lib/api.ts:30-43 (`serverUrl()` throws at import)
- **Steps to reproduce (code; the same holds in the RN source, not only the web preview):**
  1. Sign in on the app; while it is open, have the owner remove the member (or the member leaves on the web).
  2. Every query (`/summary`, `/expenses`, `/items`, `/household/members`) now returns 403 `no_household`.
- **Expected:** docs/api.md:324 — "`needsHousehold` (403 `no_household`): show onboarding". The session should call `refresh()` (which would set `status: 'onboarding'`) on any `needsHousehold` error, the way a 401 signs out.
- **Actual:** `handle()` ignores it; `status` stays `ready`, so `Stack.Protected` keeps the tabs; each screen shows its own error state until the app is relaunched. Separately, `refresh()` maps *any* non-401 failure of `GET /me` (500, 503, 429) to `status: 'offline'`, whose screen says "Can't reach WePaid" (docs/mobile.md:57) — misleading when the server answered. And `export const api = createApi({ baseUrl: serverUrl(), … })` runs at module load: a release build without `EXPO_PUBLIC_API_URL` throws before any React tree exists (blank app, no error screen) rather than failing the build.
- **Why it matters:** removal/leave is a normal household event; the phone app would look broken instead of routing to onboarding.
- **Suggested fix:** in `handle`, `if (error instanceof ApiClientError && error.needsHousehold) onNeedsHousehold()` wired to `refresh`; only use `offline` for `isNetworkError` and show the server's message otherwise; validate `EXPO_PUBLIC_API_URL` in `app.config` / at build time (EAS env) rather than at import.
- **Prior research:** new.

### BC5-10: Phone pages ship 270–440 KB of gzipped JavaScript; Recharts alone is ~100 KB gz for one 12-bar chart on Home, My money and item pages
- **Severity:** low
- **Category:** performance
- **Where:** src/ui/web/components/app/monthly-chart.tsx (the only Recharts user), imported eagerly by src/ui/web/screens/app/home.tsx:9, me.tsx:7, item-detail.tsx:10
- **Steps to reproduce:** for each page, fetch the HTML with alex's cookie from `/tmp/claude-0/s/578837205815/scratchpad/hammer/alex.json`, collect `/_next/static/chunks/*.js` it references, and sum their sizes raw and `gzip -9`.
- **Expected:** a household ledger PWA used on phones over mobile data keeps first-load JS modest; a 12-bar single-hue chart (dataviz rules: ≤24px bars, table fallback) does not need a full charting library on the critical path.
- **Actual:**
  | page | chunks | raw | gzip |
  |---|---|---|---|
  | / (landing) | 11 | 621 KB | 193 KB |
  | /login | 15 | 850 KB | 268 KB |
  | /home | 21 | 1408 KB | 438 KB |
  | /me | 21 | 1385 KB | 431 KB |
  | /expenses | 19 | 1041 KB | 332 KB |
  | /friends | 19 | 1030 KB | 329 KB |
  | /items, /people, /account | 17–18 | ~843 KB | ~271 KB |
  The largest chunk on /home is 100 KB gz and contains Recharts; a 47 KB gz chunk with all of zod v4 loads on every form page including /login. No `next/dynamic` anywhere in `src/ui`.
- **Why it matters:** Home is the start URL of the installed app (`manifest.ts` `start_url: "/home"`); ~440 KB gz of JS to parse on a mid-range Android adds visible time-to-interactive on every cold open.
- **Suggested fix:** draw the monthly bars with plain SVG/CSS (they are 12 rects, a baseline and a tooltip), or `next/dynamic(() => import("…/monthly-chart"), { ssr: false, loading: <skeleton/> })` so it leaves the critical path; consider `zod/mini` for client-side form schemas or keep client validation to the resolver-free subset.
- **Prior research:** new.

### BC5-11: E2E covers the expense flows but none of items, settling up, friend requests, groups, creating a household, currency change, removing a member or handing over ownership
- **Severity:** medium
- **Category:** test-gap
- **Where:** e2e/*.spec.ts (10 specs, 31 tests + 1 skipped screenshot test)
- **Steps to reproduce:** `grep -il "<flow keyword>" e2e/*.ts` for each flow; read the specs.
- **Expected:** the main flows in the README's feature list have at least one browser test (AGENTS.md: "CI runs both").
- **Actual:** covered: sign-in redirect, dashboard render, add/edit/delete household expense, validation, People page, join by invite code, shared expense visibility and splits, personal ledger CRUD, categories/budget, profile name, password error, owner-cannot-leave, phone navigation. Not covered at all: create/edit/archive/delete an **item** (`/items/new` appears only in console.spec's page-visit list), **settle up** (no "settle" in any spec), sending/**accepting a friend request** (no "Accept"), creating a **group** through its form (mobile.spec only visits `/friends/groups/new`), **creating a household** on onboarding (only joining), **currency/time-zone change**, **removing a member**, completing a **transfer of ownership**, **leaving** as a non-owner. Several of these are where other hammer agents found bugs (BC2-1/BC2-3, C13-1, C44-3/C44-4), and the server actions behind friends have 0% unit coverage too (BC5-2).
- **Why it matters:** UI regressions in money-moving flows (settle-up confirmation dialog, item delete redirect, ownership hand-over) ship unnoticed; the unit tests cover the use cases but not the forms, dialogs and redirects.
- **Suggested fix:** add a `friends-flow.spec.ts` (two fresh users: request → accept → shared expense → settle up → balance zero → remove friend), `items.spec.ts` (create → expense for it → archive → delete refused while it has expenses), and `household-admin.spec.ts` (fresh owner creates a household, second user joins, owner removes them, transfers ownership, leaves). Use timestamped emails as flows.spec.ts already does.
- **Prior research:** new.

### BC5-12: Rules and validation that live in the HTTP controllers rather than the use cases (and so differ between web and API)
- **Severity:** low
- **Category:** architecture
- **Where:** src/interface/http/controllers/expenses.ts:6, friends.ts:7-27,44, items.ts:7,21, personal.ts:7-15,32, summaries.ts:10 (inline zod query/body schemas); household.ts:9-11 (`createHousehold` re-checks membership), household.ts:36-43 (`listMembers` projection)
- **Steps to reproduce:** `grep -rn "parseOrThrow\|z\.object" src/interface | grep -v test`.
- **Expected:** AGENTS.md: "All domain logic and authorization lives in use-cases … transports are 3-line wrappers"; "Zod schemas in `packages/core/src/application/validation.ts` are shared by forms, actions and controllers". docs/architecture.md: "This is the *entire* authorization model; transports add nothing."
- **Actual:** paging bounds (`limit` 1–500, `offset` ≥ 0, integer), `?month=` validity, `?range=` enum, and the `{ accept: boolean }` / `{ archived: boolean }` bodies are validated only in the HTTP controllers, with schemas that are not in validation.ts. The web screens call the same use cases with raw `searchParams`, which is why a non-integer or huge `?page=` crashes the web page while `/api/v1` answers 400 (BC3-14). `createHousehold`'s controller duplicates the use case's "already in a household" check (household.ts:10 vs packages/core/src/application/use-cases/household.ts:71), and the member projection that keeps other members' emails out of `/household/members` is in the controller, so a future screen or endpoint calling `app.household.listMembers` gets the unprojected rows. None of this is a live security bug today (C13 verified no email leaks), but it is exactly the drift the conventions exist to prevent.
- **Why it matters:** two transports, two sets of input rules; the web one is the weaker.
- **Suggested fix:** move the list/paging schemas into validation.ts (`pageQuery`, `monthQuery`, `rangeQuery`, `archivedInput`, `respondInput`) and have the use cases parse `limit/offset/month` themselves (fixing BC3-14 at the root); drop the duplicate check in `createHousehold`; return the public member shape from the use case (`listMembersPublic`).
- **Prior research:** BC3-14 reports the crash; this is the architectural cause.

### BC5-13: Docs that state things the code does not do
- **Severity:** low
- **Category:** docs
- **Where / Actual (each verified against the code at HEAD):**
  1. docs/architecture.md "The dependency rule is enforced" — "Relative `../` imports are banned in `ui` and `app`, so an import can't slip past these rules by path", and the table says `domain` may import "nothing outside domain" and `interface` "`@/infrastructure/container` only". In fact domain/application/infrastructure/interface accept `../` paths, every layer accepts `import()`, and interface uses a denylist (any new `@/infrastructure/<folder>` is allowed). See BC5-1.
  2. docs/architecture.md, "`packages/core/src/api` — … and a README describing how to bootstrap the app": there is no README in `packages/core/src/api/` (it is `packages/core/README.md`).
  3. docs/architecture.md "Tests that guard the seams" names `src/interface/http/api.test.ts` as "the contract a mobile app relies on" and never mentions `src/integration/mobile-client.test.ts`, which AGENTS.md, docs/api.md:293 and docs/mobile.md:111 name as the contract test. The diagram's use-case list ("expenses, items, household, personal, summaries") also omits `friends`.
  4. README "Project layout": "`src/app` Next.js routing only — every page/layout/route is a one-line re-export". `apple-icon.tsx` (27 lines), `opengraph-image.tsx` (52) and `manifest.ts` (30) hold real code (architecture.md acknowledges the exception; the README doesn't).
  5. README "Routes" omits `/account` (the Me tab's page, AGENTS.md); C44-7 covers the `/profile` mistake in the same line.
  6. packages/core/README.md: "the mobile app (`apps/mobile`, to come…)" and "When the Expo app exists, give it the same allowlist in its lint config" — the app exists (paused) and `apps/mobile/eslint.config.js` already has that allowlist.
  7. AGENTS.md: "`cn` in `src/ui/web/lib/utils`" — every component imports `cn` from the `cn` package; utils.ts is unused (BC5-3).
  8. docs/deploy.md:49: "The demo accounts (`npm run db:seed`) refuse to run in production" — only when `NODE_ENV=production` (BC5-7).
  9. docs/api.md error table lists no 5xx, but every endpoint can answer `500 { error: { code: "internal" } }` (handlers.ts:79) and the client exposes it.
- **Steps to reproduce:** compare each quoted sentence with the cited file.
- **Why it matters:** these docs are the brief for contributors and coding agents (AGENTS.md is loaded into every agent session); wrong guarantees about enforcement are the most costly because people stop checking.
- **Suggested fix:** correct each sentence; for (1) either fix the lint rules (BC5-1) or soften the claim.
- **Prior research:** C44-7 (the `/profile` line) only; the rest new.

### BC5-14: CI gaps: no job timeouts, no schema-drift check, no dependency audit, and deprecated-API use goes unflagged
- **Severity:** low
- **Category:** ops / ci
- **Where:** .github/workflows/ci.yml, eslint.config.mjs, packages/core/src/application/errors.ts:31, packages/core/src/application/validation.ts:215, apps/mobile/src/lib/validate.ts:15
- **Steps to reproduce:** read ci.yml; `grep -n "@deprecated" node_modules/zod/v4/classic/errors.d.ts`.
- **Expected / Actual:**
  - No `timeout-minutes` on any job: a hung `next start` or Playwright run holds a runner for GitHub's 6-hour default.
  - Schema drift is not checked: a PR that edits `schema.ts` without running `npm run db:generate` passes CI and fails only at boot on the next deploy (no drift today: `drizzle-kit generate` on a scratch copy of `drizzle/` printed "No schema changes, nothing to migrate").
  - No `npm audit` / knip step (see BC5-3, BC5-8).
  - The shared error mapper uses zod v4's deprecated `ZodError.flatten()` (`/** @deprecated Use the z.treeifyError(err) function instead. */`), as does the mobile `validate()`; `friendRequestInput` uses the deprecated `z.string().email()` while the sign-in schemas use `z.email()`. Nothing flags these because `@typescript-eslint/no-deprecated` is not enabled.
  - Root `engines.node >=24` is advisory only (no `.npmrc` `engine-strict`), so `npm install` on Node 22 only warns; the mobile package declares no engines.
- **Why it matters:** cheap guards that would have caught real regressions earlier (a missing migration is a production outage on Vercel since migrations run before the build).
- **Suggested fix:** `timeout-minutes: 15/30` per job; a step `npx drizzle-kit generate && git diff --exit-code drizzle/`; `npm audit --omit=dev --audit-level=high`; enable `@typescript-eslint/no-deprecated` (type-aware) at least for `packages/core`; replace `.flatten()` with `z.flattenError(err)`; `engine-strict=true` in `.npmrc`.
- **Prior research:** new (C44 reviewed the CI addition itself).

### Checked and found sound (no finding)
- **Circular dependencies:** none in `src` or `packages/core/src` apart from the type-only cycle in BC5-4 (madge with a path map for `@wepaid/core/*`; on the repo's own tsconfig madge skips those imports and wrongly reports none).
- **Real layer violations:** none. No file outside tests uses `../` across folders or a dynamic `import()` except `src/instrumentation.ts` (intended); `packages/core/src/api` uses no `URL`/`URLSearchParams`; ui/web imports no use-case module; `"use server"` modules export only async functions.
- **API surface vs docs/api.md:** every documented `/api/v1` method/path has a route, and every route is documented (`/meta` and `/api/health` in prose).
- **Migrations:** no drift between `schema.ts` and `drizzle/` (scratch `drizzle-kit generate`), and no `DROP`/`RENAME` in any migration.
- **Seed `--fresh`:** refuses when a demo household has any non-demo member (ever), or a shared expense, settlement or group involves a real user; deletes in one transaction (friendships aside, BC5-7).
- **Unit tests:** 27 files / 581 tests pass; date-sensitive tests use fake timers (`vi.setSystemTime`), no hard-coded future dates that will start failing; duplication across `src` + core is 1.1% (jscpd, min 10 lines).
- **Hydration / console:** 14 app pages × phone and desktop, with the browser in `Pacific/Kiritimati` (UTC+14): no console errors, warnings or page errors.
- **Licences (production deps):** MIT/ISC/Apache/BSD, plus MPL-2.0 (lightningcss) and LGPL-3.0 (sharp's libvips, dynamically linked) — both fine for this use.
- **Root dependencies:** `npm audit` 0 vulnerabilities (with and without dev); one React (19.3.0) deduped; one zod (4.6.7).
