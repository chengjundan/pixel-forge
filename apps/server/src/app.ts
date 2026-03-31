import fs from "node:fs/promises";

import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import staticPlugin from "@fastify/static";
import websocket from "@fastify/websocket";
import Fastify from "fastify";
import { ZodError } from "zod";

import { getConfig } from "./lib/config";
import { closeDb } from "./lib/db";
import { AppError } from "./lib/errors";
import { runMigrations } from "./lib/migrations";
import { getObjectStorageService } from "./lib/object-storage";
import { ProgressBroker } from "./lib/progress-broker";
import { registerAuthRoutes } from "./routes/auth";
import { registerArtworkRoutes } from "./routes/artworks";
import { registerGenerateRoutes } from "./routes/generate";
import { registerHealthRoutes } from "./routes/health";
import { registerUploadRoutes } from "./routes/upload";
import { ArtworkService } from "./services/artwork-service";
import { AuthService } from "./services/auth-service";
import { GenerationQueueService } from "./services/generation-queue";
import { NsfwService } from "./services/nsfw-service";
import { RateLimitService } from "./services/rate-limit-service";
import { TaskService } from "./services/task-service";

export async function buildApp() {
  const config = getConfig();

  if (config.autoMigrate) {
    await runMigrations();
  }

  if (config.storageProvider === "local") {
    await fs.mkdir(config.storageLocalDir, { recursive: true });
  }

  const progressBroker = new ProgressBroker();
  await progressBroker.start();

  const authService = new AuthService();
  const taskService = new TaskService();
  const artworkService = new ArtworkService();
  const rateLimitService = new RateLimitService(taskService);
  const nsfwService = new NsfwService();
  const storage = getObjectStorageService();
  const queueService = new GenerationQueueService(taskService, progressBroker);
  await queueService.start();

  const app = Fastify({
    logger: true,
    bodyLimit: config.requestBodyLimitBytes,
  });

  await app.register(cors, {
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }

      callback(null, config.corsAllowedOrigins.includes(origin));
    },
    credentials: true,
    exposedHeaders: ["x-token-refresh"],
  });
  await app.register(cookie);
  await app.register(multipart, {
    limits: {
      fileSize: config.uploadMaxBytes,
      files: 1,
    },
  });
  await app.register(websocket);

  if (config.storageProvider === "local") {
    await app.register(staticPlugin, {
      root: config.storageLocalDir,
      prefix: `${config.storagePublicPrefix}/`,
      decorateReply: false,
    });
  }

  app.setNotFoundHandler((_request, reply) => {
    reply.code(404).send({
      error: "not_found",
      message: "Requested resource was not found.",
    });
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({ error: error.error, message: error.message });
    }

    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: "validation_error",
        message: error.errors.map((item) => `${item.path.join(".") || "body"}: ${item.message}`).join("; "),
      });
    }

    if (["FST_REQ_FILE_TOO_LARGE", "FST_ERR_CTP_BODY_TOO_LARGE"].includes((error as { code?: string }).code ?? "")) {
      return reply.code(413).send({
        error: "payload_too_large",
        message: `Request payload must be <= ${config.requestBodyLimitBytes} bytes.`,
      });
    }

    request.log.error(error);
    return reply.code(500).send({
      error: "internal_error",
      message: "Internal server error.",
    });
  });

  await registerHealthRoutes(app);
  await registerAuthRoutes(app, { authService });
  await registerUploadRoutes(app, { storage, uploadMaxBytes: config.uploadMaxBytes, nsfwService });
  await registerGenerateRoutes(app, {
    authService,
    taskService,
    queueService,
    rateLimitService,
    progressBroker,
    storage,
  });
  await registerArtworkRoutes(app, {
    authService,
    artworkService,
    taskService,
    storage,
    progressBroker,
  });

  app.addHook("onClose", async () => {
    await queueService.stop();
    await rateLimitService.stop();
    await progressBroker.stop();
    await closeDb();
  });

  return app;
}
