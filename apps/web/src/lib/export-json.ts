import type { PixelArtwork } from "@pixel-forge/shared";

export function exportJson(artwork: PixelArtwork): void {
  const data = {
    id: artwork.id,
    width: artwork.width,
    height: artwork.height,
    palette: artwork.palette.map(({ code, hex, rgb, name }) => ({ code, hex, rgb, name })),
    pixels: artwork.pixels,
    metadata: artwork.metadata,
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.download = `pixel-forge-${artwork.id}.json`;
  link.href = URL.createObjectURL(blob);
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Max allowed dimensions to prevent memory exhaustion from malicious JSON */
const MAX_IMPORT_DIMENSION = 512;
const MAX_PALETTE_SIZE = 256;

export function importJson(file: File): Promise<PixelArtwork> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result as string);
        if (!data.width || !data.height || !data.palette || !data.pixels) {
          reject(new Error("Invalid pixel art file format"));
          return;
        }

        // Validate dimensions to prevent memory exhaustion
        const width = Number(data.width);
        const height = Number(data.height);
        if (
          !Number.isInteger(width) || !Number.isInteger(height) ||
          width <= 0 || height <= 0 ||
          width > MAX_IMPORT_DIMENSION || height > MAX_IMPORT_DIMENSION
        ) {
          reject(new Error(`Dimensions must be 1-${MAX_IMPORT_DIMENSION}px. Got ${width}x${height}.`));
          return;
        }

        // Validate palette
        if (!Array.isArray(data.palette) || data.palette.length === 0 || data.palette.length > MAX_PALETTE_SIZE) {
          reject(new Error(`Palette must have 1-${MAX_PALETTE_SIZE} colors.`));
          return;
        }

        // Validate pixel grid matches declared dimensions
        if (!Array.isArray(data.pixels) || data.pixels.length !== height) {
          reject(new Error("Pixel grid height does not match declared height."));
          return;
        }
        for (let y = 0; y < height; y++) {
          if (!Array.isArray(data.pixels[y]) || data.pixels[y].length !== width) {
            reject(new Error(`Pixel row ${y} width does not match declared width.`));
            return;
          }
        }

        const artwork: PixelArtwork = {
          id: data.id || `imported_${Date.now()}`,
          width,
          height,
          palette: data.palette,
          pixels: data.pixels,
          history: [],
          metadata: data.metadata || { style: "imported", resolution: width },
        };
        resolve(artwork);
      } catch {
        reject(new Error("Failed to parse JSON file"));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}
