import type { PixelArtwork } from "@pixel-forge/shared";

function getContrastColor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? "#000000" : "#ffffff";
}

const CELL_PX = 32;
const LEGEND_HEIGHT = 80;

export function exportSheet(artwork: PixelArtwork): void {
  const { width, height, pixels, palette } = artwork;

  if (width === 0 || height === 0) return;

  const gridW = width * CELL_PX;
  const gridH = height * CELL_PX;

  const canvas = document.createElement("canvas");
  canvas.width = gridW;
  canvas.height = gridH + LEGEND_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // White background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw grid cells with color codes
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = palette[pixels[y][x]];
      if (!color) continue;
      const sx = x * CELL_PX;
      const sy = y * CELL_PX;

      ctx.fillStyle = color.hex;
      ctx.fillRect(sx, sy, CELL_PX, CELL_PX);

      // Grid line
      ctx.strokeStyle = "rgba(0,0,0,0.2)";
      ctx.lineWidth = 0.5;
      ctx.strokeRect(sx, sy, CELL_PX, CELL_PX);

      // Color code
      ctx.fillStyle = getContrastColor(color.hex);
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(color.code, sx + CELL_PX / 2, sy + CELL_PX / 2);
    }
  }

  // Draw palette legend at bottom
  const legendY = gridH + 8;
  const swatchSize = 14;
  const colWidth = 60;
  const cols = Math.floor(gridW / colWidth);

  ctx.fillStyle = "#333";
  ctx.font = "bold 10px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Palette:", 4, legendY);

  palette.forEach((color, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const lx = 4 + col * colWidth;
    const ly = legendY + 14 + row * (swatchSize + 4);

    ctx.fillStyle = color.hex;
    ctx.fillRect(lx, ly, swatchSize, swatchSize);
    ctx.strokeStyle = "#999";
    ctx.strokeRect(lx, ly, swatchSize, swatchSize);

    ctx.fillStyle = "#333";
    ctx.font = "9px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`${color.code} ${color.hex}`, lx + swatchSize + 3, ly + swatchSize / 2);
  });

  const link = document.createElement("a");
  link.download = `pixel-forge-sheet-${artwork.id}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
