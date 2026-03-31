from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

import redis.asyncio as redis
import requests

from config import Settings
from schemas import GenerationResult, GenerationTask
from utils.security import validate_http_url, validate_trusted_http_url


logger = logging.getLogger(__name__)


class ResultSink:
    def __init__(self, client: redis.Redis, settings: Settings) -> None:
        self.client = client
        self.settings = settings

    async def submit_success(self, task: GenerationTask, result: GenerationResult) -> None:
        payload = {
            "taskId": task.taskId,
            "status": "done",
            "artworkId": result.artwork.id,
            "previewUrl": result.previewUrl,
            "contentType": result.contentType,
            "controlNet": result.controlNet,
            "model": result.model,
            "artwork": result.artwork.model_dump(mode="json"),
            "candidates": [candidate.model_dump(mode="json") for candidate in result.candidates],
            "artworkIds": [candidate.artwork.id for candidate in result.candidates],
            "previewUrls": [candidate.previewUrl for candidate in result.candidates],
            "metadata": result.metadata,
        }
        await self._store_and_dispatch(task, payload)

    async def submit_failure(self, task: GenerationTask, error: str) -> None:
        payload = {
            "taskId": task.taskId,
            "status": "failed",
            "error": error,
        }
        await self._store_and_dispatch(task, payload)

    async def _store_and_dispatch(self, task: GenerationTask, payload: dict[str, Any]) -> None:
        message = json.dumps(payload, ensure_ascii=False, default=str)
        await self.client.set(
            self.settings.result_key(task.taskId),
            message,
            ex=self.settings.progress_ttl_seconds,
        )

        try:
            callback_url = self._resolve_callback_url(task)
        except ValueError as exc:
            logger.warning("Skipping callback for task %s: %s", task.taskId, exc)
            return

        if callback_url:
            try:
                await asyncio.to_thread(self._post_callback, callback_url, payload)
            except Exception:
                logger.exception("Result callback failed for task %s", task.taskId)

    def _resolve_callback_url(self, task: GenerationTask) -> str | None:
        if task.callbackUrl:
            return validate_http_url(
                task.callbackUrl,
                allow_private=self.settings.allow_private_callback_hosts,
            )
        if self.settings.backend_result_url:
            return validate_trusted_http_url(
                self.settings.backend_result_url,
                allow_private=self.settings.allow_private_callback_hosts,
            )
        return None

    def _post_callback(self, callback_url: str, payload: dict[str, Any]) -> None:
        response = requests.post(
            callback_url,
            json=payload,
            timeout=(5, self.settings.backend_timeout_seconds),
        )
        response.raise_for_status()
