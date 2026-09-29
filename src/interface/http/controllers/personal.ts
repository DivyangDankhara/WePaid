import { z } from "zod";
import { parseOrThrow } from "@wepaid/core/application/errors";
import { isValidMonthKey } from "@wepaid/core/domain/dates";
import { app } from "@/interface/app";
import { json, noContent, parseQuery, query, readJson, withPersonalCtx } from "@/interface/http/handlers";

const listQuery = z.object({
  category: z.string().optional(),
  month: z.string().refine(isValidMonthKey, "Use a month like 2026-09").optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

const monthQuery = z.object({ month: listQuery.shape.month });

/** GET/PATCH /me/profile — overall monthly budget and currency. */
export const getProfile = withPersonalCtx(async (ctx, req) => json(req, ctx.profile));
export const updateProfile = withPersonalCtx(async (ctx, req) => json(req, await app.personal.updateBudget(ctx, await readJson(req))));

export const listCategories = withPersonalCtx(async (ctx, req) =>
  json(req, await app.personal.listCategories(ctx, { includeArchived: query(req).includeArchived === "1" })),
);
/** Body: { name, emoji, monthlyBudget?: "6000" } */
export const createCategory = withPersonalCtx(async (ctx, req) => json(req, await app.personal.createCategory(ctx, await readJson(req)), { status: 201 }));
export const updateCategory = withPersonalCtx(async (ctx, req, { id }) => json(req, await app.personal.updateCategory(ctx, id, await readJson(req))));
export const deleteCategory = withPersonalCtx(async (ctx, req, { id }) => {
  await app.personal.deleteCategory(ctx, id);
  return noContent(req);
});
export const archiveCategory = withPersonalCtx(async (ctx, req, { id }) => {
  const { archived } = parseOrThrow(z.object({ archived: z.boolean() }), await readJson(req));
  return json(req, await app.personal.setCategoryArchived(ctx, id, archived));
});

export const listExpenses = withPersonalCtx(async (ctx, req) => {
  const f = parseQuery(req, listQuery);
  const rows = await app.personal.listExpenses(ctx, { categoryId: f.category, month: f.month, q: f.q, limit: f.limit + 1, offset: f.offset });
  return json(req, rows.slice(0, f.limit), { headers: { "X-Has-More": rows.length > f.limit ? "1" : "0" } });
});
/** Body: { categoryId, amount, date, label?, note? } */
export const createExpense = withPersonalCtx(async (ctx, req) => json(req, await app.personal.createExpense(ctx, await readJson(req)), { status: 201 }));
export const getExpense = withPersonalCtx(async (ctx, req, { id }) => json(req, await app.personal.getExpense(ctx, id)));
export const updateExpense = withPersonalCtx(async (ctx, req, { id }) => json(req, await app.personal.updateExpense(ctx, id, await readJson(req))));
export const deleteExpense = withPersonalCtx(async (ctx, req, { id }) => {
  await app.personal.deleteExpense(ctx, id);
  return noContent(req);
});
export const labels = withPersonalCtx(async (ctx, req) => json(req, await app.personal.labels(ctx)));
/** The personal dashboard as data. `?month=YYYY-MM` */
export const summary = withPersonalCtx(async (ctx, req) => json(req, await app.summaries.personal(ctx, parseQuery(req, monthQuery).month)));
