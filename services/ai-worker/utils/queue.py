from __future__ import annotations

import asyncio
import json
import logging
import time
from dataclasses import dataclass
from typing import Any

import redis.asyncio as redis

from config import Settings
from pipeline.processor import PipelineProcessor
from schemas import GenerationTask
from utils.progress import ProgressReporter
from utils.result_sink import ResultSink

logger = logging.getLogger(__name__)


@dataclass
class QueueEnvelope:
    task: GenerationTask
    source_key: str
    job_id: str | None = None


class RedisTaskConsumer:
    def __init__(
        self,
        client: redis.Redis,
        settings: Settings,
        pipeline: PipelineProcessor,
        progress: ProgressReporter,
        result_sink: ResultSink,
    ) -> None:
        self.client = client
        self.settings = settings
        self.pipeline = pipeline
        self.progress = progress
        self.result_sink = result_sink

    async def enqueue(self, task: GenerationTask) -> None:
        await self.client.rpush(self.settings.queue_key, task.model_dump_json())

    async def run_forever(self) -> None:
        retry_delay = 1.0
        while True:
            try:
                processed = await self.process_next(timeout=5)
                if not processed:
                    await self.client.ping()
                retry_delay = 1.0
            except Exception:
                logger.exception("Queue consumer loop failed; retrying in %.1fs", retry_delay)
                await asyncio.sleep(retry_delay)
                retry_delay = min(retry_delay * 2, 30.0)

    async def process_next(self, timeout: int = 1) -> bool:
        keys = [self.settings.queue_key]
        if self.settings.bullmq_wait_key not in keys:
            keys.append(self.settings.bullmq_wait_key)

        item = await self.client.blpop(keys, timeout=timeout)
        if item is None:
            return False

        source_key, raw_item = item
        try:
            envelope = await self._decode_message(source_key, raw_item)
        except Exception as exc:
            logger.exception("Failed to decode queue payload from %s", source_key)
            await self._mark_bullmq_decode_failure(source_key, raw_item, str(exc))
            return True
        await self._process_envelope(envelope)
        return True

    async def _decode_message(self, source_key: str, raw_item: str) -> QueueEnvelope:
        data = self._try_parse_json(raw_item)
        if isinstance(data, dict):
            if "taskId" in data and "imageUrl" in data:
                return QueueEnvelope(task=GenerationTask.model_validate(data), source_key=source_key)
            if "data" in data and isinstance(data["data"], dict):
                job_data = dict(data["data"])
                if "taskId" not in job_data and "id" in data:
                    job_data["taskId"] = str(data["id"])
                return QueueEnvelope(
                    task=GenerationTask.model_validate(job_data),
                    source_key=source_key,
                    job_id=str(data.get("id")) if data.get("id") is not None else None,
                )

        job_id = raw_item
        if ":" in job_id and job_id.count(":") == 1 and job_id.split(":")[0] == "0":
            job_id = job_id.split(":")[1]

        job_fields = await self._load_bullmq_job(job_id)
        if not job_fields:
            raise ValueError(f"Unsupported queue payload: {raw_item}")

        job_data = self._try_parse_json(job_fields.get("data", "{}")) or {}
        if "taskId" not in job_data:
            job_data["taskId"] = job_id

        return QueueEnvelope(
            task=GenerationTask.model_validate(job_data),
            source_key=source_key,
            job_id=job_id,
        )

    async def _load_bullmq_job(self, job_id: str) -> dict[str, Any]:
        if not job_id:
            return {}
        candidates = [self.settings.bullmq_job_key(job_id), self.settings.bullmq_job_key(job_id.split(":")[-1])]
        for key in candidates:
            fields = await self.client.hgetall(key)
            if fields:
                return fields
        return {}

    def _try_parse_json(self, raw: str) -> dict[str, Any] | None:
        try:
            parsed = json.loads(raw)
        except Exception:
            return None
        return parsed if isinstance(parsed, dict) else None

    async def _process_envelope(self, envelope: QueueEnvelope) -> None:
        task = envelope.task
        try:
            result = await self.pipeline.run(task, progress=self.progress)
            await self.result_sink.submit_success(task, result)
            await self._mark_bullmq_state(envelope.job_id, "completed", result.model_dump(mode="json"))
            logger.info("Task %s completed.", task.taskId)
        except Exception as exc:
            error_message = str(exc)
            await self.progress.report_error(task.taskId, error_message)
            await self.result_sink.submit_failure(task, error_message)
            await self._mark_bullmq_state(envelope.job_id, "failed", {"error": error_message})
            logger.exception("Task %s failed", task.taskId)

    async def _mark_bullmq_state(self, job_id: str | None, state: str, payload: dict[str, Any]) -> None:
        if not job_id:
            return

        job_key = self.settings.bullmq_job_key(job_id)
        timestamp_ms = int(time.time() * 1000)
        mapping = {
            "processedOn": str(timestamp_ms),
            "finishedOn": str(timestamp_ms),
        }
        if state == "completed":
            mapping["returnvalue"] = json.dumps(payload, ensure_ascii=False, default=str)
            await self.client.zadd(self.settings.bullmq_completed_key(), {job_id: timestamp_ms})
        else:
            mapping["failedReason"] = json.dumps(payload, ensure_ascii=False, default=str)
            await self.client.zadd(self.settings.bullmq_failed_key(), {job_id: timestamp_ms})
        await self.client.hset(job_key, mapping=mapping)

    async def _mark_bullmq_decode_failure(self, source_key: str, raw_item: str, error_message: str) -> None:
        if source_key != self.settings.bullmq_wait_key:
            return
        job_id = raw_item
        if ":" in job_id and job_id.count(":") == 1 and job_id.split(":")[0] == "0":
            job_id = job_id.split(":")[1]
        await self._mark_bullmq_state(job_id, "failed", {"error": error_message, "rawItem": raw_item})
