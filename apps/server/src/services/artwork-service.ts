import type { ArtworkMetadata, ArtworkRecord, PaginatedResponse, PaletteColor } from "@pixel-forge/shared";

import type { QueryExecutor } from "../lib/db";
import { query, withTransaction } from "../lib/db";
import { AppError } from "../lib/errors";

interface ArtworkRow {
  id: string;
  user_id: string | null;
  session_id: string | null;
  title: string | null;
  width: number;
  height: number;
  palette: PaletteColor[];
  pixels: number[][];
  metadata: ArtworkMetadata;
  preview_url: string | null;
  source_image: string | null;
  is_public: boolean;
  view_count: number;
  like_count: number;
  liked_by_current_user?: boolean;
  created_at: Date;
  updated_at: Date;
}

interface CountRow {
  total: string;
}

interface ExistsRow {
  exists: boolean;
}

export interface ArtworkActor {
  userId?: string | null;
  sessionId?: string | null;
}

function toArtworkRecord(row: ArtworkRow): ArtworkRecord {
  return {
    id: row.id,
    userId: row.user_id,
    sessionId: row.session_id,
    title: row.title,
    width: row.width,
    height: row.height,
    palette: row.palette,
    pixels: row.pixels,
    previewUrl: row.preview_url,
    sourceImage: row.source_image,
    isPublic: row.is_public,
    viewCount: row.view_count,
    likeCount: row.like_count,
    likedByCurrentUser: row.liked_by_current_user,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function buildPagination<T>(items: T[], page: number, limit: number, total: number): PaginatedResponse<T> {
  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export class ArtworkService {
  private isOwner(artwork: ArtworkRecord, actor: ArtworkActor) {
    if (actor.userId && artwork.userId === actor.userId) {
      return true;
    }

    if (!artwork.userId && actor.sessionId && artwork.sessionId === actor.sessionId) {
      return true;
    }

    return false;
  }

  assertCanView(artwork: ArtworkRecord, actor: ArtworkActor) {
    if (artwork.isPublic || this.isOwner(artwork, actor)) {
      return;
    }

    throw new AppError(403, "forbidden", "You do not have access to this artwork.");
  }

  assertCanManage(artwork: ArtworkRecord, actor: ArtworkActor) {
    if (this.isOwner(artwork, actor)) {
      return;
    }

    throw new AppError(403, "forbidden", "You do not have permission to manage this artwork.");
  }

  async createArtwork(input: {
    userId?: string | null;
    sessionId?: string | null;
    title?: string;
    width: number;
    height: number;
    palette: PaletteColor[];
    pixels: number[][];
    metadata: ArtworkMetadata;
    previewUrl: string;
    sourceImage?: string;
    isPublic?: boolean;
  }, executor?: QueryExecutor) {
    const result = await query<ArtworkRow>(
      `
        INSERT INTO artworks (
          user_id,
          session_id,
          title,
          width,
          height,
          palette,
          pixels,
          metadata,
          preview_url,
          source_image,
          is_public
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, $11)
        RETURNING id, user_id, session_id, title, width, height, palette, pixels, metadata,
                  preview_url, source_image, is_public, view_count, like_count, created_at, updated_at
      `,
      [
        input.userId ?? null,
        input.sessionId ?? null,
        input.title ?? null,
        input.width,
        input.height,
        JSON.stringify(input.palette),
        JSON.stringify(input.pixels),
        JSON.stringify(input.metadata),
        input.previewUrl,
        input.sourceImage ?? null,
        input.isPublic ?? false,
      ],
      executor,
    );

    return toArtworkRecord(result.rows[0]);
  }

  async getArtwork(artworkId: string, userId?: string | null) {
    const result = await query<ArtworkRow>(
      `
        SELECT a.id, a.user_id, a.session_id, a.title, a.width, a.height, a.palette, a.pixels, a.metadata,
               a.preview_url, a.source_image, a.is_public, a.view_count, a.like_count,
               CASE
                 WHEN $2::uuid IS NULL THEN FALSE
                 ELSE EXISTS (SELECT 1 FROM likes l WHERE l.artwork_id = a.id AND l.user_id = $2)
               END AS liked_by_current_user,
               a.created_at, a.updated_at
        FROM artworks a
        WHERE a.id = $1 AND a.deleted_at IS NULL
      `,
      [artworkId, userId ?? null],
    );

    return result.rows[0] ? toArtworkRecord(result.rows[0]) : null;
  }

  async getArtworkOrThrow(artworkId: string, userId?: string | null) {
    const artwork = await this.getArtwork(artworkId, userId);

    if (!artwork) {
      throw new AppError(404, "artwork_not_found", "Artwork was not found.");
    }

    return artwork;
  }

  async listArtworks(input: {
    userId?: string | null;
    sessionId?: string | null;
    page: number;
    limit: number;
    sort: "newest" | "oldest";
  }) {
    const orderBy = input.sort === "oldest" ? "a.created_at ASC" : "a.created_at DESC";
    const offset = (input.page - 1) * input.limit;

    if (input.userId) {
      const totalResult = await query<CountRow>(
        `SELECT COUNT(*)::text AS total FROM artworks a WHERE a.user_id = $1 AND a.deleted_at IS NULL`,
        [input.userId],
      );
      const rows = await query<ArtworkRow>(
        `
          SELECT a.id, a.user_id, a.session_id, a.title, a.width, a.height, a.palette, a.pixels, a.metadata,
                 a.preview_url, a.source_image, a.is_public, a.view_count, a.like_count,
                 FALSE AS liked_by_current_user, a.created_at, a.updated_at
          FROM artworks a
          WHERE a.user_id = $1 AND a.deleted_at IS NULL
          ORDER BY ${orderBy}
          LIMIT $2 OFFSET $3
        `,
        [input.userId, input.limit, offset],
      );
      return buildPagination(rows.rows.map(toArtworkRecord), input.page, input.limit, Number(totalResult.rows[0]?.total ?? 0));
    }

    if (!input.sessionId) {
      return buildPagination([], input.page, input.limit, 0);
    }

    const totalResult = await query<CountRow>(
      `SELECT COUNT(*)::text AS total FROM artworks a WHERE a.session_id = $1 AND a.user_id IS NULL AND a.deleted_at IS NULL`,
      [input.sessionId],
    );
    const rows = await query<ArtworkRow>(
      `
        SELECT a.id, a.user_id, a.session_id, a.title, a.width, a.height, a.palette, a.pixels, a.metadata,
               a.preview_url, a.source_image, a.is_public, a.view_count, a.like_count,
               FALSE AS liked_by_current_user, a.created_at, a.updated_at
        FROM artworks a
        WHERE a.session_id = $1 AND a.user_id IS NULL AND a.deleted_at IS NULL
        ORDER BY ${orderBy}
        LIMIT $2 OFFSET $3
      `,
      [input.sessionId, input.limit, offset],
    );
    return buildPagination(rows.rows.map(toArtworkRecord), input.page, input.limit, Number(totalResult.rows[0]?.total ?? 0));
  }

  async listGallery(input: {
    userId?: string | null;
    page: number;
    limit: number;
    sort: "newest" | "popular";
  }) {
    const orderBy = input.sort === "popular" ? "a.like_count DESC, a.created_at DESC" : "a.created_at DESC";
    const offset = (input.page - 1) * input.limit;

    const totalResult = await query<CountRow>(
      `SELECT COUNT(*)::text AS total FROM artworks a WHERE a.is_public = TRUE AND a.deleted_at IS NULL`,
    );
    const rows = await query<ArtworkRow>(
      `
        SELECT a.id, a.user_id, a.session_id, a.title, a.width, a.height, a.palette, a.pixels, a.metadata,
               a.preview_url, a.source_image, a.is_public, a.view_count, a.like_count,
               CASE
                 WHEN $1::uuid IS NULL THEN FALSE
                 ELSE EXISTS (SELECT 1 FROM likes l WHERE l.artwork_id = a.id AND l.user_id = $1)
               END AS liked_by_current_user,
               a.created_at, a.updated_at
        FROM artworks a
        WHERE a.is_public = TRUE AND a.deleted_at IS NULL
        ORDER BY ${orderBy}
        LIMIT $2 OFFSET $3
      `,
      [input.userId ?? null, input.limit, offset],
    );

    return buildPagination(rows.rows.map(toArtworkRecord), input.page, input.limit, Number(totalResult.rows[0]?.total ?? 0));
  }

  async updateArtwork(input: {
    artworkId: string;
    title?: string | null;
    palette: PaletteColor[];
    pixels: number[][];
    metadata: ArtworkMetadata;
    previewUrl: string;
  }, executor?: QueryExecutor) {
    const result = await query<ArtworkRow>(
      `
        UPDATE artworks
        SET title = $2,
            palette = $3::jsonb,
            pixels = $4::jsonb,
            metadata = $5::jsonb,
            preview_url = $6
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING id, user_id, session_id, title, width, height, palette, pixels, metadata,
                  preview_url, source_image, is_public, view_count, like_count, created_at, updated_at
      `,
      [input.artworkId, input.title ?? null, JSON.stringify(input.palette), JSON.stringify(input.pixels), JSON.stringify(input.metadata), input.previewUrl],
      executor,
    );

    if (!result.rows[0]) {
      throw new AppError(404, "artwork_not_found", "Artwork was not found.");
    }

    return toArtworkRecord(result.rows[0]);
  }

  async softDeleteArtwork(artworkId: string, executor?: QueryExecutor) {
    const result = await query<ArtworkRow>(
      `
        UPDATE artworks
        SET deleted_at = NOW(), is_public = FALSE
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING id, user_id, session_id, title, width, height, palette, pixels, metadata,
                  preview_url, source_image, is_public, view_count, like_count, created_at, updated_at
      `,
      [artworkId],
      executor,
    );

    if (!result.rows[0]) {
      throw new AppError(404, "artwork_not_found", "Artwork was not found.");
    }

    return toArtworkRecord(result.rows[0]);
  }

  async setVisibility(artworkId: string, isPublic: boolean, executor?: QueryExecutor) {
    const result = await query<ArtworkRow>(
      `
        UPDATE artworks
        SET is_public = $2
        WHERE id = $1 AND deleted_at IS NULL
        RETURNING id, user_id, session_id, title, width, height, palette, pixels, metadata,
                  preview_url, source_image, is_public, view_count, like_count, created_at, updated_at
      `,
      [artworkId, isPublic],
      executor,
    );

    if (!result.rows[0]) {
      throw new AppError(404, "artwork_not_found", "Artwork was not found.");
    }

    return toArtworkRecord(result.rows[0]);
  }

  async addLike(artworkId: string, userId: string) {
    return withTransaction(async (client) => {
      const insertResult = await query(
        `INSERT INTO likes (user_id, artwork_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, artworkId],
        client,
      );

      if ((insertResult.rowCount ?? 0) > 0) {
        await query(
          `UPDATE artworks SET like_count = like_count + 1 WHERE id = $1 AND deleted_at IS NULL`,
          [artworkId],
          client,
        );
      }

      const result = await query<ArtworkRow>(
        `
          SELECT a.id, a.user_id, a.session_id, a.title, a.width, a.height, a.palette, a.pixels, a.metadata,
                 a.preview_url, a.source_image, a.is_public, a.view_count, a.like_count,
                 TRUE AS liked_by_current_user, a.created_at, a.updated_at
          FROM artworks a
          WHERE a.id = $1 AND a.deleted_at IS NULL
        `,
        [artworkId],
        client,
      );

      if (!result.rows[0]) {
        throw new AppError(404, "artwork_not_found", "Artwork was not found.");
      }

      return toArtworkRecord(result.rows[0]);
    });
  }

  async removeLike(artworkId: string, userId: string) {
    return withTransaction(async (client) => {
      const deleteResult = await query(
        `DELETE FROM likes WHERE user_id = $1 AND artwork_id = $2`,
        [userId, artworkId],
        client,
      );

      if ((deleteResult.rowCount ?? 0) > 0) {
        await query(
          `UPDATE artworks SET like_count = GREATEST(like_count - 1, 0) WHERE id = $1 AND deleted_at IS NULL`,
          [artworkId],
          client,
        );
      }

      const result = await query<ArtworkRow>(
        `
          SELECT a.id, a.user_id, a.session_id, a.title, a.width, a.height, a.palette, a.pixels, a.metadata,
                 a.preview_url, a.source_image, a.is_public, a.view_count, a.like_count,
                 FALSE AS liked_by_current_user, a.created_at, a.updated_at
          FROM artworks a
          WHERE a.id = $1 AND a.deleted_at IS NULL
        `,
        [artworkId],
        client,
      );

      if (!result.rows[0]) {
        throw new AppError(404, "artwork_not_found", "Artwork was not found.");
      }

      return toArtworkRecord(result.rows[0]);
    });
  }

  async hasManagedSourceImageReferences(sourceImage: string, options?: { excludeArtworkId?: string }) {
    const result = await query<ExistsRow>(
      `
        SELECT EXISTS (
          SELECT 1
          FROM artworks a
          WHERE a.source_image = $1
            AND a.deleted_at IS NULL
            AND ($2::uuid IS NULL OR a.id <> $2)
        ) OR EXISTS (
          SELECT 1
          FROM generation_tasks gt
          WHERE gt.input_image = $1
            AND gt.status IN ('queued', 'processing', 'done')
        ) AS exists
      `,
      [sourceImage, options?.excludeArtworkId ?? null],
    );

    return result.rows[0]?.exists ?? false;
  }
}
