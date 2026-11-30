
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps


def detect_lesion(image_path, output_path=None):
    """Experimental central-region localization using OpenCV GrabCut.

    Returns a candidate bounding box (x, y, width, height).
    This method is not a clinically validated lesion detector.
    """
    image_path = Path(image_path)

    if not image_path.is_file():
        raise FileNotFoundError(f"Image not found: {image_path}")

    with Image.open(image_path) as source:
        rgb = np.asarray(
            ImageOps.exif_transpose(source).convert("RGB")
        )

    height, width = rgb.shape[:2]
    # Resize large images to speed up localization.
    MAX_DIMENSION = 512

    scale = min(1.0, MAX_DIMENSION / max(height, width))

    small_width = max(32, int(width * scale))
    small_height = max(32, int(height * scale))

    rgb = cv2.resize(
        rgb,
        (small_width, small_height),
        interpolation=cv2.INTER_AREA,
    )

    height, width = rgb.shape[:2]

    if height < 32 or width < 32:
        raise ValueError("Image is too small for localization.")

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)

    # Start with a central region, assuming the lesion is approximately
    # centered. This assumption must be validated on the dataset.
    margin_x = max(1, int(width * 0.15))
    margin_y = max(1, int(height * 0.15))
    rect = (
        margin_x,
        margin_y,
        width - 2 * margin_x,
        height - 2 * margin_y,
    )

    mask = np.zeros((height, width), np.uint8)
    bg_model = np.zeros((1, 65), np.float64)
    fg_model = np.zeros((1, 65), np.float64)

    try:
        cv2.grabCut(
            bgr,
            mask,
            rect,
            bg_model,
            fg_model,
            2,
            cv2.GC_INIT_WITH_RECT,
        )
    except cv2.error:
        return {
            "status": "unable_to_localize",
            "bbox": None,
            "message": "GrabCut could not segment this image.",
            "method": "grabcut_experimental",
        }

    foreground = np.where(
        (mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD),
        255,
        0,
    ).astype(np.uint8)

    # Remove small isolated regions.
    kernel = cv2.getStructuringElement(
        cv2.MORPH_ELLIPSE, (3, 3)
    )
    foreground = cv2.morphologyEx(
        foreground, cv2.MORPH_OPEN, kernel
    )

    count, labels, stats, centroids = cv2.connectedComponentsWithStats(
        foreground, connectivity=8
    )

    min_area = max(9, int(height * width * 0.001))
    max_area = int(height * width * 0.70)

    candidates = []

    for label in range(1, count):
        x, y, w, h, area = stats[label]

        if not min_area <= area <= max_area:
            continue

        cx, cy = centroids[label]
        center_distance = np.sqrt(
            ((cx - width / 2) / width) ** 2
            + ((cy - height / 2) / height) ** 2
        )

        # Prefer compact components near the image center.
        score = area / (1 + 8 * center_distance)
        candidates.append((score, x, y, w, h, area))

    if not candidates:
        return {
            "status": "unable_to_localize",
            "bbox": None,
            "message": "No suitable candidate region was found.",
            "method": "grabcut_experimental",
        }

    _, x, y, w, h, area = max(
        candidates, key=lambda item: item[0]
    )

    # Add a margin around the selected component.
    margin = max(2, int(0.05 * max(w, h)))
    x1 = max(0, x - margin)
    y1 = max(0, y - margin)
    x2 = min(width, x + w + margin)
    y2 = min(height, y + h + margin)

    bbox = (
    int(x1),
    int(y1),
    int(x2 - x1),
    int(y2 - y1),
)

    result = {
        "status": "candidate_found",
        "bbox": bbox,
        "image_size": (width, height),
        "candidate_area_fraction": round(
            area / (width * height), 4
        ),
        "method": "grabcut_experimental",
        "message": (
            "Candidate only; verify visually. "
            "This is not a validated lesion detector."
        ),
    }

    if output_path is not None:
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)

        annotated = bgr.copy()
        cv2.rectangle(
            annotated,
            (x1, y1),
            (x2 - 1, y2 - 1),
            (0, 255, 0),
            max(1, width // 150),
        )

        if not cv2.imwrite(str(output_path), annotated):
            raise OSError(f"Could not save image: {output_path}")

        result["output_path"] = str(output_path)

    return result
