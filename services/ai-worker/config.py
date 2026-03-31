from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv
from utils.security import validate_trusted_http_url


def _get_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _get_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    return int(raw) if raw is not None else default


def _get_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    return float(raw) if raw is not None else default


BASE_DIR = Path(__file__).resolve().parent


def _resolve_path(value: str | Path) -> Path:
    path = Path(value).expanduser()
    if not path.is_absolute():
        path = BASE_DIR / path
    return path.resolve()


def _split_paths(raw: str | None) -> tuple[Path, ...]:
    if not raw:
        return ()
    return tuple(_resolve_path(part.strip()) for part in raw.split(",") if part.strip())


@dataclass(frozen=True)
class Settings:
    app_env: str
    log_level: str
    port: int
    replicate_api_token: str | None
    replicate_model: str
    replicate_lora_model: str | None
    controlnet_canny_model: str
    controlnet_openpose_model: str
    controlnet_depth_model: str
    replicate_num_inference_steps: int
    replicate_guidance_scale: float
    replicate_timeout_seconds: int
    controlnet_conditioning_scale: float
    mock_ai_mode: bool
    allow_mock_fallback: bool
    redis_url: str
    enforce_secure_redis: bool
    redis_socket_connect_timeout_seconds: float
    redis_socket_timeout_seconds: float
    redis_health_check_interval_seconds: int
    redis_max_connections: int
    queue_key: str
    bullmq_queue_name: str
    progress_key_prefix: str
    progress_channel_prefix: str
    result_key_prefix: str
    progress_ttl_seconds: int
    backend_result_url: str | None
    backend_timeout_seconds: int
    vision_api_url: str | None
    vision_api_key: str | None
    s3_bucket: str | None
    s3_region: str | None
    s3_endpoint_url: str | None
    s3_access_key_id: str | None
    s3_secret_access_key: str | None
    s3_public_base_url: str | None
    local_artifact_dir: Path
    allow_local_file_source: bool
    local_source_roots: tuple[Path, ...]
    allow_private_image_hosts: bool
    allow_private_callback_hosts: bool
    remote_image_timeout_seconds: int
    remote_image_max_bytes: int
    max_source_image_pixels: int
    preview_scale: int
    style_presets_path: Path
    controlnet_profiles_path: Path
    pixel_art_lora_url: str | None
    pixel_art_lora_scale: float

    @property
    def bullmq_wait_key(self) -> str:
        return f"bull:{self.bullmq_queue_name}:wait"

    def progress_key(self, task_id: str) -> str:
        return f"{self.progress_key_prefix}:{task_id}:progress"

    def progress_channel(self, task_id: str) -> str:
        return f"{self.progress_channel_prefix}:{task_id}"

    def result_key(self, task_id: str) -> str:
        return f"{self.result_key_prefix}:{task_id}"

    def bullmq_job_key(self, job_id: str) -> str:
        return f"bull:{self.bullmq_queue_name}:{job_id}"

    def bullmq_completed_key(self) -> str:
        return f"bull:{self.bullmq_queue_name}:completed"

    def bullmq_failed_key(self) -> str:
        return f"bull:{self.bullmq_queue_name}:failed"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    load_dotenv()

    app_env = os.getenv("APP_ENV", "development")
    artifact_dir = _resolve_path(os.getenv("LOCAL_ARTIFACT_DIR", ".artifacts"))
    artifact_dir.mkdir(parents=True, exist_ok=True)
    local_source_roots = _split_paths(os.getenv("LOCAL_SOURCE_ROOTS")) or (artifact_dir,)

    settings = Settings(
        app_env=app_env,
        log_level=os.getenv("LOG_LEVEL", "INFO"),
        port=_get_int("PORT", 8010),
        replicate_api_token=os.getenv("REPLICATE_API_TOKEN") or None,
        replicate_model=os.getenv("REPLICATE_MODEL", "stability-ai/sdxl"),
        replicate_lora_model=os.getenv("REPLICATE_LORA_MODEL") or None,
        controlnet_canny_model=os.getenv("CONTROLNET_CANNY_MODEL", "lucataco/sdxl-controlnet"),
        controlnet_openpose_model=os.getenv("CONTROLNET_OPENPOSE_MODEL", "lucataco/sdxl-controlnet-openpose"),
        controlnet_depth_model=os.getenv("CONTROLNET_DEPTH_MODEL", "lucataco/sdxl-controlnet-depth"),
        replicate_num_inference_steps=_get_int("REPLICATE_NUM_INFERENCE_STEPS", 30),
        replicate_guidance_scale=_get_float("REPLICATE_GUIDANCE_SCALE", 7.5),
        replicate_timeout_seconds=_get_int("REPLICATE_TIMEOUT_SECONDS", 180),
        controlnet_conditioning_scale=_get_float("CONTROLNET_CONDITIONING_SCALE", 0.7),
        mock_ai_mode=_get_bool("MOCK_AI_MODE", True),
        allow_mock_fallback=_get_bool("ALLOW_MOCK_FALLBACK", True),
        redis_url=os.getenv("REDIS_URL", "redis://localhost:6379/0"),
        enforce_secure_redis=_get_bool("ENFORCE_SECURE_REDIS", app_env.lower() == "production"),
        redis_socket_connect_timeout_seconds=_get_float("REDIS_SOCKET_CONNECT_TIMEOUT_SECONDS", 5.0),
        redis_socket_timeout_seconds=_get_float("REDIS_SOCKET_TIMEOUT_SECONDS", 5.0),
        redis_health_check_interval_seconds=_get_int("REDIS_HEALTH_CHECK_INTERVAL_SECONDS", 30),
        redis_max_connections=_get_int("REDIS_MAX_CONNECTIONS", 50),
        queue_key=os.getenv("QUEUE_KEY", "pixel-forge:jobs"),
        bullmq_queue_name=os.getenv("BULLMQ_QUEUE_NAME", "pixel-forge-generation"),
        progress_key_prefix=os.getenv("PROGRESS_KEY_PREFIX", "pixel-forge:task"),
        progress_channel_prefix=os.getenv("PROGRESS_CHANNEL_PREFIX", "pixel-forge:events"),
        result_key_prefix=os.getenv("RESULT_KEY_PREFIX", "pixel-forge:result"),
        progress_ttl_seconds=_get_int("PROGRESS_TTL_SECONDS", 86400),
        backend_result_url=os.getenv("BACKEND_RESULT_URL") or None,
        backend_timeout_seconds=_get_int("BACKEND_TIMEOUT_SECONDS", 30),
        vision_api_url=os.getenv("VISION_API_URL") or None,
        vision_api_key=os.getenv("VISION_API_KEY") or None,
        s3_bucket=os.getenv("S3_BUCKET") or None,
        s3_region=os.getenv("S3_REGION") or None,
        s3_endpoint_url=os.getenv("S3_ENDPOINT_URL") or None,
        s3_access_key_id=os.getenv("S3_ACCESS_KEY_ID") or None,
        s3_secret_access_key=os.getenv("S3_SECRET_ACCESS_KEY") or None,
        s3_public_base_url=os.getenv("S3_PUBLIC_BASE_URL") or None,
        local_artifact_dir=artifact_dir,
        allow_local_file_source=_get_bool("ALLOW_LOCAL_FILE_SOURCE", app_env.lower() != "production"),
        local_source_roots=local_source_roots,
        allow_private_image_hosts=_get_bool("ALLOW_PRIVATE_IMAGE_HOSTS", False),
        allow_private_callback_hosts=_get_bool("ALLOW_PRIVATE_CALLBACK_HOSTS", False),
        remote_image_timeout_seconds=_get_int("REMOTE_IMAGE_TIMEOUT_SECONDS", 30),
        remote_image_max_bytes=_get_int("REMOTE_IMAGE_MAX_BYTES", 10 * 1024 * 1024),
        max_source_image_pixels=_get_int("MAX_SOURCE_IMAGE_PIXELS", 16_000_000),
        preview_scale=_get_int("PREVIEW_SCALE", 8),
        style_presets_path=_resolve_path(os.getenv("STYLE_PRESETS_PATH", "config/style_presets.json")),
        controlnet_profiles_path=_resolve_path(os.getenv("CONTROLNET_PROFILES_PATH", "config/controlnet_profiles.json")),
        pixel_art_lora_url=os.getenv("PIXEL_ART_LORA_URL") or None,
        pixel_art_lora_scale=_get_float("PIXEL_ART_LORA_SCALE", 0.75),
    )

    _validate_settings(settings)
    logging.basicConfig(
        level=getattr(logging, settings.log_level.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s - %(message)s",
    )
    return settings


def _validate_settings(settings: Settings) -> None:
    if settings.port <= 0 or settings.port > 65535:
        raise ValueError("PORT must be between 1 and 65535.")
    if settings.replicate_num_inference_steps < 1:
        raise ValueError("REPLICATE_NUM_INFERENCE_STEPS must be positive.")
    if settings.replicate_timeout_seconds < 1:
        raise ValueError("REPLICATE_TIMEOUT_SECONDS must be positive.")
    if settings.backend_timeout_seconds < 1:
        raise ValueError("BACKEND_TIMEOUT_SECONDS must be positive.")
    if settings.redis_socket_connect_timeout_seconds <= 0:
        raise ValueError("REDIS_SOCKET_CONNECT_TIMEOUT_SECONDS must be positive.")
    if settings.redis_socket_timeout_seconds <= 0:
        raise ValueError("REDIS_SOCKET_TIMEOUT_SECONDS must be positive.")
    if settings.redis_health_check_interval_seconds < 0:
        raise ValueError("REDIS_HEALTH_CHECK_INTERVAL_SECONDS cannot be negative.")
    if settings.redis_max_connections < 1:
        raise ValueError("REDIS_MAX_CONNECTIONS must be at least 1.")
    if settings.preview_scale < 1:
        raise ValueError("PREVIEW_SCALE must be at least 1.")
    if settings.progress_ttl_seconds < 1:
        raise ValueError("PROGRESS_TTL_SECONDS must be positive.")
    if settings.remote_image_timeout_seconds < 1:
        raise ValueError("REMOTE_IMAGE_TIMEOUT_SECONDS must be positive.")
    if settings.remote_image_max_bytes < 1:
        raise ValueError("REMOTE_IMAGE_MAX_BYTES must be positive.")
    if settings.max_source_image_pixels < 1:
        raise ValueError("MAX_SOURCE_IMAGE_PIXELS must be positive.")
    if not 0.0 < settings.controlnet_conditioning_scale <= 2.0:
        raise ValueError("CONTROLNET_CONDITIONING_SCALE must be between 0 and 2.")
    if not 0.0 < settings.pixel_art_lora_scale <= 2.0:
        raise ValueError("PIXEL_ART_LORA_SCALE must be between 0 and 2.")
    if not settings.mock_ai_mode and not settings.replicate_api_token:
        raise ValueError("REPLICATE_API_TOKEN is required when MOCK_AI_MODE is false.")
    if not settings.style_presets_path.is_file():
        raise FileNotFoundError(f"Style preset file not found: {settings.style_presets_path}")
    if not settings.controlnet_profiles_path.is_file():
        raise FileNotFoundError(f"ControlNet profile file not found: {settings.controlnet_profiles_path}")
    if settings.backend_result_url:
        validate_trusted_http_url(
            settings.backend_result_url,
            allow_private=settings.allow_private_callback_hosts,
        )
    if settings.vision_api_url:
        validate_trusted_http_url(
            settings.vision_api_url,
            allow_private=settings.allow_private_image_hosts,
        )

    parsed_redis = urlparse(settings.redis_url)
    has_password = parsed_redis.password is not None
    uses_tls = parsed_redis.scheme == "rediss"
    if settings.enforce_secure_redis and (not uses_tls or not has_password):
        raise ValueError("REDIS_URL must use rediss:// and include a password when ENFORCE_SECURE_REDIS is enabled.")

    logger = logging.getLogger(__name__)
    if not uses_tls:
        logger.warning("Redis connection is not using TLS (scheme=%s).", parsed_redis.scheme or "unknown")
    if not has_password:
        logger.warning("Redis connection is configured without a password.")
