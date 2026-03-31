import { Queue, QueueEvents, Worker, type Job } from "bullmq";

import type { GenerateParams, GenerateStep, ProgressMessage } from "@pixel-forge/shared";

import { getConfig } from "../lib/config";
import { createRedisClient } from "../lib/redis";
import { ProgressBroker } from "../lib/progress-broker";
import { TaskService } from "./task-service";

interface GenerateJobData {
  taskId: string;
  inputImage: string;
  params: GenerateParams;
  sessionId?: string | null;
  userId?: string | null;
}

interface DeadLetterJobData {
  taskId: string;
  failedReason: string;
  attemptsMade: number;
  originalJobData?: GenerateJobData;
  failedAt: string;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Task timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export class GenerationQueueService {
  private readonly config = getConfig();
  private readonly deadLetterQueueName = `${this.config.generationQueueName}-dead-letter`;
  private readonly queue = new Queue<GenerateJobData>(this.config.generationQueueName, {
    connection: createRedisClient(),
  });
  private readonly deadLetterQueue = new Queue<DeadLetterJobData>(this.deadLetterQueueName, {
    connection: createRedisClient(),
  });
  private readonly queueEvents = new QueueEvents(this.config.generationQueueName, {
    connection: createRedisClient(),
  });
  private worker: Worker<GenerateJobData> | null = null;

  constructor(
    private readonly taskService: TaskService,
    private readonly progressBroker: ProgressBroker,
  ) {}

  async start() {
    await Promise.all([this.queue.waitUntilReady(), this.queueEvents.waitUntilReady(), this.deadLetterQueue.waitUntilReady()]);

    this.queueEvents.on("failed", async ({ jobId, failedReason }) => {
      if (!jobId) {
        return;
      }

      const job = await this.queue.getJob(jobId);
      const attemptsMade = job?.attemptsMade ?? 0;
      const attempts = job?.opts.attempts ?? 1;

      if (attemptsMade < attempts) {
        await this.taskService.markQueued(jobId, attemptsMade, failedReason);
        return;
      }

      await this.taskService.failTask(jobId, failedReason, attemptsMade);
      await this.deadLetterQueue.add(
        "failed-generate",
        {
          taskId: jobId,
          failedReason,
          attemptsMade,
          originalJobData: job?.data,
          failedAt: new Date().toISOString(),
        },
        {
          jobId: `${jobId}:${Date.now()}`,
          removeOnComplete: 1000,
          removeOnFail: false,
        },
      );
      await this.progressBroker.publish(jobId, {
        event: "error",
        data: { error: failedReason },
      });
    });

    if (this.config.enableInlineMockWorker) {
      this.worker = new Worker<GenerateJobData>(
        this.config.generationQueueName,
        async (job) => this.processMockJob(job),
        {
          connection: createRedisClient(),
        },
      );
    }
  }

  async enqueue(jobData: GenerateJobData) {
    await this.queue.add("generate", jobData, {
      jobId: jobData.taskId,
      attempts: 2,
      backoff: {
        type: "fixed",
        delay: 1000,
      },
      removeOnComplete: 1000,
      removeOnFail: 1000,
    });
  }

  private async publishProgress(taskId: string, step: GenerateStep, progress: number) {
    const payload: ProgressMessage = {
      event: "progress",
      data: {
        step,
        progress,
      },
    };

    await this.progressBroker.publish(taskId, payload);
  }

  private async processMockJob(job: Job<GenerateJobData>) {
    const taskId = job.data.taskId;
    const attemptNumber = job.attemptsMade + 1;

    return withTimeout(
      (async () => {
        const steps: Array<{ step: GenerateStep; progress: number; delayMs: number }> = [
          { step: "analyzing", progress: 10, delayMs: 800 },
          { step: "generating", progress: 40, delayMs: 1200 },
          { step: "pixelizing", progress: 80, delayMs: 1000 },
          { step: "encoding", progress: 95, delayMs: 600 },
        ];

        await this.taskService.markProcessing(taskId, 1, attemptNumber);

        for (const entry of steps) {
          await delay(entry.delayMs);
          await this.taskService.updateProgress(taskId, entry.progress, entry.step, attemptNumber);
          await job.updateProgress(entry.progress);
          await this.publishProgress(taskId, entry.step, entry.progress);
        }

        await this.taskService.completeTask(taskId);
        await this.progressBroker.publish(taskId, {
          event: "complete",
          data: {
            previewUrl: job.data.inputImage,
          },
        });

        return { ok: true };
      })(),
      this.config.generationTimeoutMs,
    );
  }

  async stop() {
    await Promise.allSettled([
      this.worker?.close() ?? Promise.resolve(),
      this.queue.close(),
      this.deadLetterQueue.close(),
      this.queueEvents.close(),
    ]);
  }
}
