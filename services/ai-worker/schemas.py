from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


ContentType = Literal["person", "animal", "object", "scene"]
ControlNetType = Literal["canny", "openpose", "depth"]
StylePreset = Literal["cute", "cool", "realistic", "chibi"]
QuantizationMethod = Literal["kmeans", "median_cut", "octree"]
GenerateStep = Literal["queued", "analyzing", "generating", "pixelizing", "encoding", "complete", "failed"]


class GenerateParams(BaseModel):
    resolution: int = Field(default=48, ge=32, le=128)
    paletteSize: int = Field(default=24, ge=8, le=64)
    style: StylePreset = "cute"
    structureStrength: float | None = Field(default=None, ge=0.1, le=1.0)
    contentTypeHint: ContentType | None = None
    seed: int | None = None
    numCandidates: int = Field(default=1, ge=1, le=4)
    quantizationMethod: QuantizationMethod = "kmeans"
    enablePixelArtLora: bool = False
    pixelArtLoraScale: float | None = Field(default=None, ge=0.1, le=2.0)


class GenerationTask(BaseModel):
    taskId: str
    imageUrl: str
    params: GenerateParams
    userId: str | None = None
    sessionId: str | None = None
    callbackUrl: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class PaletteColor(BaseModel):
    code: str
    hex: str
    rgb: list[int]
    count: int | None = None
    name: str | None = None


class ArtworkMetadata(BaseModel):
    sourceImageUrl: str | None = None
    generatedAt: datetime | None = None
    style: StylePreset
    resolution: int
    previewUrl: str | None = None
    taskId: str | None = None


class PixelArtwork(BaseModel):
    id: str
    width: int
    height: int
    palette: list[PaletteColor]
    pixels: list[list[int]]
    history: list[dict[str, Any]] = Field(default_factory=list)
    metadata: ArtworkMetadata


class ProgressPayload(BaseModel):
    step: GenerateStep
    progress: int
    taskId: str
    details: dict[str, Any] = Field(default_factory=dict)


class CandidateResult(BaseModel):
    candidateIndex: int
    seed: int
    artwork: PixelArtwork
    previewUrl: str
    previewStorageKey: str | None = None
    model: str
    metadata: dict[str, Any] = Field(default_factory=dict)


class GenerationResult(BaseModel):
    taskId: str
    artwork: PixelArtwork
    previewUrl: str
    previewStorageKey: str | None = None
    contentType: ContentType
    controlNet: ControlNetType
    model: str
    candidates: list[CandidateResult] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)
