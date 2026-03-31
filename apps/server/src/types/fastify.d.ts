import type { AuthenticatedUser } from "@pixel-forge/shared";

declare module "fastify" {
  interface FastifyRequest {
    user?: AuthenticatedUser | null;
  }
}

export {};
