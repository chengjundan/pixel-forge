from __future__ import annotations

import asyncio
import logging

import numpy as np
import requests
from PIL import Image, ImageFilter

from config import Settings
from schemas import ContentType

logger = logging.getLogger(__name__)


class ContentDetector:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def detect(
        self,
        image_url: str,
        image: Image.Image,
        hint: ContentType | None = None,
    ) -> ContentType:
        if hint is not None:
            return hint

        if self.settings.vision_api_url and image_url.startswith(("http://", "https://")):
            detected = await asyncio.to_thread(self._detect_with_remote_api, image_url)
            if detected is not None:
                return detected

        return self._heuristic_detect(image)

    def _detect_with_remote_api(self, image_url: str) -> ContentType | None:
        try:
            headers = {}
            if self.settings.vision_api_key:
                headers["Authorization"] = f"Bearer {self.settings.vision_api_key}"
            response = requests.post(
                self.settings.vision_api_url,
                json={"imageUrl": image_url},
                headers=headers,
                timeout=(5, self.settings.backend_timeout_seconds),
            )
            response.raise_for_status()
            payload = response.json()
            label = payload.get("contentType")
            if label in {"person", "animal", "object", "scene"}:
                return label
            logger.warning("Vision API returned unsupported contentType=%r; using heuristic fallback.", label)
        except Exception as exc:
            logger.warning("Vision API detection failed, using heuristic fallback: %s", exc)
        return None

    def _heuristic_detect(self, image: Image.Image) -> ContentType:
        rgb = image.convert("RGB")
        width, height = rgb.size
        ratio = width / max(height, 1)

        rgb_np = np.asarray(rgb, dtype=np.uint8)
        hsv_np = np.asarray(rgb.convert("HSV"), dtype=np.float32)
        saturation = hsv_np[..., 1] / 255.0

        center_x0 = width // 4
        center_x1 = width - center_x0
        center_y0 = height // 4
        center_y1 = height - center_y0
        center = rgb_np[center_y0:center_y1, center_x0:center_x1]

        r = center[..., 0].astype(np.int16)
        g = center[..., 1].astype(np.int16)
        b = center[..., 2].astype(np.int16)
        skin_mask = (
            (r > 95)
            & (g > 40)
            & (b > 20)
            & ((np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)) > 15)
            & (np.abs(r - g) > 15)
            & (r > g)
            & (r > b)
        )
        skin_ratio = float(np.mean(skin_mask))

        edges = np.asarray(rgb.filter(ImageFilter.FIND_EDGES).convert("L"), dtype=np.float32) / 255.0
        edge_density = float(np.mean(edges > 0.22))
        color_std = float(np.std(rgb_np.astype(np.float32) / 255.0))
        saturation_mean = float(np.mean(saturation))

        upper_center = rgb_np[height // 5 : height // 2, width // 4 : width - width // 4]
        upper_luma = 0.299 * upper_center[..., 0] + 0.587 * upper_center[..., 1] + 0.114 * upper_center[..., 2]
        upper_dark_ratio = float(np.mean(upper_luma < 70))

        brown_mask = (
            (rgb_np[..., 0] > rgb_np[..., 1])
            & (rgb_np[..., 1] > rgb_np[..., 2])
            & (rgb_np[..., 0] > 70)
            & (rgb_np[..., 1] > 45)
        )
        brown_ratio = float(np.mean(brown_mask))

        if ratio > 1.25 and color_std > 0.17:
            return "scene"
        if skin_ratio > 0.08 and upper_dark_ratio > 0.08 and 0.65 <= ratio <= 1.45:
            return "person"
        if brown_ratio > 0.18 and edge_density > 0.12 and 0.75 <= ratio <= 1.45:
            return "animal"
        if (saturation_mean < 0.32 and edge_density < 0.12) or (color_std > 0.2 and upper_dark_ratio < 0.08):
            return "object"
        return "scene" if ratio > 1.1 else "object"
