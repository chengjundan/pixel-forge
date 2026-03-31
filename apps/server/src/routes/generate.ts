import type { FastifyInstance } from "fastify";

import { AppError } from "../lib/errors";
import type { ObjectStorageService } from "../lib/object-storage";
import { ProgressBroker } from "../lib/progress-broker";
import { createGenerateTaskSchema } from "../lib/schemas";
import { ensureSessionId, getSessionId } from "../lib/session";
import { AuthService } from "../services/auth-service";
import { GenerationQueueService } from "../services/generation-queue";
import { RateLimitService } from "../services/rate-limit-service";
import { TaskService } from "../services/task-service";

export async function registerGenerateRoutes(
  app: FastifyInstance,
  dependencies: {
    authService: AuthService;
    taskService: TaskService;
    queueService: GenerationQueueService;
    rateLimitService: RateLimitService;
    progressBroker: ProgressBroker;
    storage: ObjectStorageService;
  },
) {
  app.post("/api/generate", async (request, reply) => {
    const payload = createGenerateTaskSchema.parse(request.body);
    if (!dependencies.storage.isManagedUrl(payload.imageUrl)) {
      throw new AppError(400, "invalid_image_url", "imageUrl must reference an uploaded image managed by Pixel Forge.");
    }

    const sessionId = ensureSessionId(request, reply);
    const user = await dependencies.authService.authenticateRequest(request, reply);

    await dependencies.rateLimitService.assertCanGenerate({
      userId: user?.id,
      sessionId,
      ip: request.ip,
    });

    const task = await dependencies.taskService.createTask({
      userId: user?.id,
      sessionId,
      inputImage: payload.imageUrl,
      params: payload.params,
    });

    await dependencies.rateLimitService.recordSuccessfulGenerate({
      userId: user?.id,
      ip: request.ip,
    });

    try {
      await dependencies.queueService.enqueue({
        taskId: task.id,
        inputImage: payload.imageUrl,
        params: payload.params,
        sessionId,
        userId: user?.id,
      });
    } catch (error) {
      await dependencies.taskService.failTask(task.id, "Generation task could not be enqueued.", task.attempts);
      request.log.error(error);
      throw new AppError(502, "queue_unavailable", "Generation service is temporarily unavailable.");
    }

    return reply.code(202).send({
      taskId: task.id,
      status: task.status,
      estimatedWaitSeconds: 15,
    });
  });

  app.get<{ Params: { taskId: string } }>("/api/generate/:taskId", async (request, reply) => {
    const user = await dependencies.authService.authenticateRequest(request, reply);
    const sessionId = getSessionId(request);
    const task = await dependencies.taskService.getTaskOrThrow(request.params.taskId);

    const canAccess = task.userId ? task.userId === user?.id : task.sessionId && task.sessionId === sessionId;
    if (!canAccess) {
      throw new AppError(403, "forbidden", "You do not have access to this generation task.");
    }

    return task;
  });

  app.get<{ Params: { taskId: string } }>(
    "/ws/generate/:taskId",
    { websocket: true },
    async (connection, request) => {
      try {
        const user = await dependencies.authService.authenticateRequest(request, null);
        const sessionId = getSessionId(request);
        const task = await dependencies.taskService.getTask(request.params.taskId);

        if (!task) {
          connection.socket.send(JSON.stringify({ event: "error", data: { error: "Generation task was not found." } }));
          connection.socket.close();
          return;
        }

        const canAccess = task.userId ? task.userId === user?.id : task.sessionId && task.sessionId === sessionId;
        if (!canAccess) {
          connection.socket.send(JSON.stringify({ event: "error", data: { error: "You do not have access to this generation task." } }));
          connection.socket.close();
          return;
        }

        if (task.status === "done") {
          connection.socket.send(
            JSON.stringify({
              event: "complete",
              data: {
                artworkId: task.artworkId ?? undefined,
                previewUrl: task.previewUrl ?? undefined,
              },
            }),
          );
        } else if (task.status === "failed") {
          connection.socket.send(JSON.stringify({ event: "error", data: { error: task.errorMessage ?? "Task failed." } }));
        } else {
          connection.socket.send(
            JSON.stringify({
              event: "progress",
              data: {
                progress: task.progress,
              },
            }),
          );
        }

        const unsubscribe = dependencies.progressBroker.subscribe(request.params.taskId, (message) => {
          if (connection.socket.readyState === connection.socket.OPEN) {
            connection.socket.send(JSON.stringify(message));
          }
        });

        connection.socket.once("close", unsubscribe);
        connection.socket.once("error", unsubscribe);
      } catch (error) {
        const message = error instanceof AppError ? error.message : "WebSocket subscription failed.";
        connection.socket.send(JSON.stringify({ event: "error", data: { error: message } }));
        connection.socket.close();
      }
    },
  );
}
