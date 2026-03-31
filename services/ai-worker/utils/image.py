from __future__ import annotations

import asyncio
import base64
import binascii
import io
from pathlib import Path
from urllib.parse import urlparse

import requests
from PIL import Image, ImageOps, UnidentifiedImageError

from config import Settings
from schemas import PixelArtwork
from utils.security import resolve_local_path, validate_http_url


async def load_image_from_source(
    source: str,
    settings: Settings,
    *,
    allow_private_network: bool | None = None,
) -> Image.Image:
    if source.startswith("http://") or source.startswith("https://"):
        validate_http_url(
            source,
            allow_private=settings.allow_private_image_hosts if allow_private_network is None else allow_private_network,
        )
        return await asyncio.to_thread(_load_remote_image, source, settings)
    if source.startswith("data:image/"):
        return _load_data_image(source, settings)
    if source.startswith("file://"):
        parsed = urlparse(source)
        source = parsed.netloc + parsed.path if parsed.netloc else parsed.path

    if not settings.allow_local_file_source:
        raise ValueError("Local file inputs are disabled.")
    local_path = resolve_local_path(source, roots=settings.local_source_roots)
    return await asyncio.to_thread(_load_local_image, local_path, settings)


def _load_remote_image(url: str, settings: Settings) -> Image.Image:
    with requests.get(url, timeout=(5, settings.remote_image_timeout_seconds), stream=True) as response:
        response.raise_for_status()
        content_type = response.headers.get("Content-Type", "")
        if content_type and not content_type.lower().startswith("image/"):
            raise ValueError(f"Remote URL did not return an image content type: {content_type}")
        content_length = response.headers.get("Content-Length")
        if content_length and int(content_length) > settings.remote_image_max_bytes:
            raise ValueError("Remote image exceeds configured size limit.")

        buffer = io.BytesIO()
        total_bytes = 0
        for chunk in response.iter_content(chunk_size=64 * 1024):
            if not chunk:
                continue
            total_bytes += len(chunk)
            if total_bytes > settings.remote_image_max_bytes:
                raise ValueError("Remote image exceeds configured size limit.")
            buffer.write(chunk)

    buffer.seek(0)
    try:
        return _finalize_image(Image.open(buffer), settings)
    except UnidentifiedImageError as exc:
        raise ValueError("Remote URL did not contain a valid image.") from exc


def _load_local_image(path: Path, settings: Settings) -> Image.Image:
    try:
        return _finalize_image(Image.open(path), settings)
    except UnidentifiedImageError as exc:
        raise ValueError(f"Local file is not a valid image: {path}") from exc


def _load_data_image(source: str, settings: Settings) -> Image.Image:
    try:
        _, encoded = source.split(",", 1)
    except ValueError as exc:
        raise ValueError("Malformed data:image payload.") from exc

    estimated_max_length = ((settings.remote_image_max_bytes + 2) // 3) * 4
    if len(encoded) > estimated_max_length:
        raise ValueError("Embedded image exceeds configured size limit.")

    try:
        binary = base64.b64decode(encoded, validate=True)
    except binascii.Error as exc:
        raise ValueError("Malformed base64 image payload.") from exc
    if len(binary) > settings.remote_image_max_bytes:
        raise ValueError("Embedded image exceeds configured size limit.")

    try:
        return _finalize_image(Image.open(io.BytesIO(binary)), settings)
    except UnidentifiedImageError as exc:
        raise ValueError("Embedded payload did not contain a valid image.") from exc


def _finalize_image(image: Image.Image, settings: Settings) -> Image.Image:
    pixel_count = image.width * image.height
    hard_limit = max(settings.max_source_image_pixels * 4, settings.max_source_image_pixels)
    if pixel_count > hard_limit:
        raise ValueError("Source image dimensions exceed the hard safety limit.")

    normalized = ImageOps.exif_transpose(image)
    normalized.load()
    pixel_count = normalized.width * normalized.height
    if pixel_count > settings.max_source_image_pixels:
        scale = (settings.max_source_image_pixels / pixel_count) ** 0.5
        resized = (
            max(1, int(normalized.width * scale)),
            max(1, int(normalized.height * scale)),
        )
        normalized = normalized.resize(resized, Image.Resampling.LANCZOS)
    return normalized.convert("RGB")


def render_preview_image(artwork: PixelArtwork, scale: int = 8) -> Image.Image:
    width = artwork.width * scale
    height = artwork.height * scale
    preview = Image.new("RGB", (width, height))

    palette = [tuple(color.rgb) for color in artwork.palette]
    for y, row in enumerate(artwork.pixels):
        for x, color_index in enumerate(row):
            block = Image.new("RGB", (scale, scale), palette[color_index])
            preview.paste(block, (x * scale, y * scale))
    return preview


def image_to_png_bytes(image: Image.Image) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()
