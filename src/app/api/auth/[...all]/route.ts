// Next.js route file: transport wiring only. The handlers are built beside the Better Auth config;
// CORS lets trusted browser shells (Expo web, Capacitor) sign in too.
import { authRoute } from "@/infrastructure/auth/better-auth";
import { withCors } from "@/interface/http/handlers";

export const GET = withCors(authRoute.GET);
export const POST = withCors(authRoute.POST);
export { preflight as OPTIONS } from "@/interface/http/handlers";
