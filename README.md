# Sharehold

Household spending, tracked by the **things you share** — not just by who owes whom.

*Sharehold*: a household is a set of shared holdings — the car, the kitchen, the geyser — and everyone in it pays into them.

In a shared home, money goes on the car, the bike, the geyser, the kitchen, by whoever happens to be around. Sharehold tags every expense to a household **item** and records **who paid**, so two questions always have an answer:

- **What has the car actually cost us** this month, this year, since we bought it?
- **Who has put more into the household**, overall and per item, against an equal share?

Items are shared by the whole household. There are no per-expense splits and no settling up — just a clear ledger of what each thing costs and who has been paying.

## Features

- **Items** — vehicles, appliances, spaces (Kitchen, Bathroom) or anything else. Optional purchase price + date turn running costs into a cost-of-ownership figure.
- **Expenses** — amount, item, who paid, date, free-text label with per-item suggestions (Fuel, Service, Groceries…), note. Add in three taps from your phone.
- **Dashboard** — this month's total vs last, where it went by item, who paid vs their share, 12-month trend, recent activity.
- **Item pages** — month/year/all-time totals, cost of ownership, 12-month chart, breakdown by label and by payer.
- **People** — paid vs share for this month / this year / all time, with shares pro-rated by each person's time in the household, plus an item × member matrix.
- **Accounts** — each member signs in; households are joined with an 8-character invite code. Owner can rename the household, change currency, rotate the code, remove members or hand over ownership.
- **Personal ledger** — each member gets a private budgeting space beside the household: categories with emoji, optional monthly budgets per category and overall, left-to-spend and per-day pacing with on-track / trending-over / over states, 12-month trend, and a "total out of pocket" that adds what you paid into the household. Nobody else can see it and it never counts toward household totals.
- **Profile** — display name and colour per household, account name, password change, and a clear picture of your membership: role, joined date, what you have paid. Members can leave; owners hand over first (or leave when they are the last one — rejoining with the code reactivates them).
- Installable as a PWA, dark mode, INR by default (any currency).

## Stack

Next.js 16 (App Router, server actions) · React 19 · TypeScript · Tailwind v4 + shadcn/ui (Base UI) · Drizzle ORM + SQLite (libSQL) · Better Auth · Recharts · Vitest · Playwright.

Amounts are stored as integer minor units (paise). Dates are `YYYY-MM-DD` strings so month grouping never shifts with time zones.

## Run it locally

```bash
npm install
cp .env.example .env        # then set BETTER_AUTH_SECRET to a long random string
npm run dev                 # migrations run automatically on boot
```

Open http://localhost:3000 — the landing page for visitors; signed-in members land on `/home`. Create an account and a household, or load the demo:

```bash
npm run db:seed             # demo household with 3 users, a year of expenses, and personal ledgers for Alex & Sam
# alex@demo.local / sharehold-demo  (owner)
# sam@demo.local  / sharehold-demo
# priya@demo.local / sharehold-demo
```

`npm run db:seed -- --fresh` wipes and recreates the demo.

### Letting the household in

Other people need to reach the server from their phones. Options, simplest first:

1. **Home Wi-Fi** — run it on any always-on machine and share `http://<that-machine's-ip>:3000`. Add that URL to `TRUSTED_ORIGINS` in `.env` so sign-in works from it.
2. **Tailscale / a VPN** — same as above with the tailnet hostname; works away from home.
3. **Docker** — see below.
4. **Vercel + Turso** — deploy the repo to Vercel, create a free Turso database, set `DATABASE_URL=libsql://…`, `DATABASE_AUTH_TOKEN`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=https://your-app.vercel.app`. Migrations still run on boot.

`BETTER_AUTH_URL` must match the address people actually type (scheme, host, port). Any extra addresses go in `TRUSTED_ORIGINS`, comma-separated.

## Docker

```bash
cp .env.example .env        # set BETTER_AUTH_SECRET and BETTER_AUTH_URL
docker compose up -d --build
```

The database lives in the `sharehold-data` volume; migrations apply on every start.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run check` | lint + typecheck + unit tests |
| `npm test` | Vitest: money parsing, dates, aggregation, server actions against an in-memory DB |
| `npx playwright test` | Browser E2E in the system Edge against a seeded DB (`npm run db:seed` first) |
| `npm run db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations by hand (they also run on boot) |
| `npm run db:studio` | Drizzle Studio |
| `npm run db:seed` | Demo data |

## How the numbers work

- **Item total** = sum of its expenses in the period.
- **Fair share** = period total × (your days in the household during the period ÷ everyone's days). With everyone present all period that is simply total ÷ members. Someone who joined last week does not owe a share of January's insurance.
- **Ahead / behind** = paid − fair share. Positive means you have put in more than your share; the household evens out over time by whoever is behind paying for the next few things.
- Members who leave keep their history; their payments still count toward totals.

## Project layout

```
src/app/page.tsx    landing page (visitors) → redirects members to /home
src/app/(auth)      login, signup
src/app/onboarding  create or join a household
src/app/(app)       /home dashboard, expenses, items, people, profile, settings (household) — all behind requireMember()
src/app/(app)/me    personal ledger: dashboard, expenses, categories & budgets — scoped by userId, private
src/lib/budget.ts   budget pacing maths (unit-tested)
src/components/landing  marketing page, built from the app's own components
src/actions         server actions (every one re-checks the session and scopes by household)
src/lib/stats.ts    pure aggregation functions (unit-tested)
src/lib/money.ts    minor-unit parsing/formatting
src/db              Drizzle schema, client, migrations runner
drizzle/            generated SQL migrations
scripts/            seed + migrate CLIs
e2e/                Playwright flows
```

## Review & roadmap

A full product, market, engineering and UI review with a prioritised roadmap lives in [docs/product-review.md](docs/product-review.md) (source reports in [docs/reviews/](docs/reviews/)).

## Not in v1 (natural next steps)

Settlements between members · custom per-expense splits · recurring expenses (insurance, EMI) · receipt photos · odometer readings → ₹/km · CSV export · multiple households per account.
