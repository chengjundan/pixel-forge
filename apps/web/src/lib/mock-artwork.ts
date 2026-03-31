import type { PixelArtwork, PaletteColor } from "@pixel-forge/shared";

const MOCK_PALETTE: PaletteColor[] = [
  { code: "W1", hex: "#ffffff", rgb: [255, 255, 255], count: 0 },
  { code: "K1", hex: "#1a1a2e", rgb: [26, 26, 46], count: 0 },
  { code: "F3", hex: "#e8b896", rgb: [232, 184, 150], count: 0 },
  { code: "F7", hex: "#c68c5a", rgb: [198, 140, 90], count: 0 },
  { code: "R3", hex: "#e84057", rgb: [232, 64, 87], count: 0 },
  { code: "R8", hex: "#8c1a30", rgb: [140, 26, 48], count: 0 },
  { code: "B3", hex: "#4a90d9", rgb: [74, 144, 217], count: 0 },
  { code: "B8", hex: "#1a3a6e", rgb: [26, 58, 110], count: 0 },
  { code: "Y2", hex: "#f0d060", rgb: [240, 208, 96], count: 0 },
  { code: "Y6", hex: "#a08030", rgb: [160, 128, 48], count: 0 },
  { code: "G3", hex: "#50c878", rgb: [80, 200, 120], count: 0 },
  { code: "G8", hex: "#2a6040", rgb: [42, 96, 64], count: 0 },
  { code: "H3", hex: "#a0a0b0", rgb: [160, 160, 176], count: 0 },
  { code: "H8", hex: "#505060", rgb: [80, 80, 96], count: 0 },
  { code: "P3", hex: "#b060d0", rgb: [176, 96, 208], count: 0 },
  { code: "O3", hex: "#f0a050", rgb: [240, 160, 80], count: 0 },
];

function generateMockPixels(width: number, height: number, paletteSize: number): number[][] {
  const pixels: number[][] = [];
  // Generate a simple pattern for demonstration
  for (let y = 0; y < height; y++) {
    const row: number[] = [];
    for (let x = 0; x < width; x++) {
      const cx = x - width / 2;
      const cy = y - height / 2;
      const dist = Math.sqrt(cx * cx + cy * cy);
      const maxDist = Math.sqrt((width / 2) ** 2 + (height / 2) ** 2);
      // Create a radial gradient-like pattern
      const idx = Math.floor((dist / maxDist) * paletteSize) % paletteSize;
      row.push(idx);
    }
    pixels.push(row);
  }
  return pixels;
}

export function createMockArtwork(id?: string): PixelArtwork {
  const width = 32;
  const height = 32;
  const palette = MOCK_PALETTE.slice(0, 16);
  const pixels = generateMockPixels(width, height, palette.length);

  // Count pixels per color
  const counts = new Array(palette.length).fill(0);
  for (const row of pixels) {
    for (const idx of row) counts[idx]++;
  }
  palette.forEach((c, i) => (c.count = counts[i]));

  return {
    id: id || `mock_${Date.now()}`,
    width,
    height,
    palette,
    pixels,
    history: [],
    metadata: {
      style: "cute",
      resolution: width,
      generatedAt: new Date().toISOString(),
    },
  };
}
