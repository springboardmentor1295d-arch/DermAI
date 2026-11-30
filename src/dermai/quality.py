
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, UnidentifiedImageError


def assess_image_quality(image_path: str | Path) -> dict:
    """
    Calculate basic image-quality screening metrics.

    These metrics are not a medical suitability assessment.
    """
    path = Path(image_path)

    try:
        with Image.open(path) as image:
            image.load()
            rgb_image = image.convert("RGB")
            width, height = rgb_image.size
            rgb = np.asarray(rgb_image)

    except (
        OSError,
        ValueError,
        UnidentifiedImageError,
    ):
        return {
            "image": path.name,
            "readable": False,
            "width": None,
            "height": None,
            "brightness": None,
            "contrast": None,
            "blur_score": None,
            "flags": ["unreadable_image"],
        }

    # Convert RGB to grayscale for image-quality metrics.
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)

    brightness = float(np.mean(gray))
    contrast = float(np.std(gray))

    # Higher values often indicate more edges and fine detail.
    # This is only a rough blur indicator.
    blur_score = float(cv2.Laplacian(
        gray, cv2.CV_64F
    ).var())

    flags = []

    # Initial screening thresholds; calibrate after visual inspection.
    if brightness < 40:
        flags.append("possibly_too_dark")
    elif brightness > 215:
        flags.append("possibly_too_bright")

    if contrast < 20:
        flags.append("possibly_low_contrast")

    if blur_score < 50:
        flags.append("possibly_blurry")

    return {
        "image": path.name,
        "readable": True,
        "width": width,
        "height": height,
        "brightness": round(brightness, 2),
        "contrast": round(contrast, 2),
        "blur_score": round(blur_score, 2),
        "flags": flags,
    }
