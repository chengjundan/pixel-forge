# Pixel Forge AI Worker

Python 3.11+ AI Worker for `services/ai-worker/`.

## Features

- FastAPI health check + manual trigger endpoint
- Config-driven style presets from `config/style_presets.json`
- Config-driven ControlNet routing from `config/controlnet_profiles.json`
- Replicate wrapper with optional Pixel Art LoRA switch
- Multi-candidate generation via `numCandidates` + seed fan-out
- Pixel-art post-processing with `kmeans` / `median_cut` / `octree`
- Palette code generation: `R/G/B/H/F/M/P/Y/O/W/K` + brightness ordering + dedupe
- Redis queue consumer with simple list queue and BullMQ hash compatibility
- Progress reporting via Redis key + pub/sub
- Dockerized deployment with health check endpoint and auto-restart compose config

## Quick start

```bash
cd services/ai-worker
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn main:app --reload --port 8010
```

Run worker loop:

```bash
python worker.py
```

Run local verification with mock AI mode:

```bash
set MOCK_AI_MODE=true
python scripts/verify_pipeline.py
```

## New generation params

```json
{
  "resolution": 48,
  "paletteSize": 24,
  "style": "cute",
  "structureStrength": 0.6,
  "numCandidates": 3,
  "quantizationMethod": "median_cut",
  "enablePixelArtLora": true,
  "pixelArtLoraScale": 0.8,
  "seed": 42
}
```

## Docker

```bash
docker compose up --build ai-worker
```

The container starts both:
- `uvicorn main:app --host 0.0.0.0 --port 8010`
- `python worker.py`

## Queue payload

Simple Redis list payload:

```json
{
  "taskId": "task_123",
  "imageUrl": "https://example.com/input.jpg",
  "params": {
    "resolution": 48,
    "paletteSize": 24,
    "style": "cute",
    "numCandidates": 2,
    "quantizationMethod": "kmeans",
    "enablePixelArtLora": false
  }
}
```

BullMQ-compatible mode also supports consuming job ids from `bull:<queue>:wait`, then loading `bull:<queue>:<jobId>` and parsing its `data` field.
