# Deploying to Vercel + Turso

The hosted setup: the Next.js app on **Vercel**, the database on **Turso** (hosted libSQL, SQLite-compatible). Both free tiers are enough for a household or a few, and both run in Mumbai, so a request from India stays in India.

Self-hosting (a home machine, Tailscale or Docker) is in the [README](../README.md#letting-the-household-in) and needs none of this.

## What is already set up in the repo

| Concern | How it is handled |
|---|---|
| Builds come from GitHub | Vercel builds the commit on GitHub, so only committed files are used. `.vercelignore` is an allowlist too, so even a `vercel deploy` from a laptop never uploads `.env`, `data/` or `*.local.md`. |
| Only `master` deploys | `vercel.json` → `git.deploymentEnabled`: other branches build nothing. A branch would otherwise build without the production settings. |
| Region | `vercel.json` pins the functions to `bom1` (Mumbai), next to the database. |
| Migrations | `npm run vercel-build` = `npm run db:migrate && next build`. The migrations run **once per deploy**, before the new version goes live; at runtime they are skipped on Vercel (`src/instrumentation.ts`). |
| A missing setting stops the deploy | The migrate step checks the settings first and fails the build with a message naming what is missing (`scripts/migrate.ts`), so a half-configured site never goes live. |
| The site's own address | `BETTER_AUTH_URL` is optional on Vercel: it defaults to the project's production domain (`VERCEL_PROJECT_PRODUCTION_URL`: your custom domain once added, else `<project>.vercel.app`). |
| "Today" and months | Each household has its own time zone, so Vercel's UTC clock does not matter. |
| Sign-in rate limits | Counted in the database (`rate_limit` table), so they hold across Vercel's many instances. |
| Security headers | `next.config.ts` sends them with every response the app produces (malformed URLs are answered by `src/proxy.ts`, so they get them too): the app can't be framed by another site (CSP `frame-ancestors 'none'`, `X-Frame-Options`), plus `nosniff`, a `Referrer-Policy` and no `X-Powered-By`. Vercel adds HSTS itself. |
| Client IP | Vercel replaces `X-Forwarded-For` with the real client IP, which is what Better Auth reads. Leave `AUTH_TRUSTED_PROXIES` and `AUTH_IP_HEADERS` unset. |

## 1. Create the database (Turso)

Done in the browser. The Turso CLI needs WSL on Windows, so the dashboard is simpler.

1. Go to **turso.tech**, sign up (signing in with GitHub is quickest) and choose the free plan.
2. **Create a database:** name it `wepaid`, and pick the **Mumbai** location (AWS `ap-south-1`) when asked.
3. On the database's page, copy its **URL**: `libsql://wepaid-<you>.turso.io`. That is `DATABASE_URL`.
4. **Create a token** for the database (read and write; no expiry is fine) and copy it. That is `DATABASE_AUTH_TOKEN`. Keep it secret: it has full access to the database. Paste it straight into Vercel (step 2), not into chats or files that get committed.

## 2. Create the project (Vercel)

1. Go to **vercel.com** and sign up with GitHub.
2. **Add New → Project**, import the `WePaid` repository, and name the project `wepaid`. The site then becomes `https://wepaid.vercel.app` if that name is free. Vercel detects Next.js and reads `vercel.json`; leave the build settings alone.
3. Open **Environment Variables** and add these three for **Production**:

| Variable | Value |
|---|---|
| `DATABASE_URL` | the `libsql://…` URL from step 1 |
| `DATABASE_AUTH_TOKEN` | the token from step 1 |
| `BETTER_AUTH_SECRET` | 32+ random characters, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |

   Optional, only if needed:
   - `BETTER_AUTH_URL`: only to override the automatic address.
   - `TRUSTED_ORIGINS`: browser-based shells, comma-separated (e.g. `capacitor://localhost`).

4. **Deploy.** The build log shows `✓ migrations applied to libsql://…` before `next build`. The first deploy creates every table.

It is live when `https://<your-app>/api/health` answers and you can sign up. The database starts empty: sign up and create your household there. The demo accounts (`npm run db:seed`) refuse to run against a remote database or in production, because their password is public.

From then on, **every push to `master` deploys by itself.**

## Custom domain

Add it under **Settings → Domains** and redeploy: the address follows automatically, unless you set `BETTER_AUTH_URL` by hand. People signed in on the old `*.vercel.app` address sign in once more on the new one.

## Day-to-day

- **Schema changes:** edit `src/infrastructure/db/schema.ts`, run `npm run db:generate`, and commit the SQL in `drizzle/`. The next deploy applies it before going live. Migrations must stay backward compatible for the minute or so that both versions run: add columns and tables freely, but rename or drop in two deploys.
- **Migrating by hand:** `DATABASE_URL=libsql://… DATABASE_AUTH_TOKEN=… npm run db:migrate` from your machine does the same as the build step.
- **Backups:** Turso keeps point-in-time history (how far back depends on the plan). The dashboard can also export the database.
- **Logs:** Vercel → Project → Logs. Rate-limited sign-ins show up as `429` on `/api/auth/sign-in/email`.
- **Preview deployments** are off (only `master` deploys). To turn them on, give them a **separate** Turso database for the Preview environment. `vercel-build` migrates whatever database a build points at, so an unmerged branch must never see production's.
