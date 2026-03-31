import { getConfig } from "../lib/config";
import { createRedisClient } from "../lib/redis";
import { AppError } from "../lib/errors";
import { TaskService } from "./task-service";

export class RateLimitService {
  private readonly redis = createRedisClient();

  constructor(private readonly taskService: TaskService) {}

  private buildGuestIpKey(ip: string) {
    return `rate-limit:guest:${new Date().toISOString().slice(0, 10)}:${ip}`;
  }

  private secondsUntilNextUtcDay() {
    const now = new Date();
    const nextDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    return Math.max(1, Math.ceil((nextDay.getTime() - now.getTime()) / 1000));
  }

  private async getGuestIpCount(ip?: string | null) {
    if (!ip) {
      return 0;
    }

    const value = await this.redis.get(this.buildGuestIpKey(ip));
    return Number(value ?? 0);
  }

  async assertCanGenerate(input: { userId?: string | null; sessionId?: string | null; ip?: string | null }) {
    const config = getConfig();

    if (input.userId) {
      const currentCount = await this.taskService.countUserTasksToday(input.userId);
      if (currentCount >= config.userDailyGenerateLimit) {
        throw new AppError(
          429,
          "rate_limit_exceeded",
          `Authenticated users can create up to ${config.userDailyGenerateLimit} generation tasks per day.`,
        );
      }
      return;
    }

    if (!input.sessionId) {
      throw new AppError(400, "session_required", "Session is required for guest generation requests.");
    }

    const currentCount = await this.taskService.countSessionTasksToday(input.sessionId);
    const ipCount = await this.getGuestIpCount(input.ip);
    if (Math.max(currentCount, ipCount) >= config.guestDailyGenerateLimit) {
      throw new AppError(
        429,
        "rate_limit_exceeded",
        `Guest users can create up to ${config.guestDailyGenerateLimit} generation tasks per day.`,
      );
    }
  }

  async recordSuccessfulGenerate(input: { userId?: string | null; ip?: string | null }) {
    if (input.userId || !input.ip) {
      return;
    }

    const key = this.buildGuestIpKey(input.ip);
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, this.secondsUntilNextUtcDay());
    }
  }

  async stop() {
    await this.redis.quit();
  }
}
