import "server-only";

/**
 * The interface layer's handle on the application: bound use cases and the
 * session gateway, wired by the composition root in infrastructure.
 */
export { health, sessionGateway, useCases as app } from "@/infrastructure/container";
export type { UseCases } from "@wepaid/core/application/use-cases";
