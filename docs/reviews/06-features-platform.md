# Feature ideation — platform, growth, data-entry friction

Grounding: manifest has one shortcut, no share_target, only SVG + 180px icons (Chrome Android wants 192/512 maskable PNG). No service worker. expenses.id is a text UUID → client-supplied ids fit without migration. paidBy/createdBy → members are onDelete restrict → deleting a user FAILS; account deletion needs anonymisation. No source/externalRef for import dedupe. No activity table. getMembership() findFirst = single-household assumption in exactly one place. auth.ts has no explicit rateLimit (Better Auth default is in-memory — useless on Vercel); signup is open to anyone with the URL. Server actions are awkward to replay from a SW — a route handler is the right sync endpoint. Next 16: Turbopack default (Serwist's withSerwist is webpack — verify or hand-write sw.js); middleware→proxy.ts; after() exists; instrumentation.ts register() for in-process scheduler (Docker only).

## Top 12 (ranked)
1. Offline-first "add expense" outbox — SW precaching shell; IndexedDB outbox (idb-keyval) with client UUID; flusher on online/app-open POSTs to app/api/sync (reuse zod + validateRefs, ON CONFLICT(id) DO NOTHING). Create-only offline. L (M create-only).
2. Natural-language quick entry with Hinglish — "petrol 1500 car", "sabzi 240"; pure client parser src/lib/quick-parse.ts (unit-tested): first numeric token → amount; rest matched to item names/emoji + synonym table + past labels; pre-fills existing form. No network. S–M.
3. PWA share_target (text) + installability fixes — share bank SMS/UPI notification text into /share; regex for "Rs.1500.00 debited … to VPA"; hand off to #2. Add 192/512 maskable PNG icons. Image OCR deferred (Tesseract 3–4 MB). S–M.
4. Export: CSV (filters), export-all JSON per household/personal, print-styled /statements/YYYY-MM page → PDF via window.print. Owner/member scoped; excludes auth tables. S.
5. Backups — nightly `VACUUM INTO /data/backups/…` from instrumentation.ts scheduler, retention 14, "Download backup" for owners, optional Litestream sidecar. Backups carry password hashes → chmod 600. S–M.
6. Activity feed / audit log → notifications — `activity` table written in same transaction; /activity page; opt-in Web Push (web-push + VAPID + push_subscriptions) sent via after(); personal budget 80/100% alerts. M.
7. Public-deployment hardening — Better Auth rateLimit storage:"database" + customRules (sign-in 5/60s); ALLOW_SIGNUPS=false → signup requires a valid invite code; proxy.ts security headers. S. SHIP BEFORE ANYONE PUBLISHES A URL.
8. Account deletion (DPDP/GDPR) — Better Auth deleteUser + beforeDelete: refuse if owner without handover; anonymise displayName → "Former member", set leftAt, keep expenses; cascade personal_* + auth rows. Pair with JSON export. S–M (restrict FKs are the trap).
9. Telegram bot entry (long-polling, no inbound URL; from instrumentation.ts, Docker only) → parser #2 → confirm with inline buttons. M.
10. Multi-household per account — activeHouseholdId cookie + switcher; change getMembership. M.
11. Passkeys (add, don't replace) — @better-auth/passkey; needs HTTPS (Tailscale cert ok). M.
12. CSV import (bank statement, Splitwise export) — column mapping, importHash dedupe; splits dropped. M–L.

## First three
1. #2 NL quick entry 2. #3 share_target + icons 3. #1 offline create-only outbox. (#7 hardening is a half-day; do it first if any URL is public.)

## Rejected
WhatsApp bot (Meta Business API impossible for self-hosters); Google Sheets sync (second source of truth); home-screen widgets (no PWA API) / cloud-LLM categorisation (local suggestions exist).

## Conflicts with "your data in one SQLite file"
Vercel+Turso (label as trade-off; prefer Coolify/Umbrel/Fly-with-volume templates); Sheets sync; cloud OCR/LLM; Web Speech voice; Web Push metadata via FCM/APNs; Telegram; Litestream to S3 (fine if encrypted). No email-based features without adding SMTP.
