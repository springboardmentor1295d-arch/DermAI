"""Audit an image folder and optional CSV metadata for dataset EDA.

Example:
  python backend/scripts/audit_dataset.py data/PAD-UFES-20 --metadata metadata.csv \
    --image-column img_id --label-column diagnostic --patient-column patient_id

Without metadata this audits files only. It never guesses diagnostic labels.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path

from PIL import Image, ImageFilter, ImageStat, UnidentifiedImageError
import numpy as np

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image_root", type=Path)
    parser.add_argument("--metadata", type=Path)
    parser.add_argument("--image-column")
    parser.add_argument("--label-column")
    parser.add_argument("--patient-column")
    parser.add_argument("--output", type=Path, default=Path("dataset_audit"))
    args = parser.parse_args()
    root = args.image_root.resolve()
    if not root.is_dir():
        parser.error(f"image folder does not exist: {root}")

    files = sorted(p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS)
    records, corrupt, formats, dims, hashes = [], [], Counter(), Counter(), defaultdict(list)
    for path in files:
        try:
            raw = path.read_bytes()
            digest = hashlib.sha256(raw).hexdigest()
            with Image.open(path) as im:
                source_format = (im.format or "unknown").upper()
                im.verify()
            with Image.open(path) as im:
                im = im.convert("RGB")
                gray = im.convert("L")
                stat = ImageStat.Stat(gray)
                blur = ImageStat.Stat(gray.filter(ImageFilter.FIND_EDGES)).var[0]
                small = np.asarray(gray.resize((9, 8), Image.Resampling.LANCZOS), dtype=np.int16)
                bit_hash = 0
                for bit in (small[:, 1:] >= small[:, :-1]).flat:
                    bit_hash = (bit_hash << 1) | int(bit)
                with Image.open(path) as source:
                    exif_orientation = source.getexif().get(274)
                item = {"path": path.relative_to(root).as_posix(), "format": source_format,
                        "width": im.width, "height": im.height, "brightness": round(stat.mean[0], 2),
                        "contrast": round(stat.stddev[0], 2), "exif_orientation": exif_orientation,
                        "edge_variance_blur_proxy": round(blur, 2), "sha256": digest,
                        "difference_hash_64": f"{bit_hash:016x}"}
            records.append(item)
            formats[item["format"]] += 1
            dims[f"{item['width']}x{item['height']}"] += 1
            hashes[digest].append(item["path"])
        except (OSError, ValueError, UnidentifiedImageError) as exc:
            corrupt.append({"path": path.relative_to(root).as_posix(), "error": str(exc)})

    metadata = []
    if args.metadata:
        with args.metadata.open("r", encoding="utf-8-sig", newline="") as fp:
            metadata = list(csv.DictReader(fp))
    label_counts = Counter(row.get(args.label_column, "").strip() or "<missing>" for row in metadata) if args.label_column else Counter()
    missing = {col: count for col, count in (
        (column, sum(not (row.get(column) or "").strip() for row in metadata))
        for column in (metadata[0].keys() if metadata else ())) if count}
    for col in (args.image_column, args.label_column, args.patient_column):
        if col and col not in missing and metadata:
            missing[col] = 0
    duplicate_groups = [paths for paths in hashes.values() if len(paths) > 1]
    near_duplicate_pairs = []
    hash_records = [(item["path"], int(item["difference_hash_64"], 16), item["sha256"]) for item in records]
    for index, (path_a, hash_a, exact_a) in enumerate(hash_records):
        for path_b, hash_b, exact_b in hash_records[index + 1:]:
            distance = (hash_a ^ hash_b).bit_count()
            if exact_a != exact_b and distance <= 4:
                near_duplicate_pairs.append({"path_a": path_a, "path_b": path_b, "dhash_hamming_distance": distance})
    report = {"image_root": str(root), "images_found": len(files), "images_decoded": len(records),
              "corrupt_images": corrupt, "formats": dict(formats), "dimensions": dict(dims),
              "exact_duplicate_groups": duplicate_groups, "near_duplicate_pairs_dhash_le_4": near_duplicate_pairs,
              "image_quality": records,
              "metadata_file": str(args.metadata.resolve()) if args.metadata else None,
              "metadata_rows": len(metadata), "label_column": args.label_column,
              "class_counts": dict(label_counts), "missing_values": missing,
              "patient_column": args.patient_column,
              "patient_ids_available": bool(args.patient_column and metadata and any((r.get(args.patient_column) or "").strip() for r in metadata)),
              "near_duplicate_check": "64-bit difference hash; candidate pairs at Hamming distance <=4 require human review."}
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "audit.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    with (args.output / "image_quality.csv").open("w", newline="", encoding="utf-8") as fp:
        writer = csv.DictWriter(fp, fieldnames=list(records[0]) if records else ["path"])
        writer.writeheader(); writer.writerows(records)
    if label_counts:
        try:
            import matplotlib.pyplot as plt
            labels, counts = zip(*label_counts.items())
            fig, ax = plt.subplots(figsize=(max(7, len(labels)), 4.5))
            bars = ax.bar(labels, counts, color="#3d8d83")
            ax.set_ylabel("Images"); ax.set_title("Images by diagnostic class"); ax.tick_params(axis="x", rotation=35)
            total = sum(counts)
            for bar, count in zip(bars, counts):
                ax.text(bar.get_x()+bar.get_width()/2, bar.get_height(), f"{count} ({count/total:.1%})", ha="center", va="bottom", fontsize=8)
            fig.tight_layout(); fig.savefig(args.output / "class_distribution.png", dpi=160); plt.close(fig)
        except ImportError:
            print("matplotlib unavailable; class chart skipped")
    print(json.dumps({k: report[k] for k in ("images_found", "images_decoded", "formats", "dimensions", "class_counts", "missing_values", "patient_ids_available")}, indent=2))


if __name__ == "__main__":
    main()
