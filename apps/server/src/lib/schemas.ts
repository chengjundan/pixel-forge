import { z } from "zod";

function validatePixelGrid(
  pixels: number[][],
  width: number,
  height: number,
  paletteSize: number,
  ctx: z.RefinementCtx,
) {
  if (pixels.length !== height) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["pixels"],
      message: `Pixel matrix height must be exactly ${height}.`,
    });
  }

  for (const [rowIndex, row] of pixels.entries()) {
    if (row.length !== width) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pixels", rowIndex],
        message: `Pixel row ${rowIndex} must contain exactly ${width} entries.`,
      });
    }

    for (const [columnIndex, colorIndex] of row.entries()) {
      if (colorIndex >= paletteSize) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pixels", rowIndex, columnIndex],
          message: `Pixel index ${colorIndex} is out of palette bounds.`,
        });
      }
    }
  }
}

export const paletteColorSchema = z.object({
  code: z.string().min(1),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  rgb: z.tuple([
    z.number().int().min(0).max(255),
    z.number().int().min(0).max(255),
    z.number().int().min(0).max(255),
  ]),
  name: z.string().min(1).optional(),
  count: z.number().int().nonnegative().optional(),
});

export const generateParamsSchema = z.object({
  resolution: z.number().int().min(32).max(128),
  paletteSize: z.number().int().min(8).max(64),
  style: z.enum(["cute", "cool", "realistic", "chibi"]),
  structureStrength: z.number().min(0.1).max(1),
});

export const createGenerateTaskSchema = z.object({
  imageUrl: z.string().url(),
  params: generateParamsSchema,
});

export const saveArtworkSchema = z.object({
  taskId: z.string().uuid().optional(),
  title: z.string().trim().max(100).optional(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  palette: z.array(paletteColorSchema).min(1),
  pixels: z.array(z.array(z.number().int().nonnegative())).min(1),
  sourceImageUrl: z.string().url().optional(),
  isPublic: z.boolean().optional(),
  metadata: z
    .object({
      sourceImageUrl: z.string().url().optional(),
      generatedAt: z.string().datetime().optional(),
      style: z.string().min(1).optional(),
      resolution: z.number().int().positive().optional(),
      previewUrl: z.string().url().optional(),
      previewStorageKey: z.string().min(1).optional(),
      taskId: z.string().uuid().optional(),
    })
    .optional(),
}).superRefine((value, ctx) => {
  validatePixelGrid(value.pixels, value.width, value.height, value.palette.length, ctx);
});

export const updateArtworkSchema = z.object({
  title: z.string().trim().max(100).optional(),
  palette: z.array(paletteColorSchema).min(1),
  pixels: z.array(z.array(z.number().int().nonnegative())).min(1),
});

export const artworkListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(["newest", "oldest"]).default("newest"),
});

export const galleryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(["newest", "popular"]).default("newest"),
});

export const visibilitySchema = z.object({
  isPublic: z.boolean(),
});
