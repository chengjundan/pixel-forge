import { jsPDF } from "jspdf";
import type { PixelArtwork } from "@pixel-forge/shared";

function getContrastColor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? "#000000" : "#ffffff";
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

export function exportPdf(artwork: PixelArtwork): void {
  const { width, height, pixels, palette } = artwork;

  if (width === 0 || height === 0) return;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const pageW = 210;
  const pageH = 297;
  const margin = 10;
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2 - 10; // leave room for page number

  const cellSize = Math.min(usableW / width, usableH / height, 6);
  const gridW = width * cellSize;
  const gridH = height * cellSize;
  const offsetX = margin + (usableW - gridW) / 2;
  const offsetY = margin + 8;

  // Title
  doc.setFontSize(12);
  doc.text(`Pixel Forge - ${artwork.id}`, margin, margin + 4);
  doc.setFontSize(6);
  doc.text(`${width}x${height} | ${palette.length} colors`, margin, margin + 8);

  // Draw grid
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = palette[pixels[y][x]];
      if (!color) continue;
      const px = offsetX + x * cellSize;
      const py = offsetY + y * cellSize;

      const [r, g, b] = hexToRgb(color.hex);
      doc.setFillColor(r, g, b);
      doc.rect(px, py, cellSize, cellSize, "F");

      // Grid line
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.1);
      doc.rect(px, py, cellSize, cellSize, "S");

      // Color code (if cell is big enough)
      if (cellSize >= 3) {
        const textColor = getContrastColor(color.hex);
        const [tr, tg, tb] = hexToRgb(textColor);
        doc.setTextColor(tr, tg, tb);
        doc.setFontSize(Math.min(cellSize * 0.6, 4));
        doc.text(color.code, px + cellSize / 2, py + cellSize / 2 + 0.5, { align: "center" });
      }
    }
  }

  // Page number on first page
  doc.setTextColor(100, 100, 100);
  doc.setFontSize(8);
  doc.text("Page 1 / 2", pageW / 2, pageH - 5, { align: "center" });

  // Page 2: Palette legend
  doc.addPage();
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(12);
  doc.text("Palette Index", margin, margin + 4);

  const swatchSize = 6;
  const colW = 45;
  const cols = Math.floor(usableW / colW);
  let startY = margin + 12;

  palette.forEach((color, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const lx = margin + col * colW;
    const ly = startY + row * (swatchSize + 3);

    const [r, g, b] = hexToRgb(color.hex);
    doc.setFillColor(r, g, b);
    doc.rect(lx, ly, swatchSize, swatchSize, "F");
    doc.setDrawColor(150, 150, 150);
    doc.rect(lx, ly, swatchSize, swatchSize, "S");

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(7);
    doc.text(`${color.code}  ${color.hex}`, lx + swatchSize + 2, ly + swatchSize / 2 + 1);
  });

  doc.setTextColor(100, 100, 100);
  doc.setFontSize(8);
  doc.text("Page 2 / 2", pageW / 2, pageH - 5, { align: "center" });

  doc.save(`pixel-forge-sheet-${artwork.id}.pdf`);
}
