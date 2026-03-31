import type { FastifyInstance } from "fastify";

import { AppError } from "../lib/errors";
import { getConfig } from "../lib/config";
import { withTransaction } from "../lib/db";
import type { ObjectStorageService } from "../lib/object-storage";
import { renderPreviewPng } from "../lib/preview";
import { ProgressBroker } from "../lib/progress-broker";
import { artworkListQuerySchema, galleryQuerySchema, saveArtworkSchema, updateArtworkSchema, visibilitySchema } from "../lib/schemas";
import { ensureSessionId, getSessionId } from "../lib/session";
import { ArtworkService, type ArtworkActor } from "../services/artwork-service";
import { AuthService } from "../services/auth-service";
import { TaskService } from "../services/task-service";

function getActor(userId?: string | null, sessionId?: string | null): ArtworkActor {
  return {
    userId: userId ?? null,
    sessionId: sessionId ?? null,
  };
}

function assertValidPixelGrid(pixels: number[][], width: number, height: number, paletteSize: number) {
  if (pixels.length !== height) {
    throw new AppError(400, "invalid_pixels", `Pixel matrix height must be exactly ${height}.`);
  }

  for (const [rowIndex, row] of pixels.entries()) {
    if (row.length !== width) {
      throw new AppError(400, "invalid_pixels", `Pixel row ${rowIndex} must contain exactly ${width} entries.`);
    }

    for (const [columnIndex, colorIndex] of row.entries()) {
      if (colorIndex >= paletteSize) {
        throw new AppError(
          400,
          "invalid_pixels",
          `Pixel (${columnIndex}, ${rowIndex}) references palette index ${colorIndex}, but palette size is ${paletteSize}.`,
        );
      }
    }
  }
}

export async function registerArtworkRoutes(
  app: FastifyInstance,
  dependencies: {
    authService: AuthService;
    artworkService: ArtworkService;
    taskService: TaskService;
    storage: ObjectStorageService;
    progressBroker: ProgressBroker;
  },
) {
  app.post("/api/artworks", async (request, reply) => {
    const payload = saveArtworkSchema.parse(request.body);
    const sessionId = ensureSessionId(request, reply);
    const user = await dependencies.authService.authenticateRequest(request, reply);
    const config = getConfig();
    assertValidPixelGrid(payload.pixels, payload.width, payload.height, payload.palette.length);

    const task = payload.taskId ? await dependencies.taskService.getTaskOrThrow(payload.taskId) : null;
    if (task) {
      const canAccessTask = task.userId ? task.userId === user?.id : task.sessionId && task.sessionId === sessionId;
      if (!canAccessTask) {
        throw new AppError(403, "forbidden", "You do not have access to this generation task.");
      }

      if (task.artworkId) {
        throw new AppError(409, "task_already_completed", "This generation task is already linked to an artwork.");
      }

      if (task.status === "failed") {
        throw new AppError(409, "invalid_task_state", "Failed generation tasks cannot be saved as artworks.");
      }

      if (task.status !== "done") {
        throw new AppError(409, "invalid_task_state", "Only completed generation tasks can be saved as artworks.");
      }
    }

    const sourceImageUrl = task?.inputImage ?? payload.sourceImageUrl ?? payload.metadata?.sourceImageUrl;
    const metadataSourceImageUrl = task?.inputImage ?? payload.metadata?.sourceImageUrl ?? payload.sourceImageUrl;
    if ((sourceImageUrl && !dependencies.storage.isManagedUrl(sourceImageUrl))
      || (metadataSourceImageUrl && !dependencies.storage.isManagedUrl(metadataSourceImageUrl))) {
      throw new AppError(400, "invalid_source_image", "sourceImageUrl must reference an image managed by Pixel Forge.");
    }

    const previewBuffer = renderPreviewPng(payload.pixels, payload.palette, config.previewMaxEdge);
    const previewFile = await dependencies.storage.uploadObject({
      folder: "previews",
      buffer: previewBuffer,
      contentType: "image/png",
      extension: "png",
    });

    const metadata = {
      style: payload.metadata?.style ?? "custom",
      resolution: payload.metadata?.resolution ?? Math.max(payload.width, payload.height),
      generatedAt: payload.metadata?.generatedAt ?? new Date().toISOString(),
      sourceImageUrl: metadataSourceImageUrl,
      previewUrl: previewFile.url,
      previewStorageKey: previewFile.key,
      taskId: task?.id ?? payload.metadata?.taskId ?? payload.taskId,
    };
    let artwork: Awaited<ReturnType<ArtworkService["createArtwork"]>>;

    try {
      artwork = task
        ? await withTransaction(async (client) => {
            const createdArtwork = await dependencies.artworkService.createArtwork({
              userId: user?.id,
              sessionId,
              title: payload.title,
              width: payload.width,
              height: payload.height,
              palette: payload.palette,
              pixels: payload.pixels,
              metadata,
              previewUrl: previewFile.url,
              sourceImage: task.inputImage,
              isPublic: payload.isPublic,
            }, client);

            await dependencies.taskService.linkArtwork(task.id, createdArtwork.id, client);
            await dependencies.taskService.completeTask(task.id, createdArtwork.id, client);
            return createdArtwork;
          })
        : await dependencies.artworkService.createArtwork({
            userId: user?.id,
            sessionId,
            title: payload.title,
            width: payload.width,
            height: payload.height,
            palette: payload.palette,
            pixels: payload.pixels,
            metadata,
            previewUrl: previewFile.url,
            sourceImage: sourceImageUrl,
            isPublic: payload.isPublic,
          });
    } catch (error) {
      await dependencies.storage.deleteObject(previewFile.key).catch(() => undefined);
      throw error;
    }

    if (task) {
      await dependencies.progressBroker.publish(task.id, {
        event: "complete",
        data: {
          artworkId: artwork.id,
          previewUrl: artwork.previewUrl ?? undefined,
        },
      });
    }

    return reply.code(201).send(artwork);
  });

  app.get("/api/artworks", async (request, reply) => {
    const query = artworkListQuerySchema.parse(request.query);
    const user = await dependencies.authService.authenticateRequest(request, reply);
    const sessionId = user ? getSessionId(request) : ensureSessionId(request, reply);

    const result = await dependencies.artworkService.listArtworks({
      userId: user?.id,
      sessionId,
      page: query.page,
      limit: query.limit,
      sort: query.sort,
    });

    return result;
  });

  app.get<{ Params: { id: string } }>("/api/artworks/:id", async (request, reply) => {
    const user = await dependencies.authService.authenticateRequest(request, reply);
    const sessionId = getSessionId(request);
    const artwork = await dependencies.artworkService.getArtworkOrThrow(request.params.id, user?.id);
    dependencies.artworkService.assertCanView(artwork, getActor(user?.id, sessionId));
    return artwork;
  });

  app.put<{ Params: { id: string } }>("/api/artworks/:id", async (request, reply) => {
    const payload = updateArtworkSchema.parse(request.body);
    const user = await dependencies.authService.authenticateRequest(request, reply);
    const sessionId = getSessionId(request);
    const config = getConfig();

    const existing = await dependencies.artworkService.getArtworkOrThrow(request.params.id, user?.id);
    dependencies.artworkService.assertCanManage(existing, getActor(user?.id, sessionId));
    assertValidPixelGrid(payload.pixels, existing.width, existing.height, payload.palette.length);

    const previewBuffer = renderPreviewPng(payload.pixels, payload.palette, config.previewMaxEdge);
    const previewFile = await dependencies.storage.uploadObject({
      folder: "previews",
      buffer: previewBuffer,
      contentType: "image/png",
      extension: "png",
    });

    const metadata = {
      ...existing.metadata,
      previewUrl: previewFile.url,
      previewStorageKey: previewFile.key,
    };

    let updated: Awaited<ReturnType<ArtworkService["updateArtwork"]>>;

    try {
      updated = await dependencies.artworkService.updateArtwork({
        artworkId: existing.id,
        title: payload.title ?? existing.title,
        palette: payload.palette,
        pixels: payload.pixels,
        metadata,
        previewUrl: previewFile.url,
      });
    } catch (error) {
      await dependencies.storage.deleteObject(previewFile.key).catch(() => undefined);
      throw error;
    }

    if (existing.metadata.previewStorageKey) {
      await dependencies.storage.deleteObject(existing.metadata.previewStorageKey).catch(() => undefined);
    }

    return updated;
  });

  app.delete<{ Params: { id: string } }>("/api/artworks/:id", async (request, reply) => {
    const user = await dependencies.authService.authenticateRequest(request, reply);
    const sessionId = getSessionId(request);
    const existing = await dependencies.artworkService.getArtworkOrThrow(request.params.id, user?.id);
    dependencies.artworkService.assertCanManage(existing, getActor(user?.id, sessionId));

    await dependencies.artworkService.softDeleteArtwork(existing.id);

    const previewKey = existing.metadata.previewStorageKey ?? dependencies.storage.extractStorageKeyFromUrl(existing.previewUrl);
    if (previewKey) {
      await dependencies.storage.deleteObject(previewKey).catch(() => undefined);
    }

    const sourceKey = dependencies.storage.extractStorageKeyFromUrl(existing.sourceImage);
    const sourceImageStillInUse = existing.sourceImage
      ? await dependencies.artworkService.hasManagedSourceImageReferences(existing.sourceImage, { excludeArtworkId: existing.id })
      : false;
    if (sourceKey && !sourceImageStillInUse) {
      await dependencies.storage.deleteObject(sourceKey).catch(() => undefined);
    }

    return reply.code(204).send();
  });

  app.patch<{ Params: { id: string } }>("/api/artworks/:id/visibility", async (request, reply) => {
    const payload = visibilitySchema.parse(request.body);
    const user = await dependencies.authService.authenticateRequest(request, reply);
    const sessionId = getSessionId(request);
    const existing = await dependencies.artworkService.getArtworkOrThrow(request.params.id, user?.id);
    dependencies.artworkService.assertCanManage(existing, getActor(user?.id, sessionId));

    const updated = await dependencies.artworkService.setVisibility(existing.id, payload.isPublic);
    return updated;
  });

  app.get("/api/gallery", async (request, reply) => {
    const query = galleryQuerySchema.parse(request.query);
    const user = await dependencies.authService.authenticateRequest(request, reply);

    return dependencies.artworkService.listGallery({
      userId: user?.id,
      page: query.page,
      limit: query.limit,
      sort: query.sort,
    });
  });

  app.post<{ Params: { id: string } }>("/api/artworks/:id/like", async (request, reply) => {
    const user = await dependencies.authService.authenticateRequest(request, reply, { required: true });
    if (!user) {
      throw new AppError(401, "authentication_required", "Authentication is required for this endpoint.");
    }

    const artwork = await dependencies.artworkService.getArtworkOrThrow(request.params.id, user.id);

    if (!artwork.isPublic) {
      throw new AppError(403, "forbidden", "Only public artworks can be liked.");
    }

    const updated = await dependencies.artworkService.addLike(artwork.id, user.id);
    return reply.code(201).send(updated);
  });

  app.delete<{ Params: { id: string } }>("/api/artworks/:id/like", async (request, reply) => {
    const user = await dependencies.authService.authenticateRequest(request, reply, { required: true });
    if (!user) {
      throw new AppError(401, "authentication_required", "Authentication is required for this endpoint.");
    }

    const artwork = await dependencies.artworkService.getArtworkOrThrow(request.params.id, user.id);

    if (!artwork.isPublic) {
      throw new AppError(403, "forbidden", "Only public artworks can be unliked.");
    }

    const updated = await dependencies.artworkService.removeLike(artwork.id, user.id);
    return updated;
  });
}
