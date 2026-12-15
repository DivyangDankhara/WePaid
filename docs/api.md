# WePaid HTTP API (v1)

*For native Android/iOS apps, scripts, and any client that isn't the built-in web UI. Base path: `/api/v1`. Auth routes are under `/api/auth` (Better Auth).*

## Conventions

- **Base URL**: wherever the server runs, e.g. `https://wepaid.example.com`.
- **Auth**: send `Authorization: Bearer <token>` on every `/api/v1` request. Get the token from the `set-auth-token` response header of sign-in (below). Web browsers may use the session cookie instead.
- **Bodies**: JSON. Send `Content-Type: application/json`.
- **Success**: `2xx` with `{ "data": … }` (or `204` with no body for deletes/leave).
- **Errors**: `{ "error": { "code", "message", "fieldErrors"? } }`

  | status | code | meaning |
  |---|---|---|
  | 400 | `validation_error` | bad input; `fieldErrors` maps field → messages |
  | 400 | `invalid_json` | body wasn't JSON |
  | 400 | `invalid_url` | the path's percent-encoding is broken (e.g. `%E0%A4` on its own) |
  | 401 | `unauthenticated` | missing/invalid token or session |
  | 403 | `no_household` | endpoint needs a household; join or create one first |
  | 403 | `forbidden` | owner-only action; or a write authenticated by the session **cookie** whose `Origin` is neither this site nor a `TRUSTED_ORIGINS` entry (bearer clients are never affected) |
  | 404 | `not_found` | not yours or doesn't exist (same response either way) |
  | 405 | `method_not_allowed` | the path exists but not with this method |
  | 409 | `conflict` | e.g. already in a household, item has expenses |
  | 413 | `payload_too_large` | a JSON body over 64 KB |
  | 404 | `not_found` | also returned for any unknown `/api/v1` path, for every method |
  | 415 | `unsupported_media_type` | a request body that isn't `application/json` (an empty body needs no content type) |
  | 429 | `rate_limited` | too many attempts; wait `X-Retry-After` seconds. Sign-in: `/api/auth/*` answers in Better Auth's shape, and the client reports it as `rate_limited`. `/api/v1`: more than 10 wrong invite codes in 15 minutes on `POST /household/join`; more than 30 friend requests by email an hour, or asking again within 30 days of being declined, on `POST /friends` |
  | 500 | `internal` | the server failed; nothing about the request was wrong. Safe to retry a read. |

- **Money**: always integer *minor units* (`amountMinor` = paise/cents) in responses. Inputs take a human string, parsed strictly in the ledger's currency:
  - plain digits with one `.` decimal (`"1500"`, `"1500.50"`);
  - Indian or western comma grouping (`"1,50,000"`, `"150,000.50"`);
  - a decimal comma (`"12,50"` = 12.50). This is unambiguous because grouping commas are always followed by exactly three digits.

  One mark of the ledger's own currency before or after the number is fine (`"₹1,500"`; `$` for any dollar currency); another currency's mark is a `validation_error` (`"€12"` on an INR expense is not ₹12). Euros may also be written the way the app shows them (`"1.234,56"`, `"45.000"`). Anything else is a `validation_error` and is never silently reinterpreted: `"1e3"`, `"12abc34"`, `"10/2"`, or more decimals than the currency has. The maximum is **1e11 minor units** (₹100 crore / $1bn / ¥100bn). For optional money (budgets, purchase prices), send blank or `null` for "none"; `"0"` is rejected. Never send floats.
- **Dates**: `YYYY-MM-DD` strings.
  - Expense, personal-expense, shared-expense and settlement dates must fall between `2000-01-01` and tomorrow on the server's calendar; the extra day absorbs time zones.
  - Item purchase dates can go back to `1950-01-01`.
  - Months are `YYYY-MM`. A `?month=` that isn't a real month (`2026-13`) returns 400.
  - Timestamps (`createdAt` etc.) are ISO 8601.
- **Pagination**: list endpoints take `limit` (≤500, default 100) and `offset`; the response header `X-Has-More: 1|0` says whether another page exists.
- **CORS**: only needed for browser-based shells (Capacitor, Expo web). Add their origin to `TRUSTED_ORIGINS`; then both `/api/v1` and `/api/auth` answer preflights and expose `set-auth-token`, `X-Has-More` and `X-Retry-After` to the page. Native and script clients (no `Origin` header) need nothing.
- **Reference data**: `GET /api/v1/meta` (no auth) returns currencies, suggested time zones (`[{ id, label }]`), item categories with starter labels, emoji sets, member colours, default personal categories.

## Authentication (Better Auth, `/api/auth`)

```http
POST /api/auth/sign-up/email      { "name", "email", "password" }        → 200, set-auth-token header
POST /api/auth/sign-in/email      { "email", "password" }                → 200, set-auth-token header
GET  /api/auth/get-session        Authorization: Bearer …                → { session, user } or null
POST /api/auth/sign-out           Authorization: Bearer …
POST /api/auth/change-password    { "currentPassword", "newPassword", "revokeOtherSessions": true }
POST /api/auth/update-user        { "name", "image"? }   (image: null or an https:// URL, at most 2,048 characters)
GET  /api/auth/list-sessions      Authorization: Bearer …                → [{ id, token, userAgent, createdAt, updatedAt, expiresAt }]
POST /api/auth/revoke-session     { "token" }                            (sign one device out)
POST /api/auth/revoke-other-sessions                                     (sign out everywhere but here)
```

Store the token securely (Keychain / EncryptedSharedPreferences). A session lasts a year and starts a fresh year once a day of use (any authenticated request renews it in the database; `GET /api/auth/get-session` also re-issues the web cookie). Only sign-out, revoking it (`revoke-session`, `revoke-other-sessions`, or Your profile → "Where you're signed in" on the web), a password change with `revokeOtherSessions`, or a year unused ends it.

- **Send the whole token.** `Authorization: Bearer` must carry the full `set-auth-token` value (`<token>.<signature>`); a bare session token is rejected with 401.
- **Sign-out is immediate.** Signing out, or changing the password with `revokeOtherSessions`, stops a session at once, cookie or bearer.
- **Account rules.** Names are trimmed and must be 1–60 characters. Passwords need at least 8 non-space characters, and at most 128. A violation returns `400 { code: "INVALID_NAME" | "INVALID_PASSWORD", message }`.
- **Rate limits** (`/api/auth`) apply per client IP in production: sign-in 10/min, sign-up 10 per 10 min, change-password 5/min, update-user 20/min. Past the limit you get a `429` with an `X-Retry-After` header in seconds. Counters live in the database (`rate_limit` table), so they hold across serverless instances and restarts. Behind a reverse proxy, set `AUTH_TRUSTED_PROXIES` / `AUTH_IP_HEADERS`; otherwise every user shares one bucket. `AUTH_RATE_LIMIT=on|off` overrides the default.
- **Error shape.** `/api/auth/*` errors use Better Auth's shape, `{ code?, message }`, not the `/api/v1` one: 401 `INVALID_EMAIL_OR_PASSWORD`, 422 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`, 403 `INVALID_ORIGIN`. The client below maps both shapes.
- **Non-browser clients.** Scripts and apps that send no `Origin` work as they are, including Node/Bun/Deno `fetch` and React Native. Browsers keep full cross-site protection.

```bash
TOKEN=$(curl -s -D - -o /dev/null -H 'Content-Type: application/json' \
  -d '{"email":"alex@demo.local","password":"wepaid-demo"}' \
  https://wepaid.example.com/api/auth/sign-in/email | awk -F': ' 'tolower($1)=="set-auth-token"{print $2}' | tr -d '\r')
curl -H "Authorization: Bearer $TOKEN" https://wepaid.example.com/api/v1/me
```

**Web links.** Useful for sharing:
- `/signup?code=ABCD2345` opens sign-up, then the Join tab with the code filled in. It works as an invite link.
- `/signup?join=1` opens the Join tab without a code.
- `/login?next=<path on this site>` returns you to that page after signing in.

## First call: who am I

```http
GET /api/v1/me
→ { data: { user: {id,name,email},
            membership: { member: {id, role, displayName, color, joinedAt…}, household: {id, name, currency, timeZone, inviteCode…} } | null,
            personal: { userId, currency, monthlyBudgetMinor } } }
```
If `membership` is `null`, show onboarding (create or join). The personal ledger works regardless.

### Deleting the account

```http
DELETE /api/v1/me   { confirmEmail }   → 204   (400 if confirmEmail isn't the account's email; 409 for an owner who still has members)
```
Typing the account's email is the confirmation. What goes: the personal ledger, friendships and requests, sign-in methods and every session (the bearer token stops working), and the name and email, replaced by "Former member" and a tombstone address. What other people keep, under "Former member": household expenses this person paid, shared expenses, settlements and group membership, so nobody else's totals or balances move. A household nobody else was ever in is deleted with everything in it; otherwise the person leaves it first, by the same rules as `POST /household/leave`.

This is the only call an app needs on launch. It tells you who is signed in (a `401` means the stored token is dead, so show sign-in), whether to show onboarding, and the household's currency and time zone for formatting. Reference data (currencies, time zones, categories, emoji) ships in `@wepaid/core/domain/constants`; `/meta` serves the same for clients that can't import it.

## Household

```http
GET    /api/v1/household                          → { household, me, members }
POST   /api/v1/household                          { name, currency, timeZone? } → 201 { household, member }   (409 if already in one)
PATCH  /api/v1/household                          { name, currency, timeZone? } owner only (timeZone left out = unchanged)
       (409 when switching between currencies with a different number of decimals — INR ↔ JPY — once any amount exists)
GET    /api/v1/household/allowed-currencies        → ["INR", "USD", …]  the codes PATCH accepts right now
POST   /api/v1/household/join                     { code }                      → 201 { household, member }
       (spaces, dashes and case in the code are ignored; if nobody active owns the household, the joiner becomes owner)
POST   /api/v1/household/invite-code              owner only                    → { code }
POST   /api/v1/household/leave                    → 204  (owner must transfer first unless alone; 409)
                                                   last member out → 200 { inviteCode }: the code rotates, and this is the way back in
GET    /api/v1/household/members?includeFormer=1  → [{ id, displayName, color, role, joinedAt, leftAt, isMe }]
GET    /api/v1/household/members/me               → your member row
PATCH  /api/v1/household/members/me               { displayName, color:"#rrggbb" }   (color: one of MEMBER_COLORS, or the one you already have)
DELETE /api/v1/household/members/:id              owner only → 204 (soft; history kept; the invite code rotates)
POST   /api/v1/household/members/:id/transfer-ownership   owner only → 204 (409 if you are no longer the owner)
PATCH  /api/v1/household/members/:id/member-since  { memberSince: "YYYY-MM-DD" }  owner only → 204
```

**Membership history.** Every join and leave is kept as a membership period.
- Rejoining opens a new period; the original `joinedAt` stays, and time away is never charged.
- The members with the earliest "member since" are the founders. They also share anything dated before it, so backfilled history always belongs to somebody.
- The owner can correct "member since" when the default is wrong — for example, a partner who joined the day after the household was set up but was there all along.

**Currency.** Changing it relabels amounts; it does not convert them. That's why switching between currencies with different decimal places is refused once amounts exist: every figure would change 100×.

**Time zone.** `household.timeZone` is an IANA zone (`"Asia/Kolkata"`, the default). It decides the household's "today": which month the summaries call current, where "this year" starts, and the start and end dates when someone joins or leaves. It does not depend on the server's clock, which may be UTC. Send the device's zone when creating a household (`Intl.DateTimeFormat().resolvedOptions().timeZone`). An unknown zone is a `validation_error`. The personal summary uses your household's zone; after leaving, the zone of the last household you were in; with none, the default. It returns the zone it used as `timeZone`.

## Items (the shared things)

```http
GET    /api/v1/items?includeArchived=1
POST   /api/v1/items          { name, category: "vehicle"|"appliance"|"space"|"other", emoji, purchasePrice?, purchaseDate?, notes? } → 201
GET    /api/v1/items/:id
PATCH  /api/v1/items/:id      partial: fields you leave out keep their value; `null` clears purchase price, date or notes
DELETE /api/v1/items/:id      → 204 only if it has no expenses (409 otherwise — archive instead)
POST   /api/v1/items/:id/archive     { archived: true|false }   (must be a boolean)
GET    /api/v1/items/:id/summary?month=YYYY-MM
       → { item, currency, month, monthTotal, yearTotal, allTimeTotal, expenseCount,
           ownership: { purchase, running, total, months, perMonth, since },
           series: [{ month, total, count } ×12], labels: [{ label, total, count, share }],
           payers: [{ memberId, displayName, color, paid, share }] }
```

## Household expenses

```http
GET    /api/v1/expenses?item=&member=&month=YYYY-MM&year=YYYY&label=&q=&limit=&offset=
       → [{ id, itemId, paidByMemberId, amountMinor, date, label, note, createdByMemberId, createdAt, updatedAt,
            item: { id, name, emoji }, paidBy: { id, displayName, color },
            participants: [{ memberId, displayName, color }] }]   (newest first; X-Has-More)
POST   /api/v1/expenses       { itemId, paidByMemberId, amount, date, label?, note?, participantMemberIds? } → 201 expense
GET    /api/v1/expenses/:id   → expense + participantMemberIds
PATCH  /api/v1/expenses/:id   same body as POST (an unchanged archived item / departed payer is allowed;
                              leaving out `participantMemberIds` keeps the current list)
DELETE /api/v1/expenses/:id   → 204
GET    /api/v1/labels         → { byItem: { [itemId]: string[] }, all: string[] }   (suggestions for the add form)
```

**Labels.** Labels are matched without regard to case:
- A new label is saved in the spelling the household already uses ("groceries" becomes "Groceries").
- `?label=` matches case-insensitively, and breakdowns group case variants together.
- `all` has one entry per label; `byItem` suggests only labels used at least twice, then the category's starter labels.
- `?q=` matches the label, the note, the item's name and the payer's name, and treats `%`, `_` and `\` literally.

**Who an expense was for.** `participants` narrows who carries a share. The expense still counts toward every household total either way.
- **Create:** leave `participantMemberIds` out for the normal case, the whole household. `participants` then comes back empty.
- **A subset** (the three who went out for panipuri) means only those members carry a share.
- **Every active member** is stored as "the whole household", not as a snapshot, so it keeps meaning that as people join and leave.
- **Update:** leaving the field out keeps the current list. To reset to the whole household, send every active member.
- **Rejected** with a `validation_error`: an empty array, a member of another household, or someone who has left (unless they're already on the expense).
- **A participant who later leaves** stays on it, since they really were there. Their share isn't reassigned to anyone else.

Any active member can edit or delete any household expense (trust-based household; `createdByMemberId` records who entered it).

## Summaries (what the web dashboards show)

```http
GET /api/v1/summary?month=YYYY-MM
→ { currency, month, today, monthTotal, lastMonth, lastMonthTotal, monthDeltaPct, lastMonthToDateTotal, monthToDateDeltaPct, yearTotal, allTimeTotal, expenseCount, itemCount,
    topItems: [{ itemId, name, emoji, total, count, share }], otherItems: { count, total },   // the top 6, and the rest
    people: { total, fairShare, prorated,
              members: [{ memberId, displayName, color, role, former, since, leftOn, paid, fairShare, delta, share, presence }] },
    series: [{ month, total, count } ×12] }

GET /api/v1/people?range=month|year|all
→ { currency, range, rangeLabel, month, total, fairShare, prorated, activeMemberCount, departedPaid,
    members: [ …as above ],
    matrix: { items: [{id,name,emoji}], members: [{id,displayName,color}],
              cells: { [itemId]: { [memberId]: minor } }, itemTotals, memberTotals, grand, max } }
```

`members` includes **former members** who paid or owed something in the range (`former: true`, `leftOn`). Members are listed in join order, active members first. A leaver keeps their share of everything from while they were a member, so nobody else's past share moves when someone leaves.

`fairShare` is worked out **per expense, not per period**: every expense is split equally between the people it was for — its `participants` when some were recorded, otherwise everyone who was in the household that day. So someone who joined in December owes nothing toward March's insurance, and nobody owes a share of a meal they were not at. `presence` (the fraction of the period they were a member) is still reported for display. `delta = paid − fairShare`; positive means ahead. The deltas across the listed members always sum to zero. The top-level `fairShare` is the average share of the members involved in the period.

`monthDeltaPct` compares `monthTotal` with the whole of last month, even while `month` is still running (kept as it was for existing clients). For a fair comparison use `monthToDateDeltaPct`, which compares it with `lastMonthToDateTotal`: last month up to the same day of the month while `month` is the current one (clamped to last month's length), otherwise the whole of last month. Both are `null` when their base is 0.

`/items/:id/summary` takes the same `?month`, and `yearTotal` runs from 1 January to the end of that month. `ownership.since` is the earlier of the purchase date and the first expense.

## Friends & shared expenses (private to the people on them)

*A shared expense is the third ledger: not the whole household, not only you. It is visible to its participants and **never** counts toward household totals — even when everyone on it lives in the same house. Participants must be accepted friends or active members of your household.*

```http
GET    /api/v1/friends                    → { currency, totals: [{ currency, owed, owe, net }],
                                              friends: [{ userId, name, email, color, viaHousehold, friendshipId, since,
                                                          balances: [{ currency, amountMinor }] }],
                                              incoming: [{ friendshipId, user, createdAt }], outgoing: [...]
                                              (in outgoing, user.name is the email you asked: the account name shows once they accept),
                                              groups: [{ id, name, emoji, currency, memberCount, balances: [...] }] }
POST   /api/v1/friends                    { email }  → 201 { status: "sent" | "accepted" }
       (400 if no account with that email; 409 if already friends/requested.
        A crossing request accepts instead of creating a second row.)
GET    /api/v1/friends/participants       → [{ userId, name, email, color, viaHousehold }]
                                              everyone you may put on an expense
POST   /api/v1/friends/requests/:id       { accept: boolean } → 204   (only the recipient; 403 for the sender)
DELETE /api/v1/friends/requests/:id       → 204  cancel a request, or remove a friend (409 while any currency is unsettled)
GET    /api/v1/friends/:userId?limit=&offset=
                                          → { friend, canShare, currency, balances, expenses, settlements,
                                              hasMore, hasMoreExpenses, hasMoreSettlements }
GET    /api/v1/balances                   → { totals: [{ currency, owed, owe, net }], byUser: { [userId]: { [currency]: minor } } }
```

**Balances are kept per currency and never netted across currencies.** ₹100 and $100 are two debts, not zero.
- Each `balances` entry is signed from your side: **positive means they owe you**, negative means you owe them. An empty list means you're square.
- A group's balances (in `/friends` `groups[]` and `/groups/:id`) are net of anything the same two people settled or spent between them outside any group: if you owe someone ₹800 in a group and pay them ₹300 on their page, the group shows ₹500. The group never asks again for money already paid.
- `totals` has one row per currency with anything outstanding. The top-level `currency` is only your default for new expenses.
- `friend.email` is `null` unless they are your accepted friend.
- The ledger works with **anyone you share history with**: a friend you've since removed, a former housemate, or someone a mutual friend put on the same dinner. `canShare: false` means you can see and settle the balance, but not add a new expense with them.
- `?limit` (1–500, default 50) and `?offset` page the expenses and settlements. Balances are always computed over the full history.

### Groups (optional; a running total for a set of people)

```http
GET    /api/v1/groups                     → [{ id, name, emoji, currency, members[] }]
POST   /api/v1/groups                     { name, emoji, currency, memberIds[] } → 201   (you are added automatically)
GET    /api/v1/groups/:id?limit=&offset=  → { group, expenses, settlements, totals, balances[], hasMore… }   per currency, group-scoped
PATCH  /api/v1/groups/:id                 same body (409 if a removed member still owes, or is owed by, anyone in the group)
DELETE /api/v1/groups/:id                 → 204 only when it has no expenses or settlements (409 otherwise)
```

### Shared expenses

```http
GET    /api/v1/shared?group=&with=&month=YYYY-MM&q=&limit=&offset=
       → [{ id, groupId, paidByUserId, paidBy, amountMinor, currency, date, label, note, splitMode,
            shares: [{ userId, name, color, shareMinor }], group }]     (X-Has-More; `q` matches % and _ literally)
POST   /api/v1/shared   { groupId?, paidByUserId, amount, currency, date, label?, note?,
                          splitMode: "equal" | "exact",
                          participants: [{ userId, amount? }] }  → 201
GET    /api/v1/shared/:id
PATCH  /api/v1/shared/:id    same body — any participant may edit (the same rules as creating apply); only whoever paid or created it may take others off it or change who paid (else 403), and a new payer must be able to share with everyone on it
DELETE /api/v1/shared/:id    → 204
```

- **`splitMode: "equal"`** — send participants with no `amount`; the server divides and hands the remainder out one minor unit at a time from the front, so the shares always add back up to the total (₹1,000 over three = 333.34 / 333.33 / 333.33).
- **`splitMode: "exact"`** — every participant needs an `amount`; a set that does not sum to the total is rejected with `validation_error`.
- You must be among the participants, and so must the payer. Naming someone who is neither a friend nor a household member is a `validation_error`. The exception is people **already on** an expense: they stay when someone else edits it, so an edit never silently drops anyone.
- With a `groupId`, the group must exist and you must be in it (404 otherwise), and everyone on the expense must be a member (400).
- Reading, editing or deleting an expense you are not on returns **404**, not 403 — non-participants are not told it exists.

### Settling up

```http
POST   /api/v1/settlements   { otherUserId, direction: "iPaidThem" | "theyPaidMe",
                               amount, currency, date, note?, groupId? }  → 201
       (404 for a group that doesn't exist or you aren't in; 400 if the other person isn't in it)
GET    /api/v1/settlements?with=&group=&limit=&offset=   → settlements you are a party to (X-Has-More)
DELETE /api/v1/settlements/:id   → 204  (undo)
```

A settlement is an edge pointing the opposite way to an expense, so it pays a balance down, **in its own currency only**. A partial payment leaves the remainder outstanding. Either party can record one, with anyone they share history with.

## Personal ledger (private to the user; no household needed)

```http
GET    /api/v1/me/profile                 → { userId, currency, monthlyBudgetMinor }
PATCH  /api/v1/me/profile                 { monthlyBudget?: "25000", currency, timeZone? }   monthlyBudget left out = unchanged; null or "" = no budget. timeZone: the device's IANA zone; "today" in the personal ledger follows it when you are in no household
       (409 when switching to a currency with a different number of decimals once personal expenses or budgets exist —
        amounts are relabelled, not converted)
GET    /api/v1/me/categories?includeArchived=1
POST   /api/v1/me/categories              { name, emoji, monthlyBudget? } → 201
PATCH  /api/v1/me/categories/:id          same body
DELETE /api/v1/me/categories/:id          → 204 only when unused (409 otherwise)
POST   /api/v1/me/categories/:id/archive  { archived }
GET    /api/v1/me/expenses?category=&month=&q=&limit=&offset=   → [{ …, category: {id,name,emoji} }]
POST   /api/v1/me/expenses                { categoryId, amount, date, label?, note? } → 201
GET    /api/v1/me/expenses/:id
PATCH  /api/v1/me/expenses/:id
DELETE /api/v1/me/expenses/:id            → 204
GET    /api/v1/me/labels                  → { [categoryId]: string[] }
GET    /api/v1/me/summary?month=YYYY-MM
       → { currency, month, today, monthTotal, lastMonth, lastMonthTotal, allTimeCount,
           overall: BudgetStatus, categories: [{ id, name, emoji, isArchived, monthlyBudgetMinor, spent, count, status: BudgetStatus|null }],
           series, paidForHousehold, householdCurrency, householdName, householdLeft, timeZone }
```

`BudgetStatus = { budget, spent, remaining, ratio, daysInMonth, daysElapsed, daysLeft, perDayLeft, projected, pace: "under"|"watch"|"over" }`.

## Health

`GET /api/health` → `{ ok, database, schema, config }`: 200 when the database answers, every migration this build expects is applied and the required settings (`BETTER_AUTH_SECRET`) are present; 503 otherwise, with the failing part `false`. Use for Docker `HEALTHCHECK` and uptime monitors.

## Versioning

`v1` is frozen: a released mobile app keeps working against it for as long as people run old versions.

- **Allowed in `v1`, without notice:** new endpoints, new optional input fields, new response fields, new error `code`s on existing statuses. Clients must ignore fields they don't know and treat an unknown `code` by its HTTP status.
- **Never in `v1`:** removing or renaming a field or endpoint, changing a type or unit (amounts stay integer minor units), making an optional input required, or changing what a status code means. These go to `/api/v2`, and `v1` stays until clients have moved.
- **Guarded by** `src/integration/mobile-client.test.ts`, which drives the real handlers through `@wepaid/core`'s client the way the app does, and `src/interface/http/api.test.ts`.

## Minimal TypeScript client

```ts
const BASE = "https://wepaid.example.com";
let token: string | null = null;

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) },
  });
  const body = res.status === 204 ? null : await res.json();
  if (!res.ok) throw Object.assign(new Error(body?.error?.message ?? res.statusText), { code: body?.error?.code, fieldErrors: body?.error?.fieldErrors, status: res.status });
  return body?.data as T;
}

export async function signIn(email: string, password: string) {
  const res = await fetch(`${BASE}/api/auth/sign-in/email`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  if (!res.ok) throw new Error("Sign-in failed");
  token = res.headers.get("set-auth-token"); // persist in secure storage
}

export const me = () => api<{ user: { name: string }; membership: unknown | null }>("/api/v1/me");
export const addExpense = (b: { itemId: string; paidByMemberId: string; amount: string; date: string; label?: string }) =>
  api("/api/v1/expenses", { method: "POST", body: JSON.stringify(b) });
```

The zod schemas (`@wepaid/core/application/validation`), the read-model types (`@wepaid/core/application/dto`) and the money/date helpers (`@wepaid/core/domain/*`) have no server dependencies — the mobile app imports them from the `@wepaid/core` workspace package so it validates and formats exactly like the backend. A typed client for every endpoint above is `@wepaid/core/api/client` (`createApi({ baseUrl, tokens })`). It runs unchanged in React Native (no `URL`/`URLSearchParams`, Node or DOM-only APIs). It stores tokens through any sync or async `TokenStore` (back it with `expo-secure-store`). Every failure is an `ApiClientError`, with `status`, `code` and `fieldErrors` from the server, plus:
- `isUnauthenticated` (401): sign in again;
- `needsHousehold` (403 `no_household`): show onboarding;
- `isNetworkError` (status 0, code `network_error`): no response at all (offline, DNS, server down), so it is safe to retry.
