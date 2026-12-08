"""Copy the audited, patient-split PAD-UFES-20 images into this project.

The package contains the 224x224 prepared PNGs and minimum metadata needed to
train from a moved project folder. It does not copy the large source archives.
"""
from __future__ import annotations

import argparse
import csv
import json
import shutil
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SPLITS = ("train", "validation", "test")
CLASSES = ("ACK", "BCC", "MEL", "NEV", "SCC", "SEK")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT.parent / "Dataset1",
                        help="Audited Dataset1 folder (default: sibling Dataset1).")
    parser.add_argument("--target", type=Path, default=ROOT / "data" / "PAD-UFES-20",
                        help="Destination inside the project folder.")
    args = parser.parse_args()
    source = args.source.resolve()
    target = args.target.resolve()
    source_preprocessed = source / "preprocessed_224"
    if not (source / "metadata.csv").is_file() or not source_preprocessed.is_dir():
        parser.error(f"Expected metadata.csv and preprocessed_224/ under {source}")

    target_preprocessed = target / "preprocessed_224"
    target_preprocessed.mkdir(parents=True, exist_ok=True)
    manifest: list[dict[str, str | int]] = []
    class_counts: dict[str, dict[str, int]] = {}
    patient_groups: dict[str, set[str]] = {}

    for split in SPLITS:
        source_csv = source_preprocessed / f"{split}_labeled.csv"
        source_images = source_preprocessed / split
        if not source_csv.is_file() or not source_images.is_dir():
            parser.error(f"Missing {split} manifest or image folder under {source_preprocessed}")

        destination_images = target_preprocessed / split
        destination_images.mkdir(parents=True, exist_ok=True)
        split_counts: Counter[str] = Counter()
        patient_groups[split] = set()
        output_rows = []
        with source_csv.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            required = {"preprocessed_path", "label_id", "patient_id", "diagnostic"}
            columns = set(reader.fieldnames or [])
            if not required.issubset(columns) or not ({"image_id", "img_id"} & columns):
                parser.error(f"{source_csv} must include {sorted(required)}")
            for row in reader:
                image_name = Path(row["preprocessed_path"]).name
                image_source = source_images / image_name
                if not image_source.is_file():
                    parser.error(f"Missing prepared image: {image_source}")
                label = row["diagnostic"].strip().upper()
                patient = row["patient_id"].strip()
                image_id = (row.get("image_id") or row.get("img_id") or "").strip()
                label_id = int(row["label_id"])
                if label not in CLASSES or label_id != CLASSES.index(label) or not patient or not image_id:
                    parser.error(f"Invalid class or identity fields in {source_csv}: {row}")
                shutil.copy2(image_source, destination_images / image_name)
                relative_path = f"{split}/{image_name}"
                output_rows.append({
                    "preprocessed_path": relative_path,
                    "label_id": label_id,
                    "patient_id": patient,
                    "image_id": image_id,
                    "diagnostic": label,
                })
                manifest.append({**output_rows[-1], "split": split})
                split_counts[label] += 1
                patient_groups[split].add(patient)

        with (target_preprocessed / f"{split}_labeled.csv").open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=["preprocessed_path", "label_id", "patient_id", "image_id", "diagnostic"])
            writer.writeheader()
            writer.writerows(output_rows)
        class_counts[split] = {label: split_counts[label] for label in CLASSES}

    for index, left in enumerate(SPLITS):
        for right in SPLITS[index + 1:]:
            overlap = patient_groups[left] & patient_groups[right]
            if overlap:
                parser.error(f"Patient leakage between {left} and {right}: {len(overlap)} IDs overlap")

    with (target_preprocessed / "split_manifest.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=["preprocessed_path", "label_id", "patient_id", "image_id", "diagnostic", "split"])
        writer.writeheader()
        writer.writerows(manifest)
    shutil.copy2(source / "metadata.csv", target / "metadata.csv")

    report = {
        "dataset": "PAD-UFES-20",
        "records": len(manifest),
        "class_order": list(CLASSES),
        "class_counts_by_split": class_counts,
        "patient_counts_by_split": {split: len(patient_groups[split]) for split in SPLITS},
        "patient_overlap": False,
        "image_format": "PNG",
        "prepared_dimensions": [224, 224],
        "split_manifest": "preprocessed_224/split_manifest.csv",
        "source_metadata": "metadata.csv",
    }
    (target / "dataset_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (target / "DATASET_CITATION.md").write_text(
        "# PAD-UFES-20 data attribution\n\n"
        "Pacheco, A. G. C. et al. (2020). PAD-UFES-20: a skin lesion dataset composed of patient data and clinical images collected from smartphones. Mendeley Data, Version 1. DOI: [10.17632/zr7vgbcyr2.1](https://doi.org/10.17632/zr7vgbcyr2.1).\n\n"
        "Dataset record: [Mendeley Data](https://data.mendeley.com/datasets/zr7vgbcyr2/1). The record states CC BY 4.0. Retain this attribution and license when redistributing the included, resized images and metadata. The bundled data here contains the audited 224x224 prepared images; it excludes the original multi-gigabyte image archives.\n",
        encoding="utf-8",
    )
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
