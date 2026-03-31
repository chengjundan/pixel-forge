import type { GenerateParams, GenerateTaskRecord, GenerateStep } from "@pixel-forge/shared";

import type { QueryExecutor } from "../lib/db";
import { query } from "../lib/db";
import { AppError } from "../lib/errors";

interface GenerationTaskRow {
  id: string;
  user_id: string | null;
  session_id: string | null;
  input_image: string;
  params: GenerateParams;
  status: GenerateTaskRecord["status"];
  progress: number;
  error_message: string | null;
  artwork_id: string | null;
  preview_url: string | null;
  attempts: number;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
}

function toTaskRecord(row: GenerationTaskRow): GenerateTaskRecord {
  return {
    id: row.id,
    userId: row.user_id,
    sessionId: row.session_id,
    inputImage: row.input_image,
    params: row.params,
    status: row.status,
    progress: row.progress,
    errorMessage: row.error_message,
    artworkId: row.artwork_id,
    previewUrl: row.preview_url,
    attempts: row.attempts,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    completedAt: row.completed_at ? row.completed_at.toISOString() : null,
  };
}

export class TaskService {
  async createTask(input: {
    userId?: string | null;
    sessionId?: string | null;
    inputImage: string;
    params: GenerateParams;
  }, executor?: QueryExecutor) {
    const result = await query<GenerationTaskRow>(
      `
        INSERT INTO generation_tasks (user_id, session_id, input_image, params)
        VALUES ($1, $2, $3, $4::jsonb)
        RETURNING id, user_id, session_id, input_image, params, status, progress, error_message, artwork_id,
                  NULL::text AS preview_url, attempts, created_at, updated_at, completed_at
      `,
      [input.userId ?? null, input.sessionId ?? null, input.inputImage, JSON.stringify(input.params)],
      executor,
    );

    return toTaskRecord(result.rows[0]);
  }

  async getTask(taskId: string) {
    const result = await query<GenerationTaskRow>(
      `
        SELECT gt.id, gt.user_id, gt.session_id, gt.input_image, gt.params, gt.status, gt.progress,
               gt.error_message, gt.artwork_id, a.preview_url, gt.attempts, gt.created_at, gt.updated_at, gt.completed_at
        FROM generation_tasks gt
        LEFT JOIN artworks a ON a.id = gt.artwork_id
        WHERE gt.id = $1
      `,
      [taskId],
    );

    return result.rows[0] ? toTaskRecord(result.rows[0]) : null;
  }

  async getTaskOrThrow(taskId: string) {
    const task = await this.getTask(taskId);

    if (!task) {
      throw new AppError(404, "task_not_found", "Generation task was not found.");
    }

    return task;
  }

  async markProcessing(taskId: string, progress: number, attempts: number, executor?: QueryExecutor) {
    await query(
      `
        UPDATE generation_tasks
        SET status = 'processing', progress = $2, attempts = GREATEST(attempts, $3), error_message = NULL
        WHERE id = $1
      `,
      [taskId, progress, attempts],
      executor,
    );
  }

  async updateProgress(taskId: string, progress: number, _step: GenerateStep, attempts: number, executor?: QueryExecutor) {
    await query(
      `
        UPDATE generation_tasks
        SET status = 'processing', progress = $2, attempts = GREATEST(attempts, $3)
        WHERE id = $1
      `,
      [taskId, progress, attempts],
      executor,
    );
  }

  async markQueued(taskId: string, attempts: number, message?: string, executor?: QueryExecutor) {
    await query(
      `
        UPDATE generation_tasks
        SET status = 'queued', error_message = $2, attempts = GREATEST(attempts, $3)
        WHERE id = $1
      `,
      [taskId, message ?? null, attempts],
      executor,
    );
  }

  async completeTask(taskId: string, artworkId?: string, executor?: QueryExecutor) {
    await query(
      `
        UPDATE generation_tasks
        SET status = 'done', progress = 100, artwork_id = COALESCE($2, artwork_id), error_message = NULL, completed_at = NOW()
        WHERE id = $1
      `,
      [taskId, artworkId ?? null],
      executor,
    );
  }

  async failTask(taskId: string, message: string, attempts: number, executor?: QueryExecutor) {
    await query(
      `
        UPDATE generation_tasks
        SET status = 'failed', error_message = $2, attempts = GREATEST(attempts, $3), completed_at = NOW()
        WHERE id = $1
      `,
      [taskId, message, attempts],
      executor,
    );
  }

  async linkArtwork(taskId: string, artworkId: string, executor?: QueryExecutor) {
    await query(`UPDATE generation_tasks SET artwork_id = $2 WHERE id = $1`, [taskId, artworkId], executor);
  }

  async countSessionTasksToday(sessionId: string) {
    const result = await query<{ total: string }>(
      `
        SELECT COUNT(*)::text AS total
        FROM generation_tasks
        WHERE session_id = $1
          AND created_at >= date_trunc('day', NOW())
      `,
      [sessionId],
    );

    return Number(result.rows[0]?.total ?? 0);
  }

  async countUserTasksToday(userId: string) {
    const result = await query<{ total: string }>(
      `
        SELECT COUNT(*)::text AS total
        FROM generation_tasks
        WHERE user_id = $1
          AND created_at >= date_trunc('day', NOW())
      `,
      [userId],
    );

    return Number(result.rows[0]?.total ?? 0);
  }
}
