"""Command-line inference.  Example:

    python ml/predict.py path/to/photo.jpg --checkpoint runs/m1_weighted/best.pt

Prints the model's real output as JSON. Unusable input gives an error message and exit code 2, never a prediction.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dermai_ml.inference import Predictor  # noqa: E402
from dermai_ml.preprocessing import InvalidImageError  # noqa: E402


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("image")
    parser.add_argument("--checkpoint", required=True)
    args = parser.parse_args()
    predictor = Predictor(args.checkpoint)
    try:
        print(json.dumps(predictor.predict(args.image), indent=2))
    except InvalidImageError as exc:
        print(json.dumps({"error": {"code": exc.code, "message": exc.message}}, indent=2))
        sys.exit(2)


if __name__ == "__main__":
    main()
