from __future__ import annotations

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from config import get_settings
from pipeline.processor import PipelineProcessor
from schemas import GenerationTask
from utils.progress import ProgressReporter
from utils.queue import RedisTaskConsumer
from utils.redis_client import create_redis_client
from utils.result_sink import ResultSink

settings = get_settings()
app = FastAPI(title="Pixel Forge AI Worker", version="0.2.0")

redis_client = create_redis_client(settings)
pipeline = PipelineProcessor(settings)
progress = ProgressReporter(redis_client, settings)
result_sink = ResultSink(redis_client, settings)
consumer = RedisTaskConsumer(redis_client, settings, pipeline, progress, result_sink)


@app.on_event("shutdown")
async def shutdown_event() -> None:
    await redis_client.aclose()


@app.get("/health")
async def health() -> JSONResponse:
    payload = {
        "status": "ok",
        "env": settings.app_env,
        "redis": False,
        "mockAiMode": settings.mock_ai_mode,
        "queueKey": settings.queue_key,
        "bullmqWaitKey": settings.bullmq_wait_key,
        "stylePresetsPath": str(settings.style_presets_path),
        "controlnetProfilesPath": str(settings.controlnet_profiles_path),
        "pixelArtLoraConfigured": bool(settings.pixel_art_lora_url),
    }
    try:
        payload["redis"] = bool(await redis_client.ping())
    except Exception as exc:
        payload["status"] = "degraded"
        payload["error"] = str(exc)
        return JSONResponse(status_code=503, content=payload)
    return JSONResponse(status_code=200, content=payload)


@app.post("/generate")
async def generate(task: GenerationTask) -> dict:
    result = await pipeline.run(task, progress=progress)
    await result_sink.submit_success(task, result)
    return result.model_dump(mode="json")


@app.post("/queue/enqueue")
async def enqueue(task: GenerationTask) -> dict:
    await consumer.enqueue(task)
    return {"status": "queued", "taskId": task.taskId, "numCandidates": task.params.numCandidates}


@app.post("/queue/process-once")
async def process_once() -> dict:
    processed = await consumer.process_next(timeout=1)
    return {"processed": processed}
