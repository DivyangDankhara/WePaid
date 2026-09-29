import { z } from "zod";
import { parseOrThrow } from "@wepaid/core/application/errors";
import { isValidMonthKey } from "@wepaid/core/domain/dates";
import { app } from "@/interface/app";
import { json, noContent, parseQuery, query, readJson, withMember } from "@/interface/http/handlers";

const monthQuery = z.object({ month: z.string().refine(isValidMonthKey, "Use a month like 2026-09").optional() });

export const listItems = withMember(async (ctx, req) => json(req, await app.items.list(ctx, { includeArchived: query(req).includeArchived === "1" })));
export const createItem = withMember(async (ctx, req) => json(req, await app.items.create(ctx, await readJson(req)), { status: 201 }));
export const getItem = withMember(async (ctx, req, { id }) => json(req, await app.items.get(ctx, id)));
/** Partial: fields left out keep their values; `null` clears purchasePrice, purchaseDate or notes. */
export const updateItem = withMember(async (ctx, req, { id }) => json(req, await app.items.update(ctx, id, await readJson(req))));
/** Only when the item has no expenses (409 otherwise — archive instead). */
export const deleteItem = withMember(async (ctx, req, { id }) => {
  await app.items.delete(ctx, id);
  return noContent(req);
});
/** Body: { archived: boolean } */
export const archiveItem = withMember(async (ctx, req, { id }) => {
  const { archived } = parseOrThrow(z.object({ archived: z.boolean() }), await readJson(req));
  return json(req, await app.items.setArchived(ctx, id, archived));
});
/** Everything the item page shows. `?month=YYYY-MM` */
export const itemSummary = withMember(async (ctx, req, { id }) => json(req, await app.summaries.item(ctx, id, parseQuery(req, monthQuery).month)));
