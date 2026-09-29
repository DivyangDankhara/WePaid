import { z } from "zod";
import { parseOrThrow } from "@wepaid/core/application/errors";
import { isValidMonthKey } from "@wepaid/core/domain/dates";
import { app } from "@/interface/app";
import { json, noContent, parseQuery, readJson, withUser } from "@/interface/http/handlers";

const listQuery = z.object({
  group: z.string().optional(),
  with: z.string().optional(),
  month: z.string().refine(isValidMonthKey, "Use a real month, YYYY-MM").optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

/** `?limit=&offset=` for a ledger or group view: that many expenses and settlements each. */
const historyQuery = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const settlementsQuery = z.object({
  group: z.string().optional(),
  with: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

// --- Friends ---------------------------------------------------------------------

/** Everything the Friends screen needs: balances, friends, requests, groups. */
export const overview = withUser(async (ctx, req) => json(req, await app.friends.overview(ctx)));

export const listFriends = withUser(async (ctx, req) => json(req, await app.friends.listFriends(ctx)));

/** Who you can put on an expense: accepted friends + active household members. */
export const listParticipants = withUser(async (ctx, req) => json(req, await app.friends.listParticipants(ctx)));

/** Body: { email } — they must already have an account. */
export const requestFriend = withUser(async (ctx, req) => json(req, await app.friends.requestFriend(ctx, await readJson(req)), { status: 201 }));

/** Body: { accept: boolean } */
export const respondToRequest = withUser(async (ctx, req, { id }) => {
  const { accept } = parseOrThrow(z.object({ accept: z.boolean() }), await readJson(req));
  await app.friends.respondToRequest(ctx, id, accept);
  return noContent(req);
});

export const removeFriend = withUser(async (ctx, req, { id }) => {
  await app.friends.removeFriend(ctx, id);
  return noContent(req);
});

/** One person's shared history (a page of it — see `hasMore`) and the balance with them. */
export const friendLedger = withUser(async (ctx, req, { id }) => json(req, await app.friends.friendLedger(ctx, id, parseQuery(req, historyQuery))));

// --- Groups ----------------------------------------------------------------------

export const listGroups = withUser(async (ctx, req) => json(req, await app.friends.listGroups(ctx)));
export const getGroup = withUser(async (ctx, req, { id }) => json(req, await app.friends.getGroup(ctx, id, parseQuery(req, historyQuery))));
/** Body: { name, emoji, currency, memberIds[] } */
export const createGroup = withUser(async (ctx, req) => json(req, await app.friends.createGroup(ctx, await readJson(req)), { status: 201 }));
export const updateGroup = withUser(async (ctx, req, { id }) => json(req, await app.friends.updateGroup(ctx, id, await readJson(req))));
export const deleteGroup = withUser(async (ctx, req, { id }) => {
  await app.friends.deleteGroup(ctx, id);
  return noContent(req);
});

// --- Shared expenses -------------------------------------------------------------

export const listExpenses = withUser(async (ctx, req) => {
  const f = parseQuery(req, listQuery);
  const rows = await app.friends.listExpenses(ctx, {
    groupId: f.group,
    withUserId: f.with,
    month: f.month,
    q: f.q,
    limit: f.limit + 1,
    offset: f.offset,
  });
  return json(req, rows.slice(0, f.limit), { headers: { "X-Has-More": rows.length > f.limit ? "1" : "0" } });
});

/** Body: { groupId?, paidByUserId, amount, currency, date, label?, note?, splitMode, participants[] } */
export const createExpense = withUser(async (ctx, req) => json(req, await app.friends.createExpense(ctx, await readJson(req)), { status: 201 }));
export const getExpense = withUser(async (ctx, req, { id }) => json(req, await app.friends.getExpense(ctx, id)));
export const updateExpense = withUser(async (ctx, req, { id }) => json(req, await app.friends.updateExpense(ctx, id, await readJson(req))));
export const deleteExpense = withUser(async (ctx, req, { id }) => {
  await app.friends.deleteExpense(ctx, id);
  return noContent(req);
});

// --- Balances & settling ---------------------------------------------------------

export const balances = withUser(async (ctx, req) => json(req, await app.friends.balances(ctx)));

/** Settlements you are a party to, newest first. `X-Has-More: 1` when there is another page. */
export const listSettlements = withUser(async (ctx, req) => {
  const f = parseQuery(req, settlementsQuery);
  const rows = await app.friends.listSettlements(ctx, { groupId: f.group, withUserId: f.with, limit: f.limit + 1, offset: f.offset });
  return json(req, rows.slice(0, f.limit), { headers: { "X-Has-More": rows.length > f.limit ? "1" : "0" } });
});

/** Body: { otherUserId, direction: "iPaidThem"|"theyPaidMe", amount, currency, date, note?, groupId? } */
export const settle = withUser(async (ctx, req) => json(req, await app.friends.settle(ctx, await readJson(req)), { status: 201 }));

export const deleteSettlement = withUser(async (ctx, req, { id }) => {
  await app.friends.deleteSettlement(ctx, id);
  return noContent(req);
});
