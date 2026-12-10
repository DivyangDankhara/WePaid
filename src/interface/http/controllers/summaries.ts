import { peopleRangeQuery } from "@wepaid/core/application/validation";
import { app } from "@/interface/app";
import { json, parseQuery, query, withMember } from "@/interface/http/handlers";

/** The household dashboard as data. `?month=YYYY-MM` */
export const dashboard = withMember(async (ctx, req) => json(req, await app.summaries.dashboard(ctx, query(req).month)));

/** Paid vs fair share per member and the item × member matrix. `?range=month|year|all` */
export const people = withMember(async (ctx, req) => {
  const { range } = parseQuery(req, peopleRangeQuery);
  return json(req, await app.summaries.people(ctx, range));
});
