import { AppError } from "./errors";

interface DetectedImageType {
  mime: "image/jpeg" | "image/png" | "image/webp";
  extension: "jpg" | "png" | "webp";
}

function normalizeMime(mime?: string) {
  if (!mime) {
    return undefined;
  }

  return mime === "image/jpg" ? "image/jpeg" : mime;
}

export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", extension: "png" };
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", extension: "webp" };
  }

  return null;
}

export function assertAllowedImage(buffer: Buffer, mimeType?: string) {
  const detected = detectImageType(buffer);

  if (!detected) {
    throw new AppError(400, "invalid_file_type", "Only JPG, PNG and WebP images are allowed.");
  }

  const normalizedMimeType = normalizeMime(mimeType);
  if (normalizedMimeType && normalizedMimeType !== detected.mime) {
    throw new AppError(400, "file_signature_mismatch", "Uploaded file header does not match the declared MIME type.");
  }

  return detected;
}
