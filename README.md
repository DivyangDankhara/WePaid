# WePaid

Household spending, tracked by the **things you share** — not just by who owes whom.

*WePaid*: the answer to the question every household asks — “who paid for the car this year?”

In a shared home, money goes on the car, the bike, the geyser, the kitchen, by whoever happens to be around. WePaid tags every expense to a household **item** and records **who paid**, so two questions always have an answer:

- **What has the car actually cost us** this month, this year, since we bought it?
- **Who has been paying for it**, overall and per item?

Items are shared by the whole household. Household spending is not split and nobody settles up — it is a clear ledger of what each thing costs and who has been paying. (Splitting and settling up do exist, in a separate ledger for things you share with friends; see below.)

## Features

- **Items** — vehicles, appliances, spaces (Kitchen, Bathroom) or anything else. Optional purchase price + date turn running costs into a cost-of-ownership figure.
- **Expenses** — amount, item, who paid, date, free-text label with per-item suggestions (Fuel, Service, Groceries…), note. Add in three taps from your phone.
- **Dashboard** — this month's total vs last, where it went by item, who paid and what part of the month's spend that was, 12-month trend, recent activity.
- **Item pages** — month/year/all-time totals, cost of ownership, 12-month chart, breakdown by label and by payer.
- **People** — what each person paid and their part of the household's spend, for this month / this year / all time, plus an item × member matrix. Former members keep their history.
- **Who it was for** — an expense defaults to the whole household, but you can note the people who were actually there (the three of you who went out for panipuri). It is a note only: the expense still counts in full as household spend, and nobody's numbers change.
- **Accounts** — each member signs in; households are joined with an 8-character invite code. Owner can rename the household, change currency, rotate the code, remove members or hand over ownership.
- **Personal ledger** — each member gets a private budgeting space beside the household: categories with emoji, optional monthly budgets per category and overall, left-to-spend and per-day pacing with on-track / trending-over / over states, 12-month trend, and a "total out of pocket" that adds what you paid into the household. Nobody else can see it and it never counts toward household totals.
- **Profile** — display name and colour per household, account name, password change, and a clear picture of your membership: role, joined date, what you have paid. Members can leave; owners hand over first (or leave when they are the last one — rejoining with the code reactivates them).
- **Friends & shared expenses** — split a dinner with your partner, or a trip with friends who are nowhere near your household. Pick the people per expense or keep a named group; split evenly or by exact amounts; see who owes whom and settle up. Shared expenses are visible only to the people on them and never touch household totals — even when everyone on them lives in the same house.
- Installable as a PWA, dark mode, INR by default (any currency).

## Stack

Next.js 16 (App Router, server actions) · React 19 · TypeScript · Tailwind v4 + shadcn/ui (Base UI) · Drizzle ORM + SQLite (libSQL) · Better Auth · Recharts · Vitest · Playwright.

Amounts are stored as integer minor units (paise). Dates are `YYYY-MM-DD` strings so month grouping never shifts with time zones.

## Run it locally

Requires Node.js 24 (current LTS) — `package.json` declares `engines.node >=24` and the Dockerfile uses `node:24-alpine`.

```bash
npm install
cp .env.example .env        # then set BETTER_AUTH_SECRET to a long random string
npm run dev                 # migrations run automatically on boot
```

Open http://localhost:3000 — the landing page for visitors; signed-in members land on `/home`. Create an account and a household, or load the demo:

```bash
npm run db:seed             # demo household with 3 users, a year of expenses, and personal ledgers for Alex & Sam
# alex@demo.local / wepaid-demo  (owner)
# sam@demo.local  / wepaid-demo
# priya@demo.local / wepaid-demo
```

`npm run db:seed -- --fresh` wipes and recreates the demo.

### Letting the household in

Other people need to reach the server from their phones. Options, simplest first:

1. **Home Wi-Fi** — run it on any always-on machine and share `http://<that-machine's-ip>:3000`. Add that URL to `TRUSTED_ORIGINS` in `.env` so sign-in works from it.
2. **Tailscale / a VPN** — same as above with the tailnet hostname; works away from home.
3. **Docker** — see below.
4. **Vercel + Turso** — hosted, free tier, Mumbai region. Step by step in [docs/deploy.md](docs/deploy.md); migrations run once per deploy there instead of on boot.

`BETTER_AUTH_URL` must match the address people actually type (scheme, host, port). Any extra addresses go in `TRUSTED_ORIGINS`, comma-separated.

## Docker

```bash
cp .env.example .env        # set BETTER_AUTH_SECRET and BETTER_AUTH_URL
docker compose up -d --build
```

The database lives in the `wepaid-data` volume; migrations apply on every start.

> **`docker compose down -v` deletes that volume, and with it every expense.** Take a backup first.

## Backups (self-hosted)

The database is one SQLite file, but don't copy `wepaid.db` by hand while the app runs: recent writes sit in `wepaid.db-wal` until a checkpoint, so a plain copy can miss them or come out torn. Use the backup script, which takes a consistent snapshot through SQLite (`VACUUM INTO`) without stopping the app:

```bash
docker compose exec wepaid node scripts/backup.mjs                              # → /data/backups/wepaid-YYYYMMDD-HHMM.db
docker compose cp wepaid:/data/backups ./backups                                # copy them off the volume
```

Outside Docker, `npm run db:backup` does the same for the `DATABASE_URL` in `.env` (pass a path after `--` to choose where). Keep copies off the machine, e.g. a nightly cron job that runs the two commands above.

**Restore:** stop the app (`docker compose stop wepaid`), copy the backup over the database and remove the stale WAL files, then start it again:

```bash
docker compose run --rm --entrypoint sh -v "$PWD/backups:/backups" wepaid -c 'cp /backups/wepaid-YYYYMMDD-HHMM.db /data/wepaid.db && rm -f /data/wepaid.db-wal /data/wepaid.db-shm'
docker compose start wepaid
```

On Vercel + Turso, backups are Turso's: see [docs/deploy.md](docs/deploy.md).

## One backend, web *and* mobile

The project follows Clean Architecture (`domain → application → infrastructure → interface → ui`). The web UI is only one client. Every capability lives once in `packages/core/src/application/use-cases/` and is exposed twice: as thin Next.js server actions for the web, and as a JSON REST API under `/api/v1` for native apps and scripts. Native clients authenticate with a bearer token (`Authorization: Bearer …`, obtained from Better Auth sign-in) and get exactly the same numbers the web dashboards show — the summaries are shared read-models.

- [docs/architecture.md](docs/architecture.md) — the layers and the rules that keep them separate
- [docs/api.md](docs/api.md) — the endpoint contract for mobile developers, with a minimal TypeScript client
- [docs/mobile.md](docs/mobile.md) — the Expo app: first-release scope, stack, how it plugs into this repo

```bash
TOKEN=$(curl -s -D - -o /dev/null -H 'Content-Type: application/json'   -d '{"email":"alex@demo.local","password":"wepaid-demo"}' http://localhost:3000/api/auth/sign-in/email   | awk -F': ' 'tolower($1)=="set-auth-token"{print $2}' | tr -d '\r')
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/v1/summary
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run check` | lint + typecheck + unit tests |
| `npm test` | Vitest: money parsing, dates, aggregation, server actions against an in-memory DB |
| `npx playwright test` | Browser E2E against a seeded DB (`npm run db:seed` first) and `npm run build`; system Edge by default, `E2E_BROWSER=chromium` for Playwright's own Chromium |
| `npm run db:generate` | Generate a migration after editing `src/infrastructure/db/schema.ts` |
| `npm run db:migrate` | Apply migrations by hand (they also run on boot, and in `vercel-build` on Vercel) |
| `npm run db:studio` | Drizzle Studio |
| `npm run db:seed` | Demo data |
| `npm run db:backup` | A consistent snapshot of a local SQLite database (see Backups) |

## How the numbers work

- **Item total** = sum of its expenses in the period.
- **Paid** = what a person paid for the household in the period; their **part of the spend** = paid ÷ period total. That is all the household screens show: household spending is not split (a product decision, October 2026), so there is no fair share, no ahead/behind and nothing to settle.
- Members who leave keep their history; their payments still count toward totals.
- **Friends' shared expenses** are the one place money *is* split: each expense's shares always add up to its total, and balances net per currency into who owes whom. They never reach household totals.
- The `/api/v1` read models still include `fairShare`/`delta` (the API is frozen, see [docs/api.md](docs/api.md)); the web app does not show them.

## Project layout

Clean Architecture — dependencies point inward, enforced by ESLint (see [docs/architecture.md](docs/architecture.md)).

```
packages/core         @wepaid/core — shared by web and mobile, pure TypeScript (zod only):
  src/domain          entities + pure rules: money, dates, stats, budget, split, balances (unit-tested, no I/O)
  src/application     use cases (all logic + authorization), ports, zod validation, ApiError, dto
  src/api             typed /api/v1 client for the mobile app (bearer tokens, plain fetch)
src/infrastructure    Drizzle repositories, DB schema/client/migrations, Better Auth, container.ts (composition root)
src/interface         transports: http/ (REST controllers + handlers), web/ (server actions, session), app.ts facade
src/ui/web            Next.js screens, components (shadcn/Base UI), auth client, global styles
src/integration       use-case tests against the real database and migrations
src/app               Next.js routing only — every page/layout/route is a one-line re-export (except the
                      generated icon, Open Graph image and web manifest, which hold their own code)
drizzle/              generated SQL migrations
scripts/              seed + migrate CLIs
e2e/                  Playwright flows (desktop + phone)
```

Routes: `/` landing · `/login`, `/signup` · `/onboarding` create/join · `/home`, `/expenses`, `/items`, `/people`, `/settings` household (behind `requireMember()`) · `/account` (the Me tab), `/profile` and `/me/**` your own: profile and personal ledger (private, by `userId`, no household needed) · `/friends/**` shared with friends and groups (both work without a household) · `/api/v1/**` REST · `/api/auth/**` Better Auth.

## Review & roadmap

A full product, market, engineering and UI review with a prioritised roadmap lives in [docs/product-review.md](docs/product-review.md) (source reports in [docs/reviews/](docs/reviews/)).

## Not in v1 (natural next steps)

Recurring expenses (insurance, EMI) · receipt photos · odometer readings → ₹/km · CSV export · multiple households per account.
