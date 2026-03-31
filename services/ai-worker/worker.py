from __future__ import annotations

import asyncio

from config import get_settings
from pipeline.processor import PipelineProcessor
from utils.progress import ProgressReporter
from utils.queue import RedisTaskConsumer
from utils.redis_client import create_redis_client
from utils.result_sink import ResultSink


async def main() -> None:
    settings = get_settings()
    redis_client = create_redis_client(settings)
    pipeline = PipelineProcessor(settings)
    progress = ProgressReporter(redis_client, settings)
    result_sink = ResultSink(redis_client, settings)
    consumer = RedisTaskConsumer(redis_client, settings, pipeline, progress, result_sink)
    try:
        await consumer.run_forever()
    finally:
        await redis_client.aclose()


if __name__ == "__main__":
    asyncio.run(main())
