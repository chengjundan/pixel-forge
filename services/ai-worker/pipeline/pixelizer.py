from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import uuid4

import numpy as np
from PIL import Image, ImageOps
from sklearn.cluster import KMeans

from pipeline.color_codes import build_palette_colors
from schemas import ArtworkMetadata, PixelArtwork, QuantizationMethod


@dataclass
class QuantizedImage:
    width: int
    height: int
    palette: np.ndarray
    labels: np.ndarray
    counts: np.ndarray
    method: QuantizationMethod


class Pixelizer:
    def quantize(
        self,
        image: Image.Image,
        target_size: int = 48,
        max_colors: int = 24,
        method: QuantizationMethod = "kmeans",
    ) -> QuantizedImage:
        fitted = self._resize_preserving_aspect_ratio(image, target_size)
        if method == "kmeans":
            return self._quantize_kmeans(fitted, max_colors)
        if method == "median_cut":
            return self._quantize_pillow(fitted, max_colors, method)
        return self._quantize_pillow(fitted, max_colors, method)

    def _resize_preserving_aspect_ratio(self, image: Image.Image, target_size: int) -> Image.Image:
        normalized = ImageOps.exif_transpose(image).convert("RGB")
        width, height = normalized.size
        if width <= 0 or height <= 0:
            raise ValueError("Image dimensions must be positive.")
        scale = target_size / max(width, height)
        resized_width = max(1, round(width * scale))
        resized_height = max(1, round(height * scale))
        return normalized.resize((resized_width, resized_height), Image.Resampling.LANCZOS)

    def _quantize_kmeans(self, image: Image.Image, max_colors: int) -> QuantizedImage:
        pixels = np.asarray(image, dtype=np.uint8).reshape(-1, 3)
        unique_colors = np.unique(pixels, axis=0)
        n_clusters = max(1, min(max_colors, len(unique_colors)))
        kmeans = KMeans(n_clusters=n_clusters, random_state=42, n_init=10)
        labels = kmeans.fit_predict(pixels)
        palette = np.clip(kmeans.cluster_centers_, 0, 255).astype(np.uint8)
        counts = np.bincount(labels, minlength=n_clusters)
        return QuantizedImage(image.width, image.height, palette, labels, counts, "kmeans")

    def _quantize_pillow(
        self,
        image: Image.Image,
        max_colors: int,
        method_name: QuantizationMethod,
    ) -> QuantizedImage:
        pil_method = Image.Quantize.MEDIANCUT if method_name == "median_cut" else Image.Quantize.FASTOCTREE
        quantized = image.quantize(colors=max_colors, method=pil_method, dither=Image.Dither.NONE)
        labels = np.asarray(quantized, dtype=np.uint8).reshape(-1)
        palette_data = np.asarray(quantized.getpalette(), dtype=np.uint8).reshape(-1, 3)
        used_indices, inverse = np.unique(labels, return_inverse=True)
        palette = palette_data[used_indices]
        counts = np.bincount(inverse, minlength=len(used_indices))
        return QuantizedImage(image.width, image.height, palette, inverse, counts, method_name)

    def encode_artwork(
        self,
        quantized: QuantizedImage,
        style: str,
        source_image_url: str,
        task_id: str,
        preview_url: str | None = None,
    ) -> PixelArtwork:
        palette = build_palette_colors(quantized.palette, quantized.counts)
        pixels = quantized.labels.reshape(quantized.height, quantized.width).tolist()

        return PixelArtwork(
            id=f"art_{uuid4().hex[:12]}",
            width=quantized.width,
            height=quantized.height,
            palette=palette,
            pixels=pixels,
            metadata=ArtworkMetadata(
                sourceImageUrl=source_image_url,
                generatedAt=datetime.now(timezone.utc),
                style=style,
                resolution=max(quantized.width, quantized.height),
                previewUrl=preview_url,
                taskId=task_id,
            ),
        )
