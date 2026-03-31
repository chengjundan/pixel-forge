import imageCompression from "browser-image-compression";

const COMPRESS_THRESHOLD = 2 * 1024 * 1024; // 2MB

export async function compressImage(file: File): Promise<File> {
  if (file.size <= COMPRESS_THRESHOLD) return file;

  return imageCompression(file, {
    maxSizeMB: 2,
    maxWidthOrHeight: 2048,
    useWebWorker: true,
  });
}
