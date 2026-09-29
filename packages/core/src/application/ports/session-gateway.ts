import type { UserContext } from "@wepaid/core/application/context";

/** How the application learns who is calling. Implemented by infrastructure (Better Auth). */
export interface SessionGateway {
  resolveUser(headers: Headers): Promise<UserContext | null>;
}
