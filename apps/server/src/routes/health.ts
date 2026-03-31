import type { FastifyInstance } from "fastify";

import { getConfig } from "../lib/config";

export async function registerHealthRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({
    status: "ok",
    timestamp: new Date().toISOString(),
    version: getConfig().appVersion,
  }));
}
