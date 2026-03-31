from __future__ import annotations

import asyncio
import io
import logging
from dataclasses import dataclass
from typing import Any

from PIL import Image, ImageEnhance, ImageFilter, ImageOps

from config import Settings
from pipeline.controlnet import ControlNetConfig
from pipeline.styles import get_style_preset
from schemas import GenerateParams
from utils.image import load_image_from_source
from utils.security import validate_http_url

logger = logging.getLogger(__name__)

try:
    import replicate
except Exception:
    replicate = None


@dataclass
class GeneratedImage:
    image: Image.Image
    model: str
    output_url: str | None = None
    used_mock: bool = False
    seed: int | None = None


class ReplicateStylizer:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client = None
        if replicate is not None and settings.replicate_api_token:
            self.client = replicate.Client(api_token=settings.replicate_api_token)

    async def stylize(
        self,
        source: str,
        image: Image.Image,
        params: GenerateParams,
        controlnet: ControlNetConfig,
    ) -> GeneratedImage:
        style_preset = get_style_preset(self.settings, params.style)
        if self.settings.mock_ai_mode:
            return self._mock_generate(image, params, controlnet, style_preset)
        if self.client is None:
            if self.settings.allow_mock_fallback:
                logger.warning("Replicate client is not configured; using mock stylization fallback.")
                return self._mock_generate(image, params, controlnet, style_preset)
            raise RuntimeError("Replicate client is unavailable. Configure REPLICATE_API_TOKEN or enable MOCK_AI_MODE.")

        source_input = self._prepare_image_input(source, image)
        base_input = {
            "image": source_input,
            "prompt": style_preset.prompt,
            "negative_prompt": style_preset.negative_prompt,
            "num_inference_steps": style_preset.num_inference_steps or self.settings.replicate_num_inference_steps,
            "guidance_scale": style_preset.guidance_scale or self.settings.replicate_guidance_scale,
            "prompt_strength": style_preset.prompt_strength,
            "strength": params.structureStrength or style_preset.structure_strength,
        }
        if params.seed is not None:
            base_input["seed"] = params.seed

        model_name = controlnet.model
        lora_enabled = params.enablePixelArtLora and bool(self.settings.pixel_art_lora_url)
        lora_scale = params.pixelArtLoraScale or style_preset.pixel_art_lora_scale or self.settings.pixel_art_lora_scale
        if lora_enabled and self.settings.replicate_lora_model:
            model_name = self.settings.replicate_lora_model

        lora_overrides = []
        if lora_enabled:
            lora_overrides = [
                {"lora_url": self.settings.pixel_art_lora_url, "lora_scale": lora_scale},
                {"lora_urls": [self.settings.pixel_art_lora_url], "lora_scales": [lora_scale]},
                {"replicate_weights": self.settings.pixel_art_lora_url},
            ]
        else:
            lora_overrides = [{}]

        payload_attempts: list[dict[str, Any]] = []
        for lora_override in lora_overrides:
            payload_attempts.extend(
                [
                    {**base_input, **lora_override, "condition_scale": controlnet.conditioning_scale},
                    {**base_input, **lora_override, "conditioning_scale": controlnet.conditioning_scale},
                    {**base_input, **lora_override, "controlnet_conditioning_scale": controlnet.conditioning_scale},
                    {**base_input, **lora_override},
                ]
            )

        last_error: Exception | None = None
        for payload_index, payload in enumerate(self._dedupe_payload_attempts(payload_attempts), start=1):
            try:
                output = await self._run_with_retries(model_name, payload, payload_index=payload_index)
                output_url = self._extract_output_url(output)
                generated = await load_image_from_source(output_url, self.settings, allow_private_network=False)
                return GeneratedImage(
                    image=generated,
                    model=model_name,
                    output_url=output_url,
                    seed=params.seed,
                )
            except Exception as exc:
                last_error = exc
                logger.warning("Replicate attempt failed for %s: %s", model_name, exc)

        if self.settings.allow_mock_fallback:
            logger.warning("Falling back to mock AI stylization after Replicate errors.")
            return self._mock_generate(image, params, controlnet, style_preset)

        assert last_error is not None
        raise last_error

    async def _run_with_retries(self, model_name: str, payload: dict[str, Any], *, payload_index: int) -> Any:
        attempts = 3
        for attempt in range(1, attempts + 1):
            try:
                return await asyncio.wait_for(
                    asyncio.to_thread(self.client.run, model_name, input=payload),
                    timeout=self.settings.replicate_timeout_seconds,
                )
            except Exception:
                if attempt >= attempts:
                    raise
                delay_seconds = min(2 ** (attempt - 1), 4)
                logger.warning(
                    "Replicate attempt %s/%s failed for %s payload #%s; retrying in %ss.",
                    attempt,
                    attempts,
                    model_name,
                    payload_index,
                    delay_seconds,
                )
                await asyncio.sleep(delay_seconds)

    def _dedupe_payload_attempts(self, payload_attempts: list[dict[str, Any]]) -> list[dict[str, Any]]:
        unique_payloads: list[dict[str, Any]] = []
        seen: set[tuple[tuple[str, str], ...]] = set()
        for payload in payload_attempts:
            fingerprint = tuple(sorted((key, repr(value)) for key, value in payload.items()))
            if fingerprint in seen:
                continue
            seen.add(fingerprint)
            unique_payloads.append(payload)
        return unique_payloads

    def _prepare_image_input(self, source: str, image: Image.Image) -> Any:
        if source.startswith("http://") or source.startswith("https://"):
            return source
        buffer = io.BytesIO()
        image.convert("RGB").save(buffer, format="PNG")
        buffer.seek(0)
        return buffer

    def _extract_output_url(self, output: Any) -> str:
        if isinstance(output, str):
            return self._validate_output_url(output)
        if isinstance(output, list) and output:
            first = output[0]
            if isinstance(first, str):
                return self._validate_output_url(first)
            if hasattr(first, "url"):
                return self._validate_output_url(str(first.url))
            return str(first)
        if hasattr(output, "url"):
            return self._validate_output_url(str(output.url))
        candidate = str(output).strip()
        if candidate.startswith(("http://", "https://")):
            return self._validate_output_url(candidate)
        raise ValueError("Replicate returned an unsupported output payload.")

    def _validate_output_url(self, candidate: str) -> str:
        value = candidate.strip()
        if not value:
            raise ValueError("Replicate returned an empty output URL.")
        return validate_http_url(value, allow_private=False)

    def _mock_generate(
        self,
        image: Image.Image,
        params: GenerateParams,
        controlnet: ControlNetConfig,
        style_preset,
    ) -> GeneratedImage:
        styled = ImageOps.autocontrast(image.convert("RGB"))
        styled = styled.filter(ImageFilter.SMOOTH_MORE)
        styled = styled.filter(ImageFilter.DETAIL)

        if controlnet.name == "canny":
            edges = styled.filter(ImageFilter.FIND_EDGES).convert("L")
            edges = ImageOps.invert(edges)
            styled = Image.blend(styled, Image.merge("RGB", (edges, edges, edges)), 0.12)
        elif controlnet.name == "depth":
            depth_like = styled.convert("L").filter(ImageFilter.GaussianBlur(radius=2))
            depth_rgb = Image.merge("RGB", (depth_like, depth_like, depth_like))
            styled = Image.blend(styled, depth_rgb, 0.08)

        styled = ImageOps.posterize(styled, style_preset.mock_posterize_bits)
        if params.enablePixelArtLora:
            styled = ImageOps.posterize(styled, max(2, style_preset.mock_posterize_bits - 1))
            styled = styled.filter(ImageFilter.EDGE_ENHANCE_MORE)

        color = ImageEnhance.Color(styled)
        contrast = ImageEnhance.Contrast(styled)
        styled = color.enhance(style_preset.mock_color_boost)
        styled = contrast.enhance(style_preset.mock_contrast_boost)

        return GeneratedImage(
            image=styled,
            model=f"mock::{controlnet.name}{'::pixel-lora' if params.enablePixelArtLora else ''}",
            used_mock=True,
            seed=params.seed,
        )
