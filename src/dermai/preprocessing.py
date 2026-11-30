
"""Image preprocessing utilities for DermAI."""

from io import BytesIO
from pathlib import Path
from typing import BinaryIO

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError


IMAGE_SIZE = (224, 224)


def preprocess_image(
    source: str | Path | bytes | BinaryIO,
    image_size: tuple[int, int] = IMAGE_SIZE,
) -> np.ndarray:
    """
    Load an image, convert it to RGB, resize it, and normalize pixels.

    Returns:
        A float32 NumPy array with shape (height, width, 3).
        Pixel values are in the range [0.0, 1.0].
    """
    if (
        len(image_size) != 2
        or any(
            not isinstance(value, int)
            or isinstance(value, bool)
            or value <= 0
            for value in image_size
        )
    ):
        raise ValueError("image_size must contain two positive integers.")

    if isinstance(source, bytes):
        source = BytesIO(source)

    try:
        with Image.open(source) as image:
            image = ImageOps.exif_transpose(image)
            image = image.convert("RGB")
            image = image.resize(
                image_size,
                Image.Resampling.BILINEAR,
            )
            pixels = np.asarray(image, dtype=np.float32) / 255.0

    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
    ) as exc:
        raise ValueError("Unable to preprocess the supplied image.") from exc

    return pixels
