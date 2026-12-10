# BC3: API contract, auth, server actions, proxy/headers, fuzzing, errors, privacy, security, API client, versioning, pagination

Test users: bc3-1..10@hammer.local (bc3-1 owner of "BC3 Flat", bc3-2 member; the rest for sign-up edge cases). Scripts: /tmp/claude-0/s/578837205815/scratchpad/bc3/ (`api.sh` = curl with a bearer token). Server log read from /tmp/claude-0/s/578837205815/scratchpad/hammer/server.log.

### BC3-1: Security issue, reported privately
- **Severity:** high
- **Category:** security
- Details are withheld from this public repository; the owner has them in a private security report.

### BC3-2: Unsupported methods get an empty, header-less 405, not the JSON error; `methodNotAllowed` is never wired
- **Severity:** low
- **Category:** api-contract
- **Where:** `src/interface/http/handlers.ts:126-135` (`methodNotAllowed`, with a comment telling route files to export it), every route file under `src/app/api/v1/**/route.ts` (none exports it: `grep -rl methodNotAllowed src/app` → nothing); docs/api.md error table
- **Steps to reproduce:** `curl -s -i -X PUT http://localhost:3000/api/v1/expenses`; also `DELETE /api/v1/expenses`, `POST /api/v1/me`, `PUT /api/v1/me`, `-H 'Origin: http://localhost:8081'`.
- **Expected:** a JSON `{ error: { code: "method_not_allowed", … } }` (the helper exists and is unit-tested for exactly this), an `Allow` header, and CORS headers for trusted origins, like every other `/api/v1` error; and unknown paths and unknown methods behaving alike.
- **Actual:** `405 Method Not Allowed`, `Content-Length: 0`, no `Content-Type`, no `Allow`, no `Access-Control-Allow-Origin` even for a trusted Origin (so an Expo-web shell sees an opaque CORS failure, not a 405). Meanwhile an unknown path returns JSON 404 for every method. The 405 isn't in the docs' error table either. Related CORS gap: the proxy's own `400 invalid_url` (`curl -H 'Origin: http://localhost:8081' http://localhost:3000/api/v1/expenses/%E0%A4`) also carries no `Access-Control-Allow-Origin`, while 401/404/success responses do.
- **Evidence:** `PUT /api/v1/expenses: 405 size=0`, `POST /api/v1/me: 405 size=0`; `handlers.test.ts:67` tests `methodNotAllowed` in isolation, which hides that no route uses it.
- **Why it matters:** the API client's error mapping (`ApiClientError`) gets `code` undefined and the generic message; the contract says every failure is `{ error: { code, message } }`.
- **Suggested fix:** export `methodNotAllowed` under every missing verb in each route file (or generate route files with all five verbs), add `Allow`, document 405 `method_not_allowed`, and add a test that iterates the route files and checks every verb returns JSON.
- **Prior research:** new

### BC3-3: Bodies over 10 MB are silently cut at 10 MB by the proxy and answered as `400 invalid_json`; anything up to 10 MB is parsed whole
- **Severity:** low
- **Category:** api-contract, performance
- **Where:** `src/proxy.ts:36-41` (the matcher covers `/api/v1/:path*`, so Next.js buffers every body for the proxy), `next.config.ts` (no `experimental.proxyClientMaxBodySize`), `src/interface/http/handlers.ts:149-166` (`readJson`, no size check)
- **Steps to reproduce:**
  1. Build a valid expense body padded with a 40 MB extra field (`{"itemId":…,"amount":"1","date":"2026-12-01","pad":"zzzz…"}`).
  2. `curl -H "Authorization: Bearer $T" -H 'Content-Type: application/json' --data-binary @big.json http://localhost:3000/api/v1/expenses`
  3. Repeat with an 8 MB body (`participantMemberIds` = 200 000 copies of one id).
- **Expected:** a clear `413` (e.g. `payload_too_large`) at a size a money app needs (a few KB), documented in the error table.
- **Actual:** step 2 → `400 {"code":"invalid_json","message":"Request body must be JSON"}` (the JSON was valid; the server log says `Request body exceeded 10MB for /api/v1/expenses. Only the first 10MB will be available unless configured.`). Step 3 → `201`, the 8 MB body fully parsed and validated (0.17 s). On `/api/auth/*` (not behind the proxy) a 60 MB sign-in body is read whole and answered `400 PASSWORD_TOO_LONG`.
- **Evidence:** server.log lines "Request body exceeded 10MB for /api/v1/expenses…"; curl outputs above.
- **Why it matters:** a client that sends too much gets told its JSON is malformed (a misleading bug report); every request up to 10 MB (unauthenticated ones too, since the body is buffered before the session check) costs the server memory and parse time.
- **Suggested fix:** set `experimental.proxyClientMaxBodySize` low (e.g. `64kb`) or check `Content-Length` in `readJson` and throw `413 payload_too_large`; cap arrays (`participantMemberIds`, `participants`) and id strings in the zod schemas.
- **Prior research:** new

### BC3-4: Names and text fields accept invisible, bidi-override and NUL characters; NUL silently truncates what the API returns
- **Severity:** low
- **Category:** security (spoofing), data-integrity
- **Where:** `packages/core/src/application/validation.ts` (`personName`, `optionalText`, `itemInput.name/emoji`, `groupInput`, `categoryInput`: `.trim().min(1).max(n)` only), `src/infrastructure/auth/account-rules.ts` (same schema for account names)
- **Steps to reproduce:** (fuzzer: /tmp/claude-0/s/578837205815/scratchpad/bc3/fuzz.mjs, results `fuzz.out`)
  1. `POST /api/auth/sign-up/email {"name":"​​","email":"bc3-7@hammer.local",…}` → 200; `{"name":"‮evil",…}` → 200.
  2. `PATCH /api/v1/household/members/me {"displayName":"​","color":"#2a78d6"}` → 200 (same for household, item, group and category names).
  3. `POST /api/v1/items {"name":"Fz","emoji":"5",…}` → 201 (emoji may be any ≤8 chars: a digit, RTL override, ZWSP).
  4. `POST /api/v1/expenses {…,"note":"before\u0000after the nul"}` → 201, the response and every later GET say `note: "before"`, while the row holds all 20 bytes (`hex(note)` = `6265666F726500616674…`).
  5. A password of eight U+200B characters is accepted (`At least 8 characters, not counting spaces` only strips `\s`).
- **Expected:** names have at least one visible character; bidi controls and C0 controls are refused or stripped in every free-text field; what is stored is what is returned.
- **Actual:** a member can be called "" (blank on the People list, the who-paid chart and friend requests: `GET /api/v1/household/members` shows `"displayName":"​"`), or "‮evil" which renders reversed and can make a name read like someone else's; NUL hides the rest of a note from every client.
- **Why it matters:** attribution in a trust-based ledger relies on telling people apart (see C13-6 for the duplicate-name variant); invisible names look like a bug; truncated notes are silent data loss.
- **Suggested fix:** one shared `visibleText` refinement in validation.ts: strip `\p{Cc}` and `\p{Cf}` bidi/zero-width controls (`[\u0000-\u001f\u007f​-‏‪-‮⁠-⁩﻿]`), then require `\S` after stripping; check `emoji` with `\p{Extended_Pictographic}`; reuse it in account-rules.
- **Prior research:** extends C13-6 (same-name impersonation); new otherwise.

### BC3-5: Offset paging repeats (or skips) rows when someone adds or deletes an expense between pages; the mobile list shows duplicates
- **Severity:** low
- **Category:** api-contract, correctness
- **Where:** `src/interface/http/controllers/expenses.ts:6-21` (`limit`/`offset`), same pattern in personal, shared and settlements lists; consumer `apps/mobile/src/lib/queries.ts:26-32` (`getNextPageParam: pages.length * EXPENSE_PAGE`) and `apps/mobile/src/app/(tabs)/expenses.tsx:30,43` (`pages.flatMap`, `keyExtractor={(e) => e.id}`)
- **Steps to reproduce:** in BC3 Flat (4 expenses):
  1. bc3-1: `GET /api/v1/expenses?limit=3&offset=0` → `dc5ac47a, 710fa607, 749bafdb`.
  2. bc3-2 adds an expense dated today.
  3. bc3-1: `GET /api/v1/expenses?limit=3&offset=3` → `749bafdb, 5cb35b1f, 115711f5` — `749bafdb` again.
- **Expected:** "load more" continues where page 1 ended (keyset/cursor: `?before=<date>,<createdAt>,<id>`), and the order has a unique tie-breaker.
- **Actual:** a housemate adding an expense while you scroll shows one row twice in the app (two list rows with the same React key); a delete skips one. Ordering is `date desc, createdAt desc` with no `id` tie-breaker (the demo household has 13 groups of rows with identical `(date, createdAt)`; paging over them happened to be stable in my run, but SQLite does not promise it).
- **Evidence:** commands above; `drizzle-expenses.ts:32`, `drizzle-personal.ts:105`, `drizzle-friends.ts:258,318`.
- **Why it matters:** the mobile app is the main API consumer and the household adds expenses concurrently by design.
- **Suggested fix:** add `id` as the last `orderBy` key everywhere; add an optional cursor parameter (additive, allowed in v1) and use it in the app, or at least de-duplicate by id in `expenses.tsx`.
- **Prior research:** new

### BC3-6: Label matching is ASCII-only: "Café" and "CAFÉ" become two labels, and the breakdown counts rows the `?label=` filter cannot find
- **Severity:** low
- **Category:** correctness, api-contract
- **Where:** `src/infrastructure/repositories/drizzle-expenses.ts:20` and `:165` (`lower(label) = lower(?)`; SQLite's `lower()` and `LIKE` fold ASCII only), `src/infrastructure/repositories/like.ts:5-7`; docs/api.md "Labels" ("matched without regard to case")
- **Steps to reproduce:** in an item, `POST /api/v1/expenses` with `label: "Café"`, then `"CAFÉ"`, then `"cafe"`.
- **Expected:** "CAFÉ" is saved as "Café" (like "groceries" → "Groceries"); `?label=café` returns both; one suggestion.
- **Actual:** saved as `Café`, `CAFÉ`, `cafe`; `GET /api/v1/labels` → `all: ["CAFÉ","cafe"]` (the "Café" spelling is gone from suggestions); `GET /api/v1/expenses?label=café` → only the `Café` row; `GET /api/v1/items/:id/summary` → `labels: [("Café", 2), ("cafe", 1)]`, i.e. the breakdown groups the two case variants that the filter and `?q=café` can't match, so a tap on "Café · 2" lists 1 expense.
- **Why it matters:** EUR/GBP households (supported currencies) type accented labels; their breakdowns and filters disagree.
- **Suggested fix:** store a `label_key` (`label.normalize("NFKC").toLocaleLowerCase()`) computed in the use case and match/group on it; or register a Unicode-aware `lower` (libsql has no ICU by default).
- **Prior research:** new

### BC3-7: Security issue, reported privately
- **Severity:** medium
- **Category:** security
- Details are withheld from this public repository; the owner has them in a private security report.

### BC3-8: A year-long session can't be seen or ended from the app; docs omit the revoke endpoints that do exist
- **Severity:** low
- **Category:** security (session management), docs
- **Where:** `src/ui/web/screens/app/profile.tsx` / `src/ui/web/components/profile/account-forms.tsx:73` (the only "other devices" control is a password change with `revokeOtherSessions: true`); `packages/core/src/api/client.ts` `auth` (no list/revoke); docs/api.md:52-55
- **Steps to reproduce:**
  1. Sign in as bc3-3 from curl twice; `GET /api/auth/list-sessions` → both sessions with `ipAddress`, `userAgent` and the raw `token`.
  2. `POST /api/auth/revoke-other-sessions {}` → `200 {"status":true}`, the other session now gets 401.
  3. Look for this on /profile or /account (web) or in the mobile app: there is none.
- **Expected:** with sessions that last a year and renew on use (better-auth.ts:53-60), a "Signed-in devices" list with "Sign out other devices" that doesn't require inventing a new password; docs that list every way a session ends.
- **Actual:** the only way to drop a lost phone's session is to change the password. docs/api.md says "Only sign-out, a password change with `revokeOtherSessions`, or a year unused ends it", but `revoke-session`, `revoke-sessions` and `revoke-other-sessions` work too, and `list-sessions` returns raw tokens.
- **Why it matters:** a lost or sold phone stays signed in to the household's money for up to a year.
- **Suggested fix:** a sessions card on /profile (list-sessions without the token, revoke one, revoke others) and `api.auth.sessions()/revokeOthers()` in the client; update the docs sentence.
- **Prior research:** new

### BC3-9: The `.env.example` placeholder secret passes every check, so a copied-but-unedited config boots with a public secret
- **Severity:** low
- **Category:** security (secret defaults), ops
- **Where:** `.env.example:10` (`BETTER_AUTH_SECRET=change-me-to-a-long-random-string`), `docker-compose.yml:8` (only checks the variable is set), `scripts/migrate.ts:14` (only checks it is non-empty, and only on Vercel); Better Auth `validateSecret` refuses only its own built-in default
- **Steps to reproduce:**
  1. `node -e 's="change-me-to-a-long-random-string";u=new Set(s).size;console.log(s.length,Math.log2(u**s.length))'` → `33 128.9`: ≥32 chars and above Better Auth's 120-bit "low entropy" warning, so not even a warning is logged.
  2. Follow README "cp .env.example .env" and skip the edit: the app starts normally.
- **Expected:** the server refuses to start (or `npm run vercel-build`/Docker refuses) with the placeholder, the same way Better Auth refuses its own default in production.
- **Actual:** accepted silently. The secret is what makes `bearer({ requireSignature: true })` meaningful ("a raw token from the session table (a backup, a leaked copy) is not a credential", better-auth.ts:99-101): with a known secret, any raw token (a DB backup, `GET /api/auth/list-sessions` output, see BC3-8) can be signed into a working bearer/cookie.
- **Suggested fix:** in `better-auth.ts` (or instrumentation), throw when `BETTER_AUTH_SECRET` is missing, shorter than 32, or equals the `.env.example` value; change `.env.example` to an empty value with the generate command beside it.
- **Prior research:** new

### BC3-10: Security issue, reported privately
- **Severity:** low
- **Category:** security
- Details are withheld from this public repository; the owner has them in a private security report.

### BC3-11: Self-hosted builds advertise `http://localhost:3000/opengraph-image` in link previews
- **Severity:** low
- **Category:** correctness (metadata), ops
- **Where:** `src/app/layout.tsx` / `src/ui/web/screens/landing.tsx:10` (`openGraph` without `metadataBase`); server log at boot: "metadataBase property in metadata export is not set … using "http://localhost:3000""
- **Steps to reproduce:** `curl -s -H 'Host: wepaid.example.com' http://localhost:3000/ | grep og:image`
- **Expected:** the image URL on the site's own origin (BETTER_AUTH_URL already names it).
- **Actual:** `<meta property="og:image" content="http://localhost:3000/opengraph-image?16dca38e871a3da9"/>` whatever the host. On Vercel Next falls back to the deployment URL, but on Docker / `next start` (docs/deploy.md's other targets) an invite link shared in WhatsApp shows no image.
- **Suggested fix:** `metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000")` in the root layout's metadata.
- **Prior research:** new

### BC3-12: PATCH means "replace" on most endpoints: leaving out an optional field silently clears it (changing the personal currency wipes the monthly budget)
- **Severity:** low
- **Category:** api-contract, data-integrity
- **Where:** `PATCH /api/v1/me/profile` (`packages/core/src/application/use-cases/personal.ts:183`, `monthlyBudgetMinor: parseOptionalAmountOrThrow(data.monthlyBudget, …)`), `PATCH /api/v1/me/categories/:id`, `PATCH /api/v1/expenses/:id` (label, note), `PATCH /api/v1/shared/:id`; client `packages/core/src/api/client.ts` (`updateBudget`, `categories.update`, `expenses.update` take the full input type)
- **Steps to reproduce:**
  1. `PATCH /api/v1/me/profile {"currency":"INR","monthlyBudget":"5000"}` → `monthlyBudgetMinor: 500000`.
  2. `PATCH /api/v1/me/profile {"currency":"INR"}` → `monthlyBudgetMinor: null`.
  3. Category with a ₹300 budget: `PATCH …/me/categories/:id {"name":"Food","emoji":"🍔"}` → `monthlyBudgetMinor: null`.
  4. Expense with `label:"Keep", note:"keepnote"`: `PATCH /api/v1/expenses/:id` with item, payer, amount, date only → `label: null, note: null`.
- **Expected:** one PATCH rule across the API. docs/api.md documents `monthlyBudget?` as optional on PATCH /me/profile, PATCH /items is explicitly partial ("fields you leave out keep their value"), PATCH /household keeps `timeZone` when left out, and PATCH /expenses keeps `participantMemberIds` when left out — so a client author reasonably expects omitted optional fields to be kept everywhere.
- **Actual:** omitted optional fields are written as null on profile, categories, expenses (label/note) and shared expenses; required fields must all be re-sent (`PATCH …/categories/:id {"name":"Food2"}` → 400 emoji required).
- **Why it matters:** a mobile "change currency" screen or a "rename category" call built from the docs erases budgets and notes without an error.
- **Suggested fix:** either make these PATCHes partial (zod `.partial()` merged over the stored row, as items do) — an additive change allowed in v1 — or document per endpoint that the body is a full replacement and `null`/omitted clears.
- **Prior research:** new

### BC3-13: API client types don't match some responses (`groups.create/update` have no `members`, `updateName` returns `{status}`), and path ids are not encoded
- **Severity:** low
- **Category:** api-contract (client types), test-gap
- **Where:** `packages/core/src/api/client.ts` — `groups.create/update` typed `ApiGroup` (`Serialized<FriendGroup> & { members: ApiParticipant[] }`, types.ts), `auth.updateName` typed `{ user: ApiUser }`; every `` `/api/v1/…/${id}` `` path
- **Steps to reproduce:**
  1. `POST /api/v1/groups {"name":"G","emoji":"🍕","currency":"INR","memberIds":[U2]}` → `{"data":{"id","name","emoji","currency","createdByUserId","createdAt"}}` — no `members`; `PATCH /api/v1/groups/:id` likewise. Only `GET /api/v1/groups` adds `members`.
  2. `POST /api/auth/update-user {"name":"BC3 Four"}` → `200 {"status":true}`, while the client promises `{ user }`.
  3. Group members in `GET /api/v1/groups` come back with `viaHousehold: false` and a hash colour (`colorFor(userId)`, drizzle-friends.ts:416-433) even for a household-mate, whom `/friends/participants` lists as `viaHousehold: true` with their member colour (`#eb6834` vs `#e34948` for bc3-2).
- **Expected:** the declared types are what arrives (the app trusts them: `group.members.map(…)` after create would throw), and one person has one colour across the friends views.
- **Actual:** see above; the mobile contract test (src/integration/mobile-client.test.ts) only drives the endpoints the app uses today, so groups and updateName are unchecked. Ids are interpolated raw (`/api/v1/friends/${userId}`), so an id with `/`, `?` or `#` would hit another route; ids come from the server today, so this is hardening only.
- **Suggested fix:** return the joined group (with members) from create/update (additive), or type them `ApiGroupRow`; type `updateName` as `{ status: boolean }`; `encodeURIComponent(id)` in client paths; extend the contract test with one call per client method (types checked with `expectTypeOf` on real responses).
- **Prior research:** new

### BC3-14: A non-integer or huge `?page=` on /expenses and /me/expenses crashes the page (SQLITE_MISMATCH); use cases don't validate limit/offset
- **Severity:** low
- **Category:** correctness, error-handling
- **Where:** `src/ui/web/screens/app/expenses.tsx:26,41` (`Math.max(1, Number(sp.page) || 1)` then `offset: (page - 1) * PAGE`), same in `src/ui/web/screens/app/me-expenses.tsx`; `packages/core/src/application/use-cases/expenses.ts` `checkFilters` and personal.ts `checkFilters` validate `month` only
- **Steps to reproduce:** signed in as a member, open `/expenses?page=1.01`, `/expenses?page=99999999999999999999` or `/me/expenses?page=1.01`.
- **Expected:** page 1 (or the last page), like `?page=abc` and `?page=-1` already do.
- **Actual:** the "Something went wrong · Reference 4225593420 · Try again" error page (HTTP 200), and the server logs a full `Failed query … params: …,101,1.0000000000000009` / `1e+22` with `LibsqlError: SQLITE_MISMATCH: datatype mismatch` stack. `/api/v1` is safe (zod `.int()` and ≤ MAX_SAFE_INTEGER), but the use cases accept any number from any transport.
- **Evidence:** server.log after each request (36 new lines for `page=1.01`); screenshots /tmp/claude-0/s/578837205815/scratchpad/hammer/shots/BC3/page-4.png, page-5.png.
- **Why it matters:** a mangled link shows an error page instead of the list; every such hit is a logged stack with SQL.
- **Suggested fix:** `Math.floor` and clamp `page` (e.g. to 1…10 000) in the screens; validate `limit`/`offset` as safe non-negative integers in the use cases' `checkFilters` so no transport can pass a float.
- **Prior research:** new

### BC3-15: Unknown or deleted friend, group and shared-expense links show "Something went wrong" (HTTP 200) instead of Not found, and log a stack each time
- **Severity:** low
- **Category:** error-handling, state
- **Where:** `src/ui/web/screens/app/friend-detail.tsx`, `friend-group-detail.tsx`, `friend-expense-detail.tsx` (no `.catch(() => null)` + `notFound()` as `item-detail.tsx:25-26,37-38` does); no `error.tsx` for `src/app/(auth)` or `src/app/onboarding`, and no `src/app/global-error.tsx`
- **Steps to reproduce:** signed in, open `/friends/nope`, `/friends/groups/nope`, `/friends/expenses/nope` (or a shared expense another participant has since deleted, or a group you were removed from).
- **Expected:** the app's "Page not found" (as `/items/nope` shows) and a 404 status.
- **Actual:** the (app) error boundary: "Something went wrong · Reference 1962968596 · Try again" ("Try again" fails the same way). The server logs `⨯ b [ApiError]: Friend not found … status: 404, code: 'not_found'` with a stack for every hit. All of these, and `/items/nope`, answer HTTP 200 (the not-found UI is streamed after `loading.tsx` has committed a 200), so crawlers and monitors can't tell.
- **Evidence:** Playwright run /tmp/claude-0/s/578837205815/scratchpad/bc3/pw/errs.cjs: `200 /friends/nope | Something went wrong Reference 1962968596 Try again`, same for groups and shared expenses; `200 /items/nope | Page not found`.
- **Why it matters:** a link from a chat ("see the dinner split") to a deleted expense looks like an app crash; the log fills with expected 404s, hiding real errors.
- **Suggested fix:** catch `ApiError` with `status === 404` in those screens (and their `generateMetadata`) and call `notFound()`; better, a shared `getOrNotFound()` helper; add `global-error.tsx` and an error boundary for the auth/onboarding segments.
- **Prior research:** new

### BC3-16: Security issue, reported privately
- **Severity:** medium
- **Category:** security
- Details are withheld from this public repository; the owner has them in a private security report.

### BC3-17: No account deletion or data export (privacy gap still open)
- **Severity:** low
- **Category:** privacy
- **Where:** no UI or endpoint: `POST /api/auth/delete-user` → 404 (disabled), no export route; docs/product-review.md lists "CSV export" and "account deletion (needs anonymisation because of `restrict` FKs)" as missing
- **Steps to reproduce:** look on /profile, /account and in docs/api.md for delete or export; `curl -X POST …/api/auth/delete-user` with a bearer → 404.
- **Expected:** a user can get their data out and close their account (a former housemate or a friend who stops using the app), with household history anonymised rather than deleted.
- **Actual:** neither exists; a former member's name stays on every household's history and friends' ledgers with no way to remove the account, and the session table keeps IP and user agent per session (`list-sessions`).
- **Why it matters:** basic data rights (GDPR/DPDP-style requests) can only be handled by hand in the database.
- **Suggested fix:** as planned in product-review.md: export-all JSON/CSV route handlers, and deletion that anonymises the user row ("Former member") and drops personal_* rows.
- **Prior research:** docs/product-review.md §"Missing — table stakes" and the roadmap (still open)

## Checked and found sound (no finding)
- **Unknown routes:** every method on an unknown `/api/v1/...` path → JSON 404 `not_found` with CORS; `invalid_url` JSON 400 for broken percent-encoding.
- **415 / JSON:** non-JSON content types with a body → 415; `null`, `[]`, `"x"`, `5`, BOM-prefixed and trailing-comma bodies → 400 `validation_error`/`invalid_json`; 5 000-deep nested arrays → 400, no crash; `__proto__`/`constructor` keys are ignored (zod strips unknown keys), never polluting.
- **Fuzzing (862 requests over 13 write endpoints, `fuzz.mjs`):** no 500s. Numbers-as-strings for amounts are accepted ("5"), numbers are rejected for strings, `null`/arrays/objects rejected where a string is expected; duplicate `participantMemberIds` are de-duplicated; duplicate shared-expense participants → 400 "Listed twice"; 300 000-element id arrays are rejected in ~0.2 s.
- **Query validation:** `limit` 1–500, `offset` ≤ MAX_SAFE_INTEGER (huge values → 400, not SQL errors), bad `month`/`range` → 400, `?q=` escapes `%`, `_`, `\` correctly; foreign ids in filters → `[]`.
- **X-Has-More:** correct on all four paged lists; full traversal at limits 1/3/7/10 matched the unpaged order exactly (no dupes, no gaps) with no concurrent writes.
- **CORS:** trusted origin gets ACAO + credentials on 2xx/4xx and on /api/auth (success and error), preflights 204; untrusted and `null` origins get none.
- **Auth:** email is lower-cased on sign-up and sign-in; non-ASCII/homoglyph emails and padded emails are rejected; duplicate (case-variant) email → 422; sign-in timing for unknown vs existing email is indistinguishable (~80 ms both); mass-assignment on sign-up (`emailVerified`, `id`, `createdAt`) ignored; `change-email` disabled; `request-password-reset` refuses foreign `redirectTo`; change-password with `revokeOtherSessions` kills the old and other tokens and returns a new `set-auth-token` that works; renewal: a bearer `/api/v1/me` call on a session last updated 2 days ago pushes `expires_at` to +365 days. Cookie: `HttpOnly; SameSite=Lax; Path=/`, 1-year Max-Age (no `Secure` on http://localhost, as expected).
- **CSRF on /api/auth with a cookie:** foreign `Origin` → 403 INVALID_ORIGIN, `Origin: null` or `Sec-Fetch-Site: cross-site` without Origin → 403, `text/plain` and form-encoded bodies → 415.
- **`?next=`:** `//x`, `/%2F%2Fx`, `/%5Cx`, `https://x`, CRLF, tab are refused (see BC3-1, reported privately). The `?item=` → `redirectTo` path on /expenses/new stays same-origin (`/items/../../\evil.example` lands on `http://localhost:3000/evil.example`, a 404).
- **XSS:** no `dangerouslySetInnerHTML` in src; item names in `<title>`/metadata are escaped by React; member colours are regex-checked (`#rrggbb`) on the only write path.
- **API versioning:** the mobile app uses 15 client methods (`apps/mobile/src`); all are exercised by `src/integration/mobile-client.test.ts`. No breaking change to controllers or the client since the mobile release (5c35bd0); later commits (bca604d, 8794ec3, 78b0aca) are additive (`timeZone` on the personal summary) or auth-config only.
- **API client:** builds URLs without `URL`/`URLSearchParams`, `credentials: "omit"`, maps both error shapes, captures refreshed `set-auth-token`, network failures → status 0.
