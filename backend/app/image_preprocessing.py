"""Image validation and model-ready DermAI image preprocessing."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
import warnings

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError


IMAGE_SIZE = (224, 224)
MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


class ImageValidationError(ValueError):
    """A controlled validation error suitable for an API response."""


@dataclass(frozen=True)
class ProcessedImage:
    image_bytes: bytes
    model_pixels: np.ndarray
    model_input: np.ndarray
    source_format: str
    source_width: int
    source_height: int
    width: int
    height: int


def preprocess_image_bytes(data: bytes) -> ProcessedImage:
    """Validate, orient, RGB-convert, and resize to the shared model resolution.

    model_pixels is float32 RGB in [0, 255] for Keras Applications that include
    preprocessing in the model. model_input is the legacy MobileNetV2 transform
    in [-1, 1].
    """
    if not data:
        raise ImageValidationError("The uploaded file is empty.")
    if len(data) > MAX_FILE_SIZE:
        raise ImageValidationError("Maximum image size is 10 MB.")

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(data)) as check:
                source_format = (check.format or "").upper()
                source_width, source_height = check.size
                if source_format not in ALLOWED_FORMATS:
                    raise ImageValidationError(
                        "Upload a JPEG, PNG, or WebP image."
                    )
                if source_width <= 0 or source_height <= 0:
                    raise ImageValidationError("The image dimensions are invalid.")
                if source_width * source_height > MAX_IMAGE_PIXELS:
                    raise ImageValidationError("Image dimensions are too large.")
                check.verify()

            with Image.open(BytesIO(data)) as opened:
                image = ImageOps.exif_transpose(opened).convert("RGB")
                image = image.resize(IMAGE_SIZE, Image.Resampling.BILINEAR)
                pixels = np.asarray(image, dtype=np.float32)

            # Equivalent to MobileNetV2 preprocess_input for RGB values in [0, 255].
            model_input = np.expand_dims(pixels / 127.5 - 1.0, axis=0)
            output = BytesIO()
            image.save(output, format="JPEG", quality=95, optimize=True)

    except ImageValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError,
            Image.DecompressionBombWarning) as exc:
        raise ImageValidationError("The uploaded file is not a valid supported image.") from exc

    return ProcessedImage(
        image_bytes=output.getvalue(),
        model_pixels=np.expand_dims(pixels, axis=0),
        model_input=model_input,
        source_format=source_format,
        source_width=source_width,
        source_height=source_height,
        width=IMAGE_SIZE[0],
        height=IMAGE_SIZE[1],
    )


def preprocess_file(input_path: Path, output_path: Path) -> ProcessedImage:
    """Preprocess a local image and write the canonical 224x224 JPEG."""
    data = input_path.read_bytes()
    processed = preprocess_image_bytes(data)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(processed.image_bytes)
    return processed
