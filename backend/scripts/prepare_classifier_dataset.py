"""Validate PAD-UFES metadata, audit class distribution and create patient-wise splits.

Example for extracted Mendeley data:
  python backend/scripts/prepare_classifier_dataset.py `
    --images data/PAD-UFES-20/images --metadata data/PAD-UFES-20/metadata.csv `
    --image-column img_id --output data/PAD-UFES-20/preprocessed_224

Use the exact column names in the downloaded CSV. No test data is used to fit
preprocessing: files are independently resized and scaled only at model load.
"""
from __future__ import annotations

import argparse
import csv
import json
from collections import Counter
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError
from sklearn.model_selection import GroupShuffleSplit

CLASSES = ("ACK", "BCC", "MEL", "NEV", "SCC", "SEK")
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--images", required=True, type=Path)
    parser.add_argument("--metadata", required=True, type=Path)
    parser.add_argument("--image-column", default="img_id")
    parser.add_argument("--label-column", default="diagnostic")
    parser.add_argument("--patient-column", default="patient_id")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--test-size", type=float, default=.20)
    parser.add_argument("--validation-size", type=float, default=.125,
                        help="Fraction of non-test patient groups reserved for validation (0.125 gives about 10%% overall).")
    args = parser.parse_args()
    args.images = args.images.resolve()
    args.metadata = args.metadata.resolve()
    args.output = args.output.resolve()
    if not args.images.is_dir() or not args.metadata.is_file():
        parser.error("Both --images folder and --metadata CSV must exist.")
    if not 0 < args.test_size < .5 or not 0 < args.validation_size < .5:
        parser.error("Split proportions must be between zero and one half.")

    image_by_id: dict[str, Path] = {}
    for path in args.images.rglob("*"):
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS:
            key = path.stem.casefold()
            if key in image_by_id:
                parser.error(f"Duplicate image basename {path.stem}; resolve ambiguous metadata mapping first.")
            image_by_id[key] = path

    with args.metadata.open("r", encoding="utf-8-sig", newline="") as fp:
        reader = csv.DictReader(fp)
        columns = set(reader.fieldnames or [])
        required = {args.image_column, args.label_column, args.patient_column}
        if not required <= columns:
            parser.error(f"Metadata lacks required columns: {sorted(required-columns)}")
        source_rows = list(reader)
    if not source_rows:
        parser.error("Metadata contains no records.")

    rows, missing_images, missing_fields, seen_ids = [], [], Counter(), set()
    for line, row in enumerate(source_rows, start=2):
        image_id = (row.get(args.image_column) or "").strip()
        label = (row.get(args.label_column) or "").strip().upper()
        patient = (row.get(args.patient_column) or "").strip()
        if not image_id: missing_fields[args.image_column] += 1
        if not label: missing_fields[args.label_column] += 1
        if not patient: missing_fields[args.patient_column] += 1
        if not image_id or not label or not patient:
            continue
        if label not in CLASSES:
            parser.error(f"Unexpected diagnostic label {label!r} at CSV row {line}; expected {list(CLASSES)}")
        key = Path(image_id).stem.casefold()
        if key in seen_ids:
            parser.error(f"Duplicate metadata image id {image_id!r} at CSV row {line}.")
        seen_ids.add(key)
        image_path = image_by_id.get(key)
        if image_path is None:
            missing_images.append(image_id)
            continue
        rows.append({"image_id": image_id, "image_path": image_path, "patient_id": patient, "label": label,
                     "label_id": CLASSES.index(label)})

    if missing_fields or missing_images:
        parser.error(f"Cannot create a trustworthy split: missing required metadata={dict(missing_fields)}, unmatched image IDs={len(missing_images)}; see audit this input first.")
    if len({r["patient_id"] for r in rows}) < 5:
        parser.error("At least five distinct patient groups are required for train/validation/test splitting.")

    import numpy as np
    groups = np.asarray([r["patient_id"] for r in rows])
    indices = np.arange(len(rows))
    outer = GroupShuffleSplit(n_splits=1, test_size=args.test_size, random_state=args.seed)
    trainval_idx, test_idx = next(outer.split(indices, groups=groups))
    inner = GroupShuffleSplit(n_splits=1, test_size=args.validation_size, random_state=args.seed + 1)
    train_local, val_local = next(inner.split(trainval_idx, groups=groups[trainval_idx]))
    train_idx, val_idx = trainval_idx[train_local], trainval_idx[val_local]
    split_by_index = {int(i): "train" for i in train_idx}
    split_by_index.update({int(i): "validation" for i in val_idx})
    split_by_index.update({int(i): "test" for i in test_idx})

    output_images = args.output / "images"
    output_images.mkdir(parents=True, exist_ok=True)
    manifest = []
    for i, row in enumerate(rows):
        destination = output_images / f"{row['image_id']}.jpg"
        try:
            with Image.open(row["image_path"]) as image:
                image = ImageOps.exif_transpose(image).convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
                image.save(destination, format="JPEG", quality=95, optimize=True)
        except (OSError, ValueError, UnidentifiedImageError) as exc:
            parser.error(f"Could not decode {row['image_path']}: {exc}")
        manifest.append({"image_id": row["image_id"], "preprocessed_path": str(destination.resolve()),
                         "patient_id": row["patient_id"], "diagnostic": row["label"], "label_id": row["label_id"],
                         "split": split_by_index[i]})

    args.output.mkdir(parents=True, exist_ok=True)
    for split in ("train", "validation", "test"):
        subset = [row for row in manifest if row["split"] == split]
        with (args.output / f"{split}_labeled.csv").open("w", newline="", encoding="utf-8") as fp:
            writer = csv.DictWriter(fp, fieldnames=["preprocessed_path", "label_id", "patient_id", "image_id", "diagnostic"])
            writer.writeheader()
            for row in subset:
                writer.writerow({key: row[key] for key in writer.fieldnames})
    with (args.output / "split_manifest.csv").open("w", newline="", encoding="utf-8") as fp:
        writer = csv.DictWriter(fp, fieldnames=list(manifest[0]))
        writer.writeheader(); writer.writerows(manifest)

    class_counts = {split: dict(Counter(row["diagnostic"] for row in manifest if row["split"] == split))
                    for split in ("train", "validation", "test")}
    split_groups = {split: {row["patient_id"] for row in manifest if row["split"] == split}
                    for split in ("train", "validation", "test")}
    assert not (split_groups["train"] & split_groups["validation"] or split_groups["train"] & split_groups["test"]
                or split_groups["validation"] & split_groups["test"]), "Patient overlap detected."
    report = {"source_metadata": str(args.metadata), "source_images": str(args.images),
              "records": len(manifest), "patients": len(set(groups.tolist())), "class_order": list(CLASSES),
              "class_counts_by_split": class_counts,
              "patient_counts_by_split": {key: len(value) for key, value in split_groups.items()},
              "patient_overlap": False, "seed": args.seed,
              "split_proportions": {"test": args.test_size, "validation_of_remaining": args.validation_size},
              "resize": "EXIF transpose, RGB, 224x224 bilinear; MobileNetV2 normalization applied by training loader",
              "limitations": ["GroupShuffleSplit enforces patient separation but is not class-stratified; inspect split class counts.",
                              "Do not use the held-out test partition for training, threshold selection, or model fitting."]}
    (args.output / "split_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    with (args.output / "class_distribution.csv").open("w", newline="", encoding="utf-8") as fp:
        writer = csv.writer(fp); writer.writerow(["split", "diagnostic", "count", "percent_of_split"])
        for split in ("train", "validation", "test"):
            total = sum(class_counts[split].values())
            for label in CLASSES:
                count = class_counts[split].get(label, 0)
                writer.writerow([split, label, count, round(100 * count / total, 3) if total else 0])
    try:
        import matplotlib.pyplot as plt
        figure, axis = plt.subplots(figsize=(9, 4.5))
        x = np.arange(len(CLASSES)); width = .25
        for i, split in enumerate(("train", "validation", "test")):
            counts = [class_counts[split].get(label, 0) for label in CLASSES]
            axis.bar(x + (i - 1) * width, counts, width, label=split)
        axis.set_xticks(x, CLASSES); axis.set_ylabel("Images"); axis.set_title("PAD-UFES-20 class counts by patient-level split")
        axis.legend(); figure.tight_layout(); figure.savefig(args.output / "class_distribution.png", dpi=160); plt.close(figure)
        samples = []
        for label in CLASSES:
            match = next((row for row in rows if row["label"] == label), None)
            if match: samples.append((label, output_images / f"{match['image_id']}.jpg"))
        if samples:
            fig, axes = plt.subplots(1, len(samples), figsize=(3 * len(samples), 3))
            if len(samples) == 1: axes = [axes]
            for axis, (label, path) in zip(axes, samples):
                axis.imshow(Image.open(path)); axis.set_title(label); axis.axis("off")
            fig.tight_layout(); fig.savefig(args.output / "sample_gallery.png", dpi=160); plt.close(fig)
    except ImportError:
        print("Install matplotlib to create the diagnostic class chart and gallery.")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
