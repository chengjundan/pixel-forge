import type { PixelArtwork } from "@pixel-forge/shared";

/** Sanitize hex color to prevent SVG attribute injection */
function sanitizeHex(hex: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(hex) ? hex : "#000000";
}

export function exportSvg(artwork: PixelArtwork): void {
  const { width, height, pixels, palette } = artwork;

  if (width === 0 || height === 0) return;

  const cellSize = 10;
  const svgW = width * cellSize;
  const svgH = height * cellSize;

  const rects: string[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = palette[pixels[y][x]];
      if (!color) continue;
      rects.push(
        `<rect x="${x * cellSize}" y="${y * cellSize}" width="${cellSize}" height="${cellSize}" fill="${sanitizeHex(color.hex)}"/>`
      );
    }
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" shape-rendering="crispEdges">
${rects.join("\n")}
</svg>`;

  const blob = new Blob([svg], { type: "image/svg+xml" });
  const link = document.createElement("a");
  link.download = `pixel-forge-${artwork.id}.svg`;
  link.href = URL.createObjectURL(blob);
  link.click();
  URL.revokeObjectURL(link.href);
}
