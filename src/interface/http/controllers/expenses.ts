import { z } from "zod";
import { isValidMonthKey } from "@wepaid/core/domain/dates";
import { app } from "@/interface/app";
import { json, noContent, parseQuery, readJson, withMember } from "@/interface/http/handlers";

const listQuery = z.object({
  item: z.string().optional(),
  member: z.string().optional(),
  month: z.string().refine(isValidMonthKey, "Use a month like 2026-09").optional(),
  year: z.string().regex(/^\d{4}$/, "Use a year like 2026").optional(),
  label: z.string().optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

/** Newest first, with item and payer embedded. */
export const listExpenses = withMember(async (ctx, req) => {
  const f = parseQuery(req, listQuery);
  const rows = await app.expenses.list(ctx, { itemId: f.item, memberId: f.member, month: f.month, year: f.year, label: f.label, q: f.q, limit: f.limit + 1, offset: f.offset });
  return json(req, rows.slice(0, f.limit), { headers: { "X-Has-More": rows.length > f.limit ? "1" : "0" } });
});
/** Body: { itemId, paidByMemberId, amount: "1500" | "1,500.50", date: "YYYY-MM-DD", label?, note?, participantMemberIds? } */
export const createExpense = withMember(async (ctx, req) => json(req, await app.expenses.create(ctx, await readJson(req)), { status: 201 }));
export const getExpense = withMember(async (ctx, req, { id }) => json(req, await app.expenses.get(ctx, id)));
/** Same body. Leaving out `participantMemberIds` keeps who it was for; send every active member for "everyone". */
export const updateExpense = withMember(async (ctx, req, { id }) => json(req, await app.expenses.update(ctx, id, await readJson(req))));
export const deleteExpense = withMember(async (ctx, req, { id }) => {
  await app.expenses.delete(ctx, id);
  return noContent(req);
});
/** Label suggestions per item and all labels used. */
export const labels = withMember(async (ctx, req) => json(req, await app.expenses.labels(ctx)));
