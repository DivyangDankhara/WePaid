// Next.js route file: transport wiring only. The handlers are built beside the Better Auth config.
import { authRoute } from "@/infrastructure/auth/better-auth";

export const { GET, POST } = authRoute;
