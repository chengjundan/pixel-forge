from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from config import Settings


@dataclass(frozen=True)
class ControlNetConfig:
    name: str
    model: str
    conditioning_scale: float
    reason: str


@lru_cache(maxsize=8)
def load_controlnet_profiles(path: str) -> dict[str, dict]:
    return json.loads(Path(path).read_text(encoding="utf-8"))


class ControlNetRouter:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def select(self, content_type: str) -> ControlNetConfig:
        profiles = load_controlnet_profiles(str(self.settings.controlnet_profiles_path))
        profile = profiles.get(content_type, profiles["object"])
        controlnet_name = profile["controlnet"]
        model_map = {
            "canny": self.settings.controlnet_canny_model,
            "openpose": self.settings.controlnet_openpose_model,
            "depth": self.settings.controlnet_depth_model,
        }
        return ControlNetConfig(
            name=controlnet_name,
            model=model_map[controlnet_name],
            conditioning_scale=float(profile.get("conditioning_scale", self.settings.controlnet_conditioning_scale)),
            reason=profile.get("reason", "Configured ControlNet route."),
        )
