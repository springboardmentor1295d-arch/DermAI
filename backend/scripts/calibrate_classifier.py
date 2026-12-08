"""Fit temperature scaling on a validation split only; never fit on test data."""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy.optimize import minimize_scalar


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("validation_csv", type=Path)
    parser.add_argument("--model", type=Path, default=Path("backend/models/dermai_mobilenetv2.keras"))
    parser.add_argument("--output", type=Path, default=Path("backend/models/classifier_calibration.json"))
    args = parser.parse_args()
    if "validation" not in args.validation_csv.stem.lower() or "test" in args.validation_csv.stem.lower():
        raise SystemExit("Refusing to fit calibration: input filename must identify a validation split, not test.")

    import tensorflow as tf

    rows = list(csv.DictReader(args.validation_csv.open(encoding="utf-8-sig", newline="")))
    if not rows or not {"preprocessed_path", "label_id"}.issubset(rows[0]):
        raise SystemExit("Validation CSV must contain preprocessed_path and label_id columns.")
    images, labels = [], []
    for row in rows:
        path = Path(row["preprocessed_path"])
        if not path.is_file():
            raise FileNotFoundError(path)
        with Image.open(path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            pixels = np.asarray(image, dtype=np.float32) / 127.5 - 1.0
        images.append(pixels)
        labels.append(int(row["label_id"]))
    model = tf.keras.models.load_model(args.model, compile=False)
    probabilities = np.asarray(model.predict(np.stack(images), batch_size=16, verbose=1), dtype=np.float64)
    y = np.asarray(labels, dtype=np.int64)
    if probabilities.shape != (len(y), 6) or not np.isfinite(probabilities).all():
        raise SystemExit("Model output does not match the six-class validation labels.")
    probabilities = np.clip(probabilities, 1e-12, 1.0)
    probabilities /= probabilities.sum(axis=1, keepdims=True)

    def nll(log_temperature: float) -> float:
        scaled = np.log(probabilities) / np.exp(log_temperature)
        scaled -= scaled.max(axis=1, keepdims=True)
        log_norm = np.log(np.exp(scaled).sum(axis=1))
        return float(np.mean(-scaled[np.arange(len(y)), y] + log_norm))

    before = nll(0.0)
    fitted = minimize_scalar(nll, bounds=(np.log(0.05), np.log(20.0)), method="bounded")
    temperature = float(np.exp(fitted.x))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({
        "method": "temperature_scaling",
        "temperature": temperature,
        "validation_records": int(len(y)),
        "validation_nll_before": before,
        "validation_nll_after": float(fitted.fun),
        "fit_split": args.validation_csv.name,
        "test_data_used_for_fit": False,
        "model_sha256": __import__("hashlib").sha256(args.model.read_bytes()).hexdigest(),
    }, indent=2), encoding="utf-8")
    print(args.output)
    print(f"temperature={temperature:.5f}; validation NLL {before:.4f} -> {fitted.fun:.4f}")


if __name__ == "__main__":
    main()
