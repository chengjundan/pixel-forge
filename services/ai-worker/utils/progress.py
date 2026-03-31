from __future__ import annotations

import json
from typing import Any, Protocol

import redis.asyncio as redis

from config import Settings
from schemas import ProgressPayload


class ProgressReporterProtocol(Protocol):
    async def report_progress(
        self,
        task_id: str,
        step: str,
        progress: int,
        details: dict[str, Any] | None = None,
    ) -> None: ...

    async def report_complete(self, task_id: str, artwork_id: str, preview_url: str) -> None: ...
    async def report_error(self, task_id: str, error: str) -> None: ...


class ProgressReporter:
    def __init__(self, client: redis.Redis, settings: Settings) -> None:
        self.client = client
        self.settings = settings

    async def report_progress(
        self,
        task_id: str,
        step: str,
        progress: int,
        details: dict[str, Any] | None = None,
    ) -> None:
        payload = ProgressPayload(taskId=task_id, step=step, progress=progress, details=details or {})
        await self._publish("progress", task_id, payload.model_dump())

    async def report_complete(self, task_id: str, artwork_id: str, preview_url: str) -> None:
        payload = {
            "taskId": task_id,
            "step": "complete",
            "progress": 100,
            "artworkId": artwork_id,
            "previewUrl": preview_url,
        }
        await self._publish("complete", task_id, payload)

    async def report_error(self, task_id: str, error: str) -> None:
        payload = {
            "taskId": task_id,
            "step": "failed",
            "progress": 100,
            "error": error,
        }
        await self._publish("error", task_id, payload)

    async def _publish(self, event: str, task_id: str, payload: dict[str, Any]) -> None:
        message = json.dumps({"event": event, "data": payload}, ensure_ascii=False, default=str)
        await self.client.set(
            self.settings.progress_key(task_id),
            message,
            ex=self.settings.progress_ttl_seconds,
        )
        await self.client.publish(self.settings.progress_channel(task_id), message)
