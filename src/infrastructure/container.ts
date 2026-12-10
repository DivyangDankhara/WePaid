import "server-only";

import { createUseCases } from "@wepaid/core/application/use-cases";
import { betterAuthSessionGateway } from "@/infrastructure/auth/session-gateway";
import { checkDatabase, checkHealth } from "@/infrastructure/db/health";
import { drizzleRepositories } from "@/infrastructure/repositories";

/**
 * Composition root. The only place that knows which concrete implementations
 * exist. Transports (server actions, HTTP controllers) and web screens get the
 * application through here — never by importing a repository directly.
 */
export const repositories = drizzleRepositories;
export const sessionGateway = betterAuthSessionGateway;
export const useCases = createUseCases(repositories);
export const health = { database: checkDatabase, report: checkHealth };
