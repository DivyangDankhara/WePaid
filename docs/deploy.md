# Deploying to Vercel + Turso

The hosted setup: the Next.js app on **Vercel**, the database on **Turso** (hosted libSQL, SQLite-compatible). Both free tiers are enough for a household or a few, and both run in Mumbai, so a request from India stays in India.

Self-hosting (a home machine, Tailscale or Docker) is in the [README](../README.md#letting-the-household-in) and needs none of this.

## What is already set up in the repo

| Concern | How it is handled |
|---|---|
| Region | `vercel.json` pins the functions to `bom1` (Mumbai), next to the database. |
| Migrations | `vercel.json` builds with `npm run vercel-build` = `npm run db:migrate && next build`. The migrations run **once per deploy**, before the new version goes live. At runtime they are skipped on Vercel (`src/instrumentation.ts` checks `VERCEL`). |
| "Today" and months | Each household has its own time zone (Settings → Household), so it does not matter that Vercel's clock is UTC. There is no `TZ` to set. |
| Sign-in rate limits | Counted in the database (`rate_limit` table), so they hold across Vercel's many instances. |
| Client IP | Vercel replaces `X-Forwarded-For` with the real client IP, which is what Better Auth reads by default. Leave `AUTH_TRUSTED_PROXIES` and `AUTH_IP_HEADERS` unset. |

## 1. Create the database (Turso)

Install the CLI (`brew install tursodatabase/tap/turso`, or see turso.tech/docs; on Windows use WSL), then:

```bash
turso auth signup                       # or: turso auth login
turso db locations                      # find Mumbai's id in this list
turso db create wepaid --location <mumbai-id>
turso db show wepaid --url              # → libsql://wepaid-<you>.turso.io   = DATABASE_URL
turso db tokens create wepaid           # → a long token                     = DATABASE_AUTH_TOKEN
```

Keep the token secret: it has full access to the database.

## 2. Create the project (Vercel)

1. Push the repo to GitHub, then **Add New → Project** on vercel.com and import it. Vercel detects Next.js and picks up `vercel.json`; leave the build settings alone.
2. Before the first deploy, add the **Environment Variables** below. Tick **Production** for each (see [Preview deployments](#preview-deployments) before ticking Preview).

| Variable | Value |
|---|---|
| `DATABASE_URL` | the `libsql://…` URL from step 1 |
| `DATABASE_AUTH_TOKEN` | the token from step 1 |
| `BETTER_AUTH_SECRET` | 32+ random characters: `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | the address people will open, e.g. `https://wepaid.vercel.app` (scheme and host, no trailing slash) |
| `TRUSTED_ORIGINS` | *optional*: other addresses that serve the app, comma-separated (a custom domain while you move to it, browser-based mobile shells like `capacitor://localhost`) |

3. **Deploy.** The build log shows `✓ migrations applied to libsql://…` before `next build`. The first deploy creates every table.

Everything is ready when `https://<your-app>/api/health` answers and you can sign up.

### Moving an existing household across

The database is plain SQLite, so an existing local database can be uploaded as it is. Take a backup first, then check [Turso's import docs](https://docs.turso.tech) for the current command (`turso db import` / `turso db create --from-file`). After the import, deploy once so any newer migrations are applied.

## Custom domain

Add it under **Settings → Domains**, then set `BETTER_AUTH_URL` to it and redeploy. For a while, keep the `*.vercel.app` address in `TRUSTED_ORIGINS` so people who are signed in there can still use it.

## Preview deployments

Every pull request gets a preview deployment, and `vercel-build` **migrates whatever database that preview points at**. Do not give previews the production `DATABASE_URL`, or an unmerged branch could change the production schema. Either:

- create a second Turso database (`turso db create wepaid-preview`) and set its URL and token for **Preview** only, with a `BETTER_AUTH_URL` for the preview address; or
- turn previews off for the project.

With no `DATABASE_URL` at all, a preview falls back to a local SQLite file, which a Vercel function cannot keep, so it won't work.

## Day-to-day

- **Schema changes:** edit `src/infrastructure/db/schema.ts`, run `npm run db:generate`, and commit the SQL in `drizzle/`. The next deploy applies it before going live. Migrations must stay backward compatible for the minute or so both versions run: add columns and tables freely, but rename or drop in two deploys.
- **Migrating by hand:** `DATABASE_URL=libsql://… DATABASE_AUTH_TOKEN=… npm run db:migrate` from your machine does the same as the build step.
- **Backups:** Turso keeps point-in-time history on every plan (how far back depends on the plan). For your own copy: `turso db shell wepaid .dump > backup.sql`.
- **Logs:** Vercel → Project → Logs. Rate-limited sign-ins show up as `429` on `/api/auth/sign-in/email`.
