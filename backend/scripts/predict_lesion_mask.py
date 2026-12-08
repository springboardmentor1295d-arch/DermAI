"""Generate a real lesion mask from a saved DermAI localization checkpoint."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

from app.ml.lesion_localization import INPUT_SIZE, load_model


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("--model", type=Path, default=Path("backend/models/localization/isic2016_tiny_unet.keras"))
    parser.add_argument("--output", type=Path, default=Path("reports/localization/isic2016_tiny/predicted-mask.png"))
    args = parser.parse_args()
    if not args.image.is_file():
        parser.error(f"Image file does not exist: {args.image}")
    if not args.model.is_file():
        parser.error(f"Model checkpoint does not exist: {args.model}")

    from PIL import UnidentifiedImageError
    try:
        with Image.open(args.image) as source:
            original_size = source.size
            image = source.convert("RGB").resize(INPUT_SIZE, Image.Resampling.BILINEAR)
            batch = np.expand_dims(np.asarray(image, dtype=np.float32) / 255.0, axis=0)
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        parser.error(f"Unsupported or unreadable image: {exc}")

    model = load_model(args.model)
    probabilities = model.predict(batch, verbose=0)[0, ..., 0]
    mask = Image.fromarray((probabilities >= 0.5).astype(np.uint8) * 255, mode="L")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    mask.resize(original_size, Image.Resampling.NEAREST).save(args.output)
    print(json.dumps({
        "image": str(args.image),
        "checkpoint": str(args.model),
        "output_mask": str(args.output),
        "input_size": list(INPUT_SIZE),
        "original_size": list(original_size),
        "threshold": 0.5,
        "predicted_foreground_fraction": float((probabilities >= 0.5).mean()),
        "task": "lesion segmentation prototype; not a diagnosis",
    }, indent=2))


if __name__ == "__main__":
    main()
