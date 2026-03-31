import { getConfig } from "../lib/config";
import { AppError } from "../lib/errors";

interface NsfwResult {
  isUnsafe: boolean;
  score: number;
  raw?: unknown;
}

export class NsfwService {
  private readonly config = getConfig();

  async assertSafeImage(imageUrl: string) {
    if (this.config.nsfwProvider === "disabled") {
      return;
    }

    const result = this.config.nsfwProvider === "moderatecontent"
      ? await this.checkModerateContent(imageUrl)
      : await this.checkCustomProvider(imageUrl);

    if (result.isUnsafe) {
      throw new AppError(400, "nsfw_rejected", "Uploaded image failed content safety review.");
    }
  }

  private async checkModerateContent(imageUrl: string): Promise<NsfwResult> {
    if (!this.config.nsfwApiKey) {
      throw new AppError(500, "nsfw_not_configured", "NSFW provider API key is missing.");
    }

    const endpoint = new URL(this.config.nsfwApiUrl ?? "https://api.moderatecontent.com/moderate/");
    endpoint.searchParams.set("key", this.config.nsfwApiKey);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.nsfwTimeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ url: imageUrl }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new AppError(502, "nsfw_provider_failed", "NSFW provider request failed.");
      }

      const payload = (await response.json()) as Record<string, unknown>;
      const score = this.extractModerateContentScore(payload);
      return {
        isUnsafe: score >= this.config.nsfwThreshold,
        score,
        raw: payload,
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(502, "nsfw_provider_failed", "NSFW provider request failed.");
    } finally {
      clearTimeout(timeout);
    }
  }

  private extractModerateContentScore(payload: Record<string, unknown>) {
    const candidates = [
      payload.rating_index,
      (payload.predictions as Record<string, unknown> | undefined)?.adult,
      payload.adult,
      payload.score,
    ];

    for (const candidate of candidates) {
      if (typeof candidate === "number" && Number.isFinite(candidate)) {
        if (candidate > 1) {
          return Math.min(candidate / 100, 1);
        }
        return Math.max(candidate, 0);
      }
    }

    return 0;
  }

  private async checkCustomProvider(imageUrl: string): Promise<NsfwResult> {
    if (!this.config.nsfwApiUrl) {
      throw new AppError(500, "nsfw_not_configured", "NSFW provider URL is missing.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.nsfwTimeoutMs);

    try {
      const response = await fetch(this.config.nsfwApiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(this.config.nsfwApiKey ? { Authorization: `Bearer ${this.config.nsfwApiKey}` } : {}),
        },
        body: JSON.stringify({ imageUrl }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new AppError(502, "nsfw_provider_failed", "NSFW provider request failed.");
      }

      const payload = (await response.json()) as { safe?: boolean; score?: number };
      const score = payload.score ?? 0;
      return {
        isUnsafe: payload.safe === false || score >= this.config.nsfwThreshold,
        score,
        raw: payload,
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(502, "nsfw_provider_failed", "NSFW provider request failed.");
    } finally {
      clearTimeout(timeout);
    }
  }
}
