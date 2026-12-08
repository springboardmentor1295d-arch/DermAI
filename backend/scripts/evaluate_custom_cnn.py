"""Evaluate the saved custom CNN against the patient-level PAD-UFES test split."""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score


CLASSES = ["ACK", "BCC", "MEL", "NEV", "SCC", "SEK"]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", type=Path, required=True, help="PAD-UFES root with splits/ and preprocessed_224/")
    parser.add_argument("--model", type=Path, default=Path("backend/models/custom_cnn_baseline.keras"))
    parser.add_argument("--output-dir", type=Path, default=Path("reports/model_comparison/custom_cnn"))
    args = parser.parse_args()
    import tensorflow as tf

    rows = list(csv.DictReader((args.dataset_root / "splits" / "test.csv").open(encoding="utf-8-sig", newline="")))
    images, y_true = [], []
    class_ids = {name: index for index, name in enumerate(CLASSES)}
    for row in rows:
        label = row.get("diagnostic", "").strip()
        if label not in class_ids:
            raise ValueError(f"Unexpected test label {label!r} for {row.get('img_id')}")
        image_path = args.dataset_root / "preprocessed_224" / "test" / Path(row["img_id"]).name
        if not image_path.is_file():
            raise FileNotFoundError(image_path)
        with Image.open(image_path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            images.append(np.asarray(image, dtype=np.float32) / 255.0)
        y_true.append(class_ids[label])

    model = tf.keras.models.load_model(args.model, compile=False)
    probabilities = np.asarray(model.predict(np.stack(images), batch_size=16, verbose=1))
    y_pred = np.argmax(probabilities, axis=1)
    report = classification_report(y_true, y_pred, labels=list(range(len(CLASSES))), target_names=CLASSES,
                                   output_dict=True, zero_division=0)
    matrix = confusion_matrix(y_true, y_pred, labels=list(range(len(CLASSES))))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    result = {
        "model": "Three-convolution custom CNN",
        "test_images": len(y_true),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "macro_f1": float(f1_score(y_true, y_pred, average="macro")),
        "weighted_f1": float(f1_score(y_true, y_pred, average="weighted")),
        "mel_correct": int(np.sum((np.asarray(y_true) == class_ids["MEL"]) & (y_pred == class_ids["MEL"]))),
        "class_names": CLASSES,
        "classification_report": report,
        "confusion_matrix": matrix.tolist(),
        "test_split_used_for_training_or_calibration": False,
        "preprocessing": "RGB 224x224, float32 [0,1]",
    }
    (args.output_dir / "custom_cnn_test_metrics.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    with (args.output_dir / "custom_cnn_confusion_matrix.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle); writer.writerow(["actual/predicted", *CLASSES])
        writer.writerows([[label, *row] for label, row in zip(CLASSES, matrix)])
    print(json.dumps({key: result[key] for key in ("accuracy", "macro_f1", "weighted_f1", "mel_correct")}, indent=2))


if __name__ == "__main__":
    main()
