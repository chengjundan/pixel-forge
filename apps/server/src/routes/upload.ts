import type { FastifyInstance } from "fastify";

import { AppError } from "../lib/errors";
import { assertAllowedImage } from "../lib/file-signatures";
import type { ObjectStorageService } from "../lib/object-storage";
import { NsfwService } from "../services/nsfw-service";

export async function registerUploadRoutes(
  app: FastifyInstance,
  dependencies: { storage: ObjectStorageService; uploadMaxBytes: number; nsfwService: NsfwService },
) {
  app.post("/api/upload", async (request, reply) => {
    const file = await request.file();

    if (!file) {
      throw new AppError(400, "file_required", "Please provide an image file in the multipart form field named file.");
    }

    if (file.fieldname !== "file") {
      throw new AppError(400, "invalid_file_field", "Image upload field must be named file.");
    }

    const buffer = await file.toBuffer();
    if (buffer.byteLength > dependencies.uploadMaxBytes) {
      throw new AppError(413, "file_too_large", `Uploaded file must be <= ${dependencies.uploadMaxBytes} bytes.`);
    }

    const detectedType = assertAllowedImage(buffer, file.mimetype);
    const storedFile = await dependencies.storage.uploadObject({
      folder: "uploads",
      buffer,
      contentType: detectedType.mime,
      extension: detectedType.extension,
    });

    try {
      await dependencies.nsfwService.assertSafeImage(storedFile.signedUrl);
    } catch (error) {
      await dependencies.storage.deleteObject(storedFile.key).catch(() => undefined);
      throw error;
    }

    return reply.code(201).send(storedFile);
  });
}
