from __future__ import annotations

import redis.asyncio as redis

from config import Settings


def create_redis_client(settings: Settings) -> redis.Redis:
    return redis.from_url(
        settings.redis_url,
        decode_responses=True,
        health_check_interval=settings.redis_health_check_interval_seconds,
        socket_connect_timeout=settings.redis_socket_connect_timeout_seconds,
        socket_timeout=settings.redis_socket_timeout_seconds,
        retry_on_timeout=True,
        max_connections=settings.redis_max_connections,
        socket_keepalive=True,
    )
