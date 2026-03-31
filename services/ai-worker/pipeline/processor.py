from __future__ import annotations

import random

from config import Settings
from pipeline.content_detector import ContentDetector
from pipeline.controlnet import ControlNetRouter
from pipeline.pixelizer import Pixelizer
from pipeline.replicate_client import ReplicateStylizer
from schemas import CandidateResult, GenerationResult, GenerationTask
from utils.image import load_image_from_source, render_preview_image
from utils.progress import ProgressReporterProtocol
from utils.storage import PreviewStorage


class PipelineProcessor:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.content_detector = ContentDetector(settings)
        self.controlnet_router = ControlNetRouter(settings)
        self.stylizer = ReplicateStylizer(settings)
        self.pixelizer = Pixelizer()
        self.preview_storage = PreviewStorage(settings)

    async def run(
        self,
        task: GenerationTask,
        progress: ProgressReporterProtocol | None = None,
    ) -> GenerationResult:
        if progress is not None:
            await progress.report_progress(task.taskId, "analyzing", 10)

        source_image = await load_image_from_source(task.imageUrl, self.settings)
        content_type = await self.content_detector.detect(
            task.imageUrl,
            source_image,
            hint=task.params.contentTypeHint,
        )
        controlnet = self.controlnet_router.select(content_type)

        num_candidates = task.params.numCandidates
        base_seed = task.params.seed if task.params.seed is not None else random.randint(1, 2_000_000_000)
        seeds = [base_seed + index for index in range(num_candidates)]

        candidates: list[CandidateResult] = []
        for index, seed in enumerate(seeds, start=1):
            if progress is not None:
                await progress.report_progress(
                    task.taskId,
                    "generating",
                    40,
                    details={
                        "contentType": content_type,
                        "controlNet": controlnet.name,
                        "candidateIndex": index,
                        "numCandidates": num_candidates,
                        "seed": seed,
                    },
                )

            candidate_params = task.params.model_copy(update={"seed": seed})
            generated = await self.stylizer.stylize(task.imageUrl, source_image, candidate_params, controlnet)

            if progress is not None:
                await progress.report_progress(
                    task.taskId,
                    "pixelizing",
                    80,
                    details={"candidateIndex": index, "numCandidates": num_candidates},
                )

            quantized = self.pixelizer.quantize(
                generated.image,
                target_size=task.params.resolution,
                max_colors=task.params.paletteSize,
                method=task.params.quantizationMethod,
            )
            artwork = self.pixelizer.encode_artwork(
                quantized,
                task.params.style,
                task.imageUrl,
                task.taskId,
            )
            preview_image = render_preview_image(artwork, scale=self.settings.preview_scale)
            preview_url, storage_key = await self.preview_storage.store(task.taskId, preview_image, variant=f"c{index}")
            artwork.metadata.previewUrl = preview_url

            candidates.append(
                CandidateResult(
                    candidateIndex=index,
                    seed=seed,
                    artwork=artwork,
                    previewUrl=preview_url,
                    previewStorageKey=storage_key,
                    model=generated.model,
                    metadata={
                        "usedMock": generated.used_mock,
                        "replicateOutputUrl": generated.output_url,
                        "controlNetReason": controlnet.reason,
                        "quantizationMethod": task.params.quantizationMethod,
                        "pixelArtLoraEnabled": task.params.enablePixelArtLora,
                    },
                )
            )

        if progress is not None:
            await progress.report_progress(
                task.taskId,
                "encoding",
                95,
                details={"numCandidates": num_candidates, "quantizationMethod": task.params.quantizationMethod},
            )

        primary = candidates[0]
        result = GenerationResult(
            taskId=task.taskId,
            artwork=primary.artwork,
            previewUrl=primary.previewUrl,
            previewStorageKey=primary.previewStorageKey,
            contentType=content_type,
            controlNet=controlnet.name,
            model=primary.model,
            candidates=candidates,
            metadata={
                "controlNetReason": controlnet.reason,
                "numCandidates": num_candidates,
                "quantizationMethod": task.params.quantizationMethod,
                "pixelArtLoraEnabled": task.params.enablePixelArtLora,
                "seeds": seeds,
            },
        )

        if progress is not None:
            await progress.report_complete(
                task.taskId,
                artwork_id=primary.artwork.id,
                preview_url=primary.previewUrl,
            )

        return result
