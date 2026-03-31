import IORedis, { type RedisOptions } from "ioredis";

import { getConfig } from "./config";

export function getRedisOptions(): RedisOptions {
  const config = getConfig();

  return {
    maxRetriesPerRequest: null,
    tls: config.redisTlsEnabled || config.redisUrl.startsWith("rediss://") ? {} : undefined,
  };
}

export function createRedisClient() {
  const config = getConfig();
  return new IORedis(config.redisUrl, getRedisOptions());
}
