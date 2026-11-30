"""Deterministic image preprocessing (no training-set statistics)."""

from __future__ import annotations

import io
from dataclasses import asdict, dataclass

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import settings

ALLOWED_FORMATS = {"JPEG", "PNG"}
PREPROCESS_VERSION = settings.preprocess_version


class ImageValidationError(ValueError):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


@dataclass
class QualityMetrics:
    width: int
    height: int
    brightness: float
    contrast: float
    laplacian_variance: float
    flags: list[str]
    dark_pixel_fraction: float = 0.0
    bright_pixel_fraction: float = 0.0


@dataclass
class PreprocessOutput:
    rgb: Image.Image | None
    array_0_1: np.ndarray | None
    quality: QualityMetrics
    quality_status: str
    parameters: dict
    original_width: int
    original_height: int
    oriented_width: int
    oriented_height: int


def _laplacian_variance(gray: np.ndarray) -> float:
    k = np.array([[0, 1, 0], [1, -4, 1], [0, 1, 0]], dtype=np.float32)
    x = gray.astype(np.float32)
    padded = np.pad(x, 1, mode="edge")
    out = (
        k[0, 1] * padded[0:-2, 1:-1]
        + k[1, 0] * padded[1:-1, 0:-2]
        + k[1, 1] * padded[1:-1, 1:-1]
        + k[1, 2] * padded[1:-1, 2:]
        + k[2, 1] * padded[2:, 1:-1]
    )
    return float(out.var())


def load_and_validate(data: bytes) -> tuple[Image.Image, str]:
    if not data:
        raise ImageValidationError("Empty file")
    if len(data) > settings.max_upload_bytes:
        raise ImageValidationError("File exceeds maximum size", 413)

    try:
        with Image.open(io.BytesIO(data)) as probe:
            probe.verify()
        image = Image.open(io.BytesIO(data))
        image.load()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError("File is not a readable JPEG or PNG image") from exc

    fmt = (image.format or "").upper()
    if fmt not in ALLOWED_FORMATS:
        raise ImageValidationError("Unsupported image format", 415)

    mime = "image/png" if fmt == "PNG" else "image/jpeg"
    width, height = image.size
    if width <= 0 or height <= 0:
        raise ImageValidationError("Image has invalid dimensions")
    if min(width, height) < settings.min_image_side:
        raise ImageValidationError(
            f"Image is too small; minimum side is {settings.min_image_side}px"
        )
    return image, mime


def apply_exif_orientation(image: Image.Image) -> Image.Image:
    return ImageOps.exif_transpose(image)


def to_rgb(image: Image.Image) -> Image.Image:
    if image.mode == "RGB":
        return image
    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.split()[-1])
        return background
    return image.convert("RGB")


def letterbox(image: Image.Image, size: int) -> Image.Image:
    """Resize preserving aspect ratio; pad with black to a square."""
    image = image.copy()
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (size, size), (0, 0, 0))
    offset = ((size - image.width) // 2, (size - image.height) // 2)
    canvas.paste(image, offset)
    return canvas


def assess_quality(rgb: Image.Image) -> QualityMetrics:
    thumb = rgb.copy()
    thumb.thumbnail((256, 256))
    arr = np.asarray(thumb, dtype=np.float32)
    gray = np.asarray(thumb.convert("L"), dtype=np.float32)
    brightness = float(arr.mean())
    contrast = float(arr.std())
    blur = _laplacian_variance(gray)
    dark_fraction = float(np.mean(gray < settings.dark_pixel_threshold))
    bright_fraction = float(np.mean(gray > settings.bright_pixel_threshold))
    flags: list[str] = []
    if min(rgb.size) < settings.warn_image_side:
        flags.append("low_resolution")
    if brightness < settings.brightness_low:
        flags.append("too_dark")
    if brightness > settings.brightness_high:
        flags.append("too_bright")
    if contrast < settings.contrast_low:
        flags.append("low_contrast")
    if blur < settings.blur_warn:
        flags.append("possible_blur")
    if dark_fraction > settings.extreme_pixel_fraction_warn:
        flags.append("many_dark_pixels")
    if bright_fraction > settings.extreme_pixel_fraction_warn:
        flags.append("many_bright_pixels")
    return QualityMetrics(
        width=rgb.width,
        height=rgb.height,
        brightness=round(brightness, 3),
        contrast=round(contrast, 3),
        laplacian_variance=round(blur, 3),
        dark_pixel_fraction=round(dark_fraction, 5),
        bright_pixel_fraction=round(bright_fraction, 5),
        flags=flags,
    )


def quality_status_from_metrics(metrics: QualityMetrics) -> str:
    return "warning" if metrics.flags else "pass"


QUALITY_ISSUE_MESSAGES = {
    "low_resolution": "Image resolution is below the recommended minimum.",
    "too_dark": "Image is too dark.",
    "too_bright": "Image is too bright.",
    "low_contrast": "Image contrast is too low.",
    "possible_blur": "Image may be out of focus.",
    "many_dark_pixels": "A high fraction of image pixels is very dark.",
    "many_bright_pixels": "A high fraction of image pixels is very bright.",
}


def quality_message(metrics: QualityMetrics, quality_status: str) -> str:
    if quality_status == "pass":
        return "Image passed the automated quality checks. Lesion visibility still requires human review."
    issues = [QUALITY_ISSUE_MESSAGES[flag] for flag in metrics.flags if flag in QUALITY_ISSUE_MESSAGES]
    if not issues:
        return "Quality warnings are present. Please review and replace or recapture before analysis."
    return "Please replace or recapture this image before analysis. " + " ".join(issues)


def preprocess_pil(image: Image.Image) -> PreprocessOutput:
    original_width, original_height = image.size
    oriented = apply_exif_orientation(image)
    rgb = to_rgb(oriented)
    quality = assess_quality(rgb)
    qstatus = quality_status_from_metrics(quality)
    oriented_width, oriented_height = rgb.size
    params = {
        "color_space": "RGB",
        "alpha_background": [255, 255, 255],
        "resize": "letterbox",
        "interpolation": "LANCZOS",
        "pad_value": [0, 0, 0],
        "target_size": [settings.target_size, settings.target_size],
        "normalization": "divide_by_255",
        "value_range": [0.0, 1.0],
        "channel_order": "HWC_RGB",
        "exif_orientation_applied": True,
        "preprocess_version": PREPROCESS_VERSION,
        "uses_training_set_statistics": False,
        "preprocessing_performed": qstatus == "pass",
        "original_size": [original_width, original_height],
        "oriented_size": [oriented_width, oriented_height],
        "processed_size": None,
        "min_side_px": settings.min_image_side,
        "quality_thresholds": {
            "brightness_low": settings.brightness_low,
            "brightness_high": settings.brightness_high,
            "contrast_low": settings.contrast_low,
            "blur_warn_laplacian_var": settings.blur_warn,
            "warn_min_side": settings.warn_image_side,
            "dark_pixel_threshold": settings.dark_pixel_threshold,
            "bright_pixel_threshold": settings.bright_pixel_threshold,
            "extreme_pixel_fraction_warn": settings.extreme_pixel_fraction_warn,
            "threshold_source": "PAD-UFES-20 EDA plus conservative defaults; not a clinical cutoff",
        },
        "human_review_limitations": [
            "lesion_visibility_not_automated",
            "background_interference_not_automated",
        ],
    }
    if qstatus == "warning":
        return PreprocessOutput(
            rgb=None,
            array_0_1=None,
            quality=quality,
            quality_status=qstatus,
            parameters=params,
            original_width=original_width,
            original_height=original_height,
            oriented_width=oriented_width,
            oriented_height=oriented_height,
        )

    sized = letterbox(rgb, settings.target_size)
    array = np.asarray(sized, dtype=np.float32) / 255.0
    params["processed_size"] = [sized.width, sized.height]
    return PreprocessOutput(
        rgb=sized,
        array_0_1=array,
        quality=quality,
        quality_status=qstatus,
        parameters=params,
        original_width=original_width,
        original_height=original_height,
        oriented_width=oriented_width,
        oriented_height=oriented_height,
    )


def run_pipeline(data: bytes) -> tuple[str, PreprocessOutput]:
    image, mime = load_and_validate(data)
    processed = preprocess_pil(image)
    return mime, processed


def metrics_dict(q: QualityMetrics) -> dict:
    return asdict(q)
