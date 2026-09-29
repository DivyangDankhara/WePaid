import "server-only";

import type { SessionGateway } from "@wepaid/core/application/ports/session-gateway";
import type { UserContext } from "@wepaid/core/application/context";
import { auth } from "@/infrastructure/auth/better-auth";

/**
 * Resolves the caller from request headers via Better Auth. Works for the web
 * (session cookie) and native apps (`Authorization: Bearer <token>`).
 */
export const betterAuthSessionGateway: SessionGateway = {
  async resolveUser(headers: Headers): Promise<UserContext | null> {
    const session = await auth.api.getSession({ headers });
    if (!session) return null;
    return { userId: session.user.id, user: { id: session.user.id, name: session.user.name, email: session.user.email } };
  },
};
