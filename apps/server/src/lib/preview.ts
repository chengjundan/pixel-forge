import { PNG } from "pngjs";

import type { PaletteColor } from "@pixel-forge/shared";

import { AppError } from "./errors";

function assertPixels(width: number, height: number, pixels: number[][], palette: PaletteColor[]) {
  if (pixels.length !== height) {
    throw new AppError(400, "invalid_artwork", "Pixel matrix height does not match the provided height.");
  }

  for (const row of pixels) {
    if (row.length !== width) {
      throw new AppError(400, "invalid_artwork", "Pixel matrix width does not match the provided width.");
    }

    for (const colorIndex of row) {
      if (!Number.isInteger(colorIndex) || colorIndex < 0 || colorIndex >= palette.length) {
        throw new AppError(400, "invalid_artwork", "Pixel matrix references a palette color that does not exist.");
      }
    }
  }
}

export function renderPreviewPng(pixels: number[][], palette: PaletteColor[], maxEdge: number) {
  const height = pixels.length;
  const width = pixels[0]?.length ?? 0;

  if (!width || !height) {
    throw new AppError(400, "invalid_artwork", "Pixel matrix cannot be empty.");
  }

  assertPixels(width, height, pixels, palette);

  const scale = Math.max(1, Math.floor(maxEdge / Math.max(width, height)));
  const png = new PNG({ width: width * scale, height: height * scale });

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const color = palette[pixels[y][x]];
      const [r, g, b] = color.rgb;

      for (let offsetY = 0; offsetY < scale; offsetY += 1) {
        for (let offsetX = 0; offsetX < scale; offsetX += 1) {
          const pngX = x * scale + offsetX;
          const pngY = y * scale + offsetY;
          const index = (pngY * png.width + pngX) * 4;
          png.data[index] = r;
          png.data[index + 1] = g;
          png.data[index + 2] = b;
          png.data[index + 3] = 255;
        }
      }
    }
  }

  return PNG.sync.write(png);
}
