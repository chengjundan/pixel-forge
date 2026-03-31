from __future__ import annotations

import asyncio

from PIL import Image

from config import Settings
from utils.image import image_to_png_bytes
from utils.security import sanitize_storage_component

try:
    import boto3
except Exception:
    boto3 = None


class PreviewStorage:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def store(self, task_id: str, image: Image.Image, variant: str | None = None) -> tuple[str, str | None]:
        if self.settings.s3_bucket and boto3 is not None:
            return await asyncio.to_thread(self._store_s3, task_id, image, variant)
        return await asyncio.to_thread(self._store_local, task_id, image, variant)

    def _store_local(self, task_id: str, image: Image.Image, variant: str | None) -> tuple[str, str | None]:
        previews_dir = self.settings.local_artifact_dir / "previews"
        previews_dir.mkdir(parents=True, exist_ok=True)
        safe_task_id = sanitize_storage_component(task_id, default="task")
        safe_variant = sanitize_storage_component(variant, default="preview") if variant else None
        suffix = f"-{safe_variant}" if safe_variant else ""
        file_path = previews_dir / f"{safe_task_id}{suffix}.png"
        image.save(file_path, format="PNG")
        return str(file_path), str(file_path)

    def _store_s3(self, task_id: str, image: Image.Image, variant: str | None) -> tuple[str, str | None]:
        client = boto3.client(
            "s3",
            region_name=self.settings.s3_region,
            endpoint_url=self.settings.s3_endpoint_url,
            aws_access_key_id=self.settings.s3_access_key_id,
            aws_secret_access_key=self.settings.s3_secret_access_key,
        )
        safe_task_id = sanitize_storage_component(task_id, default="task")
        safe_variant = sanitize_storage_component(variant, default="preview") if variant else None
        suffix = f"-{safe_variant}" if safe_variant else ""
        key = f"pixel-forge/previews/{safe_task_id}{suffix}.png"
        client.put_object(
            Bucket=self.settings.s3_bucket,
            Key=key,
            Body=image_to_png_bytes(image),
            ContentType="image/png",
        )

        if self.settings.s3_public_base_url:
            return f"{self.settings.s3_public_base_url.rstrip('/')}/{key}", key

        endpoint = self.settings.s3_endpoint_url or f"https://{self.settings.s3_bucket}.s3.amazonaws.com"
        return f"{endpoint.rstrip('/')}/{key}", key
