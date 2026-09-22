import type { UserContext } from "@/application/context";

/** How the application learns who is calling. Implemented by infrastructure (Better Auth). */
export interface SessionGateway {
  resolveUser(headers: Headers): Promise<UserContext | null>;
}
