import type { PixelArtwork } from "@pixel-forge/shared";

/** Maximum canvas dimension to prevent browser crash from excessive memory */
const MAX_EXPORT_PX = 4096;

export function exportPng(artwork: PixelArtwork, scale: number = 1): void {
  const { width, height, pixels, palette } = artwork;

  if (width === 0 || height === 0) return;

  // Clamp scale if the resulting canvas would exceed the safe limit
  const maxScale = Math.floor(Math.min(MAX_EXPORT_PX / width, MAX_EXPORT_PX / height));
  const safeScale = Math.max(1, Math.min(scale, maxScale));

  const canvas = document.createElement("canvas");
  canvas.width = width * safeScale;
  canvas.height = height * safeScale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = palette[pixels[y][x]];
      if (!color) continue;
      ctx.fillStyle = color.hex;
      ctx.fillRect(x * safeScale, y * safeScale, safeScale, safeScale);
    }
  }

  const link = document.createElement("a");
  link.download = `pixel-forge-${artwork.id}-${safeScale}x.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
