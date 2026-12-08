"""Descriptive image quality measurements; flags are capture heuristics only."""
from __future__ import annotations

from io import BytesIO

import numpy as np
from PIL import Image, ImageOps


def assess_image(data: bytes) -> dict:
    with Image.open(BytesIO(data)) as source:
        width, height = source.size
        orientation = source.getexif().get(274)
        image = ImageOps.exif_transpose(source).convert("RGB")
    gray = np.asarray(image.convert("L"), dtype=np.float32)
    brightness = float(gray.mean())
    contrast = float(gray.std())
    # Discrete Laplacian variance is a lightweight sharpness/blur proxy.
    lap = (-4 * gray + np.roll(gray, 1, 0) + np.roll(gray, -1, 0)
           + np.roll(gray, 1, 1) + np.roll(gray, -1, 1))
    sharpness = float(lap.var())
    flags = []
    if min(image.size) < 224:
        flags.append("low_resolution")
    if brightness < 40:
        flags.append("very_dark")
    elif brightness > 220:
        flags.append("very_bright")
    if contrast < 15:
        flags.append("low_contrast")
    if sharpness < 20:
        flags.append("possible_blur")
    return {
        "width": width,
        "height": height,
        "oriented_width": image.width,
        "oriented_height": image.height,
        "exif_orientation": orientation,
        "brightness_mean": round(brightness, 3),
        "contrast_stddev": round(contrast, 3),
        "sharpness_laplacian_variance": round(sharpness, 3),
        "flags": flags,
        "interpretation": "Descriptive capture heuristics only; not a diagnostic or validated image-quality score.",
    }
