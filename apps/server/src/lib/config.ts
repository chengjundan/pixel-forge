import path from "node:path";

import { z } from "zod";

const envBoolean = z.preprocess((value) => {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return value !== 0;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    if (["true", "1", "yes", "on"].includes(normalized)) {
      return true;
    }

    if (["false", "0", "no", "off", ""].includes(normalized)) {
      return false;
    }
  }

  return value;
}, z.boolean());

const optionalString = z.string().optional().transform((value) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
});

const optionalUrl = z
  .union([z.string().url(), z.literal("")])
  .optional()
  .transform((value) => (typeof value === "string" && value.length > 0 ? value : undefined));

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_VERSION: z.string().default("0.1.0"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().positive().default(3001),
  PUBLIC_BASE_URL: z.string().url().default("http://localhost:3001"),
  AUTH_SUCCESS_REDIRECT_URL: optionalUrl,
  DATABASE_URL: z.string().min(1),
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),
  DB_POOL_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  DB_SSL_ENABLED: envBoolean.default(false),
  DB_SSL_REJECT_UNAUTHORIZED: envBoolean.default(true),
  REDIS_URL: z.string().min(1),
  REDIS_TLS_ENABLED: envBoolean.default(false),
  SESSION_COOKIE_NAME: z.string().default("pf_session"),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  REQUEST_BODY_LIMIT_BYTES: z.coerce.number().int().positive().default(12 * 1024 * 1024),
  STORAGE_PROVIDER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("storage"),
  STORAGE_PUBLIC_PREFIX: z.string().default("/storage"),
  S3_BUCKET: optionalString,
  S3_REGION: z.string().default("us-east-1"),
  S3_ENDPOINT: optionalUrl,
  S3_ACCESS_KEY_ID: optionalString,
  S3_SECRET_ACCESS_KEY: optionalString,
  ENABLE_INLINE_MOCK_WORKER: envBoolean.default(true),
  GENERATION_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),
  GENERATION_QUEUE_NAME: z.string().default("pixel-forge-generation"),
  GUEST_DAILY_GENERATE_LIMIT: z.coerce.number().int().positive().default(3),
  USER_DAILY_GENERATE_LIMIT: z.coerce.number().int().positive().default(20),
  PREVIEW_MAX_EDGE: z.coerce.number().int().positive().default(256),
  AUTO_MIGRATE: envBoolean.default(true),
  JWT_SECRET: z.string().min(8),
  JWT_EXPIRES_IN: z.string().default("7d"),
  JWT_REFRESH_THRESHOLD_SECONDS: z.coerce.number().int().positive().default(86400),
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  GOOGLE_CALLBACK_URL: optionalUrl,
  GITHUB_CLIENT_ID: optionalString,
  GITHUB_CLIENT_SECRET: optionalString,
  GITHUB_CALLBACK_URL: optionalUrl,
  NSFW_PROVIDER: z.enum(["disabled", "moderatecontent", "custom"]).default("disabled"),
  NSFW_API_URL: optionalString,
  NSFW_API_KEY: optionalString,
  NSFW_THRESHOLD: z.coerce.number().min(0).max(1).default(0.5),
  NSFW_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  OAUTH_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
  CORS_ALLOWED_ORIGINS: optionalString,
});

export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  appVersion: string;
  host: string;
  port: number;
  publicBaseUrl: string;
  authSuccessRedirectUrl?: string;
  databaseUrl: string;
  dbPoolMax: number;
  dbPoolIdleTimeoutMs: number;
  dbSslEnabled: boolean;
  dbSslRejectUnauthorized: boolean;
  redisUrl: string;
  redisTlsEnabled: boolean;
  sessionCookieName: string;
  uploadMaxBytes: number;
  requestBodyLimitBytes: number;
  storageProvider: "local" | "s3";
  storageLocalDir: string;
  storagePublicPrefix: string;
  s3Bucket?: string;
  s3Region: string;
  s3Endpoint?: string;
  s3AccessKeyId?: string;
  s3SecretAccessKey?: string;
  enableInlineMockWorker: boolean;
  generationTimeoutMs: number;
  generationQueueName: string;
  guestDailyGenerateLimit: number;
  userDailyGenerateLimit: number;
  previewMaxEdge: number;
  autoMigrate: boolean;
  jwtSecret: string;
  jwtExpiresIn: string;
  jwtRefreshThresholdSeconds: number;
  googleClientId?: string;
  googleClientSecret?: string;
  googleCallbackUrl?: string;
  githubClientId?: string;
  githubClientSecret?: string;
  githubCallbackUrl?: string;
  nsfwProvider: "disabled" | "moderatecontent" | "custom";
  nsfwApiUrl?: string;
  nsfwApiKey?: string;
  nsfwThreshold: number;
  nsfwTimeoutMs: number;
  oauthRequestTimeoutMs: number;
  corsAllowedOrigins: string[];
}

let cachedConfig: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const env = rawEnvSchema.parse(process.env);
  const publicBaseUrl = env.PUBLIC_BASE_URL.replace(/\/$/, "");
  const publicBaseOrigin = new URL(publicBaseUrl).origin;
  const authSuccessRedirectUrl = env.AUTH_SUCCESS_REDIRECT_URL;
  const googleCallbackUrl = env.GOOGLE_CALLBACK_URL;
  const githubCallbackUrl = env.GITHUB_CALLBACK_URL;

  if (env.NODE_ENV === "production") {
    const weakSecrets = new Set(["change-me", "replace-with-long-random-secret"]);
    if (env.JWT_SECRET.length < 32 || weakSecrets.has(env.JWT_SECRET)) {
      throw new Error("JWT_SECRET must be a strong, non-default secret with at least 32 characters in production.");
    }

    if (publicBaseUrl.startsWith("http://")) {
      throw new Error("PUBLIC_BASE_URL must use HTTPS in production.");
    }

    if (authSuccessRedirectUrl?.startsWith("http://")) {
      throw new Error("AUTH_SUCCESS_REDIRECT_URL must use HTTPS in production.");
    }
  }

  for (const [name, value] of [
    ["GOOGLE_CALLBACK_URL", googleCallbackUrl],
    ["GITHUB_CALLBACK_URL", githubCallbackUrl],
  ] as const) {
    if (value && new URL(value).origin !== publicBaseOrigin) {
      throw new Error(`${name} must share the same origin as PUBLIC_BASE_URL.`);
    }
  }

  const corsAllowedOrigins = new Set<string>();
  corsAllowedOrigins.add(publicBaseOrigin);
  if (authSuccessRedirectUrl) {
    corsAllowedOrigins.add(new URL(authSuccessRedirectUrl).origin);
  }
  for (const origin of env.CORS_ALLOWED_ORIGINS?.split(",") ?? []) {
    const normalized = origin.trim();
    if (normalized) {
      corsAllowedOrigins.add(normalized);
    }
  }

  cachedConfig = {
    nodeEnv: env.NODE_ENV,
    appVersion: env.APP_VERSION,
    host: env.HOST,
    port: env.PORT,
    publicBaseUrl,
    authSuccessRedirectUrl,
    databaseUrl: env.DATABASE_URL,
    dbPoolMax: env.DB_POOL_MAX,
    dbPoolIdleTimeoutMs: env.DB_POOL_IDLE_TIMEOUT_MS,
    dbSslEnabled: env.DB_SSL_ENABLED,
    dbSslRejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED,
    redisUrl: env.REDIS_URL,
    redisTlsEnabled: env.REDIS_TLS_ENABLED,
    sessionCookieName: env.SESSION_COOKIE_NAME,
    uploadMaxBytes: env.UPLOAD_MAX_BYTES,
    requestBodyLimitBytes: env.REQUEST_BODY_LIMIT_BYTES,
    storageProvider: env.STORAGE_PROVIDER,
    storageLocalDir: path.resolve(process.cwd(), env.STORAGE_LOCAL_DIR),
    storagePublicPrefix: env.STORAGE_PUBLIC_PREFIX.startsWith("/") ? env.STORAGE_PUBLIC_PREFIX : `/${env.STORAGE_PUBLIC_PREFIX}`,
    s3Bucket: env.S3_BUCKET,
    s3Region: env.S3_REGION,
    s3Endpoint: env.S3_ENDPOINT,
    s3AccessKeyId: env.S3_ACCESS_KEY_ID,
    s3SecretAccessKey: env.S3_SECRET_ACCESS_KEY,
    enableInlineMockWorker: env.ENABLE_INLINE_MOCK_WORKER,
    generationTimeoutMs: env.GENERATION_TIMEOUT_MS,
    generationQueueName: env.GENERATION_QUEUE_NAME,
    guestDailyGenerateLimit: env.GUEST_DAILY_GENERATE_LIMIT,
    userDailyGenerateLimit: env.USER_DAILY_GENERATE_LIMIT,
    previewMaxEdge: env.PREVIEW_MAX_EDGE,
    autoMigrate: env.AUTO_MIGRATE,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    jwtRefreshThresholdSeconds: env.JWT_REFRESH_THRESHOLD_SECONDS,
    googleClientId: env.GOOGLE_CLIENT_ID,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET,
    googleCallbackUrl,
    githubClientId: env.GITHUB_CLIENT_ID,
    githubClientSecret: env.GITHUB_CLIENT_SECRET,
    githubCallbackUrl,
    nsfwProvider: env.NSFW_PROVIDER,
    nsfwApiUrl: env.NSFW_API_URL,
    nsfwApiKey: env.NSFW_API_KEY,
    nsfwThreshold: env.NSFW_THRESHOLD,
    nsfwTimeoutMs: env.NSFW_TIMEOUT_MS,
    oauthRequestTimeoutMs: env.OAUTH_REQUEST_TIMEOUT_MS,
    corsAllowedOrigins: [...corsAllowedOrigins],
  };

  return cachedConfig;
}
