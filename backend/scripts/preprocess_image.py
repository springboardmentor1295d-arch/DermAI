"""Run the DermAI preprocessing prototype on one image."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.image_preprocessing import preprocess_file


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Input JPEG, PNG, or WebP image")
    parser.add_argument("output", type=Path, help="Output canonical JPEG path")
    args = parser.parse_args()

    processed = preprocess_file(args.input, args.output)
    print(json.dumps({
        "input": str(args.input),
        "output": str(args.output),
        "source_format": processed.source_format,
        "source_dimensions": [processed.source_width, processed.source_height],
        "processed_dimensions": [processed.width, processed.height],
        "model_input_shape": list(processed.model_input.shape),
        "model_input_dtype": str(processed.model_input.dtype),
        "normalized_range": [
            float(processed.model_input.min()),
            float(processed.model_input.max()),
        ],
        "normalization": "MobileNetV2 scale to [-1, 1]",
    }, indent=2))


if __name__ == "__main__":
    main()
