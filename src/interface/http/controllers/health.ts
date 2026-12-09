import { health as checks } from "@/interface/app";

/**
 * GET /api/health: ready to serve, for Docker HEALTHCHECK and uptime monitors. 503 unless the
 * database answers, its schema is migrated as far as this build expects, and the required settings
 * are present: `{ ok, database, schema, config }` says which.
 */
export async function health() {
  const report = await checks.report();
  return Response.json(report, { status: report.ok ? 200 : 503 });
}
