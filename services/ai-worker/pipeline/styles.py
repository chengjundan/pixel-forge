from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from config import Settings


DEFAULT_NEGATIVE_PROMPT = "realistic, photo, blurry, noisy, complex background"


@dataclass(frozen=True)
class StylePresetConfig:
    name: str
    prompt: str
    negative_prompt: str
    prompt_strength: float
    guidance_scale: float
    num_inference_steps: int
    structure_strength: float
    pixel_art_lora_scale: float
    mock_posterize_bits: int
    mock_color_boost: float
    mock_contrast_boost: float


@lru_cache(maxsize=8)
def load_style_presets(path: str) -> dict[str, StylePresetConfig]:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    return {
        name: StylePresetConfig(name=name, **config)
        for name, config in raw.items()
    }


def get_style_preset(settings: Settings, style: str) -> StylePresetConfig:
    presets = load_style_presets(str(settings.style_presets_path))
    return presets.get(style, presets["cute"])
