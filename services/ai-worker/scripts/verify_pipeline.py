from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

os.environ.setdefault("MOCK_AI_MODE", "true")

from config import get_settings
from pipeline.processor import PipelineProcessor
from schemas import GenerationTask


def create_sample_images(output_dir: Path) -> list[Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    files: list[Path] = []

    portrait = Image.new("RGB", (512, 512), "#f3d6c6")
    draw = ImageDraw.Draw(portrait)
    draw.ellipse((150, 90, 360, 320), fill="#f0c0aa", outline="#5a3526", width=6)
    draw.ellipse((205, 165, 245, 205), fill="#2c1c16")
    draw.ellipse((270, 165, 310, 205), fill="#2c1c16")
    draw.arc((220, 210, 300, 260), 10, 170, fill="#8a3f32", width=5)
    draw.rectangle((185, 315, 325, 470), fill="#5b8bd6")
    portrait_path = output_dir / "portrait.png"
    portrait.save(portrait_path)
    files.append(portrait_path)

    scene = Image.new("RGB", (640, 384), "#9ad8ff")
    draw = ImageDraw.Draw(scene)
    draw.rectangle((0, 240, 640, 384), fill="#79b65a")
    draw.polygon([(60, 260), (220, 100), (350, 260)], fill="#607d8b")
    draw.polygon([(240, 260), (420, 80), (600, 260)], fill="#455a64")
    draw.ellipse((470, 40, 560, 130), fill="#fff59d")
    scene_path = output_dir / "scene.png"
    scene.save(scene_path)
    files.append(scene_path)

    object_img = Image.new("RGB", (512, 512), "#f4f1ea")
    draw = ImageDraw.Draw(object_img)
    draw.rounded_rectangle((120, 120, 390, 390), radius=36, fill="#d35454", outline="#6b1d1d", width=8)
    draw.ellipse((185, 185, 235, 235), fill="#ffffff")
    draw.rectangle((200, 205, 310, 225), fill="#ffffff")
    object_path = output_dir / "object.png"
    object_img.save(object_path)
    files.append(object_path)

    return files


async def main() -> None:
    settings = get_settings()
    processor = PipelineProcessor(settings)
    samples_dir = ROOT / ".artifacts" / "verification" / "inputs"
    outputs_dir = ROOT / ".artifacts" / "verification" / "outputs"
    outputs_dir.mkdir(parents=True, exist_ok=True)

    sample_files = create_sample_images(samples_dir)
    params = [
        {
            "style": "cute",
            "resolution": 48,
            "paletteSize": 20,
            "numCandidates": 2,
            "quantizationMethod": "kmeans",
            "enablePixelArtLora": True,
        },
        {
            "style": "cool",
            "resolution": 64,
            "paletteSize": 24,
            "numCandidates": 1,
            "quantizationMethod": "median_cut",
            "structureStrength": 0.55,
        },
        {
            "style": "chibi",
            "resolution": 48,
            "paletteSize": 16,
            "numCandidates": 1,
            "quantizationMethod": "octree",
            "structureStrength": 0.65,
        },
    ]

    summaries = []
    for index, sample in enumerate(sample_files):
        task = GenerationTask.model_validate(
            {
                "taskId": f"verify_{index + 1}",
                "imageUrl": str(sample),
                "params": params[index],
            }
        )
        result = await processor.run(task)
        result_path = outputs_dir / f"{sample.stem}.json"
        result_path.write_text(json.dumps(result.model_dump(mode="json"), ensure_ascii=False, indent=2), encoding="utf-8")
        summaries.append(
            {
                "taskId": task.taskId,
                "input": str(sample),
                "candidateCount": len(result.candidates),
                "artworkIds": [candidate.artwork.id for candidate in result.candidates],
                "previewUrls": [candidate.previewUrl for candidate in result.candidates],
                "paletteSizes": [len(candidate.artwork.palette) for candidate in result.candidates],
                "resolution": result.artwork.width,
                "contentType": result.contentType,
                "controlNet": result.controlNet,
                "quantizationMethod": task.params.quantizationMethod,
            }
        )

    print(json.dumps({"verified": summaries}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
