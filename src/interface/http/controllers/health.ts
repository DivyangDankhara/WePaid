import { health as checks } from "@/interface/app";

/** GET /api/health — liveness + DB check for Docker HEALTHCHECK and uptime monitors. */
export async function health() {
  const ok = await checks.database();
  return Response.json({ ok }, { status: ok ? 200 : 503 });
}
