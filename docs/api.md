# Sharehold HTTP API (v1)

*For native Android/iOS apps, scripts, and any client that isn't the built-in web UI. Base path: `/api/v1`. Auth routes are under `/api/auth` (Better Auth).*

## Conventions

- **Base URL**: wherever the server runs, e.g. `https://sharehold.example.com`.
- **Auth**: send `Authorization: Bearer <token>` on every `/api/v1` request. Get the token from the `set-auth-token` response header of sign-in (below). Web browsers may use the session cookie instead.
- **Bodies**: JSON. Send `Content-Type: application/json`.
- **Success**: `2xx` with `{ "data": … }` (or `204` with no body for deletes/leave).
- **Errors**: `{ "error": { "code", "message", "fieldErrors"? } }`

  | status | code | meaning |
  |---|---|---|
  | 400 | `validation_error` | bad input; `fieldErrors` maps field → messages |
  | 400 | `invalid_json` | body wasn't JSON |
  | 401 | `unauthenticated` | missing/invalid token or session |
  | 403 | `no_household` | endpoint needs a household; join or create one first |
  | 403 | `forbidden` | owner-only action |
  | 404 | `not_found` | not yours or doesn't exist (same response either way) |
  | 409 | `conflict` | e.g. already in a household, item has expenses |

- **Money**: always integer *minor units* (`amountMinor` = paise/cents) in responses. Inputs take a human string (`"1500"`, `"1,500.50"`) — the server parses it in the ledger's currency. Never send floats.
- **Dates**: `YYYY-MM-DD` strings. Months: `YYYY-MM`. Timestamps (`createdAt` etc.): ISO 8601.
- **Pagination**: list endpoints take `limit` (≤500, default 100) and `offset`; the response header `X-Has-More: 1|0` says whether another page exists.
- **CORS**: only needed for browser-based shells (Capacitor, Expo web). Add their origin to `TRUSTED_ORIGINS`. Native HTTP clients need nothing.
- **Reference data**: `GET /api/v1/meta` (no auth) returns currencies, item categories with starter labels, emoji sets, member colours, default personal categories.

## Authentication (Better Auth, `/api/auth`)

```http
POST /api/auth/sign-up/email      { "name", "email", "password" }        → 200, set-auth-token header
POST /api/auth/sign-in/email      { "email", "password" }                → 200, set-auth-token header
GET  /api/auth/get-session        Authorization: Bearer …                → { session, user } or null
POST /api/auth/sign-out           Authorization: Bearer …
POST /api/auth/change-password    { "currentPassword", "newPassword", "revokeOtherSessions": true }
POST /api/auth/update-user        { "name" }
```

Store the token securely (Keychain / EncryptedSharedPreferences). Sessions last 90 days and refresh on use. Sign-in is rate-limited.

```bash
TOKEN=$(curl -s -D - -o /dev/null -H 'Content-Type: application/json' \
  -d '{"email":"alex@demo.local","password":"sharehold-demo"}' \
  https://sharehold.example.com/api/auth/sign-in/email | awk -F': ' 'tolower($1)=="set-auth-token"{print $2}' | tr -d '\r')
curl -H "Authorization: Bearer $TOKEN" https://sharehold.example.com/api/v1/me
```

## First call: who am I

```http
GET /api/v1/me
→ { data: { user: {id,name,email},
            membership: { member: {id, role, displayName, color, joinedAt…}, household: {id, name, currency, inviteCode…} } | null,
            personal: { userId, currency, monthlyBudgetMinor } } }
```
If `membership` is `null`, show onboarding (create or join). The personal ledger works regardless.

## Household

```http
GET    /api/v1/household                          → { household, me, members }
POST   /api/v1/household                          { name, currency }           → 201 { household, member }   (409 if already in one)
PATCH  /api/v1/household                          { name, currency }           owner only
POST   /api/v1/household/join                     { code }                      → 201 { household, member }
POST   /api/v1/household/invite-code              owner only                    → { code }
POST   /api/v1/household/leave                    → 204  (owner must transfer first unless alone; 409)
GET    /api/v1/household/members?includeFormer=1  → [{ id, displayName, color, role, joinedAt, leftAt, isMe }]
GET    /api/v1/household/members/me               → your member row
PATCH  /api/v1/household/members/me               { displayName, color:"#rrggbb" }
DELETE /api/v1/household/members/:id              owner only → 204 (soft; history kept)
POST   /api/v1/household/members/:id/transfer-ownership   owner only → 204
```

## Items (the shared things)

```http
GET    /api/v1/items?includeArchived=1
POST   /api/v1/items          { name, category: "vehicle"|"appliance"|"space"|"other", emoji, purchasePrice?, purchaseDate?, notes? } → 201
GET    /api/v1/items/:id
PATCH  /api/v1/items/:id      same body as POST
DELETE /api/v1/items/:id      → 204 only if it has no expenses (409 otherwise — archive instead)
POST   /api/v1/items/:id/archive     { archived: true|false }
GET    /api/v1/items/:id/summary?month=YYYY-MM
       → { item, currency, month, monthTotal, yearTotal, allTimeTotal, expenseCount,
           ownership: { purchase, running, total, months, perMonth, since },
           series: [{ month, total, count } ×12], labels: [{ label, total, count, share }],
           payers: [{ memberId, displayName, color, paid, share }] }
```

## Household expenses

```http
GET    /api/v1/expenses?item=&member=&month=YYYY-MM&label=&q=&limit=&offset=
       → [{ id, itemId, paidByMemberId, amountMinor, date, label, note, createdByMemberId, createdAt, updatedAt,
            item: { id, name, emoji }, paidBy: { id, displayName, color } }]   (newest first; X-Has-More)
POST   /api/v1/expenses       { itemId, paidByMemberId, amount, date, label?, note? } → 201 expense
GET    /api/v1/expenses/:id
PATCH  /api/v1/expenses/:id   same body as POST (an unchanged archived item / departed payer is allowed)
DELETE /api/v1/expenses/:id   → 204
GET    /api/v1/labels         → { byItem: { [itemId]: string[] }, all: string[] }   (suggestions for the add form)
```

Any active member can edit or delete any household expense (trust-based household; `createdByMemberId` records who entered it).

## Summaries (what the web dashboards show)

```http
GET /api/v1/summary?month=YYYY-MM
→ { currency, month, today, monthTotal, lastMonth, lastMonthTotal, monthDeltaPct, yearTotal, allTimeTotal, expenseCount, itemCount,
    topItems: [{ itemId, name, emoji, total, count, share }],
    people: { total, fairShare, prorated, members: [{ memberId, displayName, color, role, paid, fairShare, delta, share, presence }] },
    series: [{ month, total, count } ×12] }

GET /api/v1/people?range=month|year|all
→ { currency, range, rangeLabel, month, total, fairShare, prorated, activeMemberCount, departedPaid,
    members: [ …as above ],
    matrix: { items: [{id,name,emoji}], members: [{id,displayName,color}],
              cells: { [itemId]: { [memberId]: minor } }, itemTotals, memberTotals, grand, max } }
```

`fairShare` is each person's equal share of the period's spend, pro-rated by `presence` (fraction of the period they were in the household; founders count as always present). `delta = paid − fairShare` — positive means ahead.

## Personal ledger (private to the user; no household needed)

```http
GET    /api/v1/me/profile                 → { userId, currency, monthlyBudgetMinor }
PATCH  /api/v1/me/profile                 { monthlyBudget?: "25000", currency }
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
           series, paidForHousehold, householdCurrency }
```

`BudgetStatus = { budget, spent, remaining, ratio, daysInMonth, daysElapsed, daysLeft, perDayLeft, projected, pace: "under"|"watch"|"over" }`.

## Health

`GET /api/health` → `{ ok: true }` (503 if the database is unreachable). Use for Docker `HEALTHCHECK` and uptime monitors.

## Versioning

Breaking changes get a new prefix (`/api/v2`); `v1` stays until clients have moved. Additive changes (new optional fields/endpoints) land in `v1` without notice.

## Minimal TypeScript client

```ts
const BASE = "https://sharehold.example.com";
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

The zod schemas in `src/application/validation.ts`, the read-model types in `src/application/dto.ts`, and the money/date helpers in `src/domain/` have no server dependencies and can be shared with the app so it validates and formats exactly like the backend. A ready-made typed client for every endpoint above lives in `src/ui/mobile/api/client.ts` (`createApi({ baseUrl, tokens })`).
