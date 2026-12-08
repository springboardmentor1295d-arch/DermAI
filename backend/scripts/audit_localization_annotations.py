"""Audit a dataset tree for image-level labels and spatial annotations.

This inventory pass finds candidate annotation assets and schema fields. It does
not certify their semantic correctness; candidate files require manual review.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET


IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}
TABULAR_EXTENSIONS = {".csv", ".tsv"}
TEXT_ANNOTATION_EXTENSIONS = {".json", ".jsonl", ".xml", ".txt", ".yaml", ".yml"}
SPATIAL_NAME = re.compile(r"(^|[/_ .-])(mask|masks|seg|segmentation|polygon|contour)([/_ .-]|$)", re.I)
BBOX_NAME = re.compile(r"(^|[/_ .-])(bbox|bboxes|box|boxes|bounding.?box)([/_ .-]|$)", re.I)
ANNOTATION_NAME = re.compile(r"(^|[/_ .-])(annotation|annotations|ground.?truth)([/_ .-]|$)", re.I)
SPATIAL_COLUMNS = {
    "mask", "mask_path", "segmentation", "segmentation_path", "polygon",
    "polygon_points", "rle", "contours", "annotation_mask", "mask_file",
}
BBOX_COLUMNS = {
    "bbox", "bboxes", "bounding_box", "bounding_boxes", "xmin", "x_min",
    "ymin", "y_min", "xmax", "x_max", "ymax", "y_max",
    "x1", "y1", "x2", "y2",
}
IMAGE_LABEL_COLUMNS = {"diagnostic", "diagnosis", "label", "label_id", "class", "class_name"}
DIAMETER_COLUMNS = {"diameter_1", "diameter_2", "lesion_diameter", "diameter"}


def normalized(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", value.strip().lower()).strip("_")


def inspect_tabular(path: Path, root: Path) -> dict:
    delimiter = "\t" if path.suffix.lower() == ".tsv" else ","
    try:
        with path.open("r", encoding="utf-8-sig", newline="", errors="replace") as stream:
            reader = csv.reader(stream, delimiter=delimiter)
            headers = next(reader, [])
    except OSError as exc:
        return {"path": str(path.relative_to(root)), "read_error": str(exc)}

    fields = {normalized(field) for field in headers}
    spatial = sorted(fields & SPATIAL_COLUMNS)
    boxes = sorted(fields & BBOX_COLUMNS)
    labels = sorted(fields & IMAGE_LABEL_COLUMNS)
    diameters = sorted(fields & DIAMETER_COLUMNS)
    return {
        "path": str(path.relative_to(root)),
        "columns": headers,
        "image_level_label_columns": labels,
        "spatial_mask_or_polygon_columns": spatial,
        "bounding_box_columns": boxes,
        "lesion_diameter_columns_not_spatial_annotations": diameters,
    }


def inspect_structured_annotation(path: Path, root: Path) -> dict | None:
    """Inspect structured annotation keys without returning annotation values."""
    relative = path.relative_to(root).as_posix()
    suffix = path.suffix.lower()
    if suffix not in {".json", ".jsonl", ".xml"}:
        return None
    try:
        if path.stat().st_size > 100 * 1024 * 1024:
            return {"path": relative, "inspection": "skipped_over_100mb"}
        keys: set[str] = set()

        def collect(value):
            if isinstance(value, dict):
                for key, child in value.items():
                    keys.add(normalized(str(key)))
                    collect(child)
            elif isinstance(value, list):
                for child in value:
                    collect(child)

        if suffix == ".json":
            data = json.loads(path.read_text(encoding="utf-8-sig"))
            collect(data)
        elif suffix == ".jsonl":
            with path.open("r", encoding="utf-8-sig", errors="replace") as stream:
                for index, line in enumerate(stream):
                    if index >= 1000:
                        break
                    if line.strip():
                        collect(json.loads(line))
        else:
            root_element = ET.parse(path).getroot()
            keys = {normalized(element.tag.rsplit("}", 1)[-1]) for element in root_element.iter()}
            keys.update(normalized(key) for element in root_element.iter() for key in element.attrib)
    except (OSError, UnicodeError, json.JSONDecodeError, ET.ParseError, RecursionError) as exc:
        return {"path": relative, "inspection": "read_error", "error": str(exc)}

    return {
        "path": relative,
        "inspection": "keys_only",
        "spatial_mask_or_polygon_keys": sorted(keys & SPATIAL_COLUMNS),
        "bounding_box_keys": sorted(keys & BBOX_COLUMNS),
    }


def audit(root: Path) -> dict:
    root = root.resolve()
    report = {
        "dataset_root": str(root),
        "dataset_present": root.is_dir(),
        "image_count": 0,
        "image_extensions": {},
        "image_level_metadata_files": [],
        "mask_or_polygon_asset_candidates": [],
        "bounding_box_asset_candidates": [],
        "tabular_metadata": [],
        "structured_annotation_metadata": [],
        "text_annotation_asset_candidates": [],
        "spatial_annotation_evidence": "not_audited",
        "limitations": [],
    }
    if not root.is_dir():
        report["spatial_annotation_evidence"] = "blocked_dataset_missing"
        report["limitations"].append(
            "Dataset root does not exist; no local images, labels, masks, or boxes can be verified."
        )
        return report

    files = [path for path in root.rglob("*") if path.is_file()]
    image_counts: dict[str, int] = {}
    mask_candidates: list[str] = []
    box_candidates: list[str] = []
    for path in files:
        relative = path.relative_to(root).as_posix()
        suffix = path.suffix.lower()
        if suffix in IMAGE_EXTENSIONS:
            report["image_count"] += 1
            image_counts[suffix] = image_counts.get(suffix, 0) + 1
            if SPATIAL_NAME.search(relative):
                mask_candidates.append(relative)
        if BBOX_NAME.search(relative):
            box_candidates.append(relative)
    report["image_extensions"] = dict(sorted(image_counts.items()))
    report["mask_or_polygon_asset_candidates"] = sorted(mask_candidates)
    report["bounding_box_asset_candidates"] = sorted(box_candidates)

    tabular = [path for path in files if path.suffix.lower() in TABULAR_EXTENSIONS]
    report["tabular_metadata"] = [inspect_tabular(path, root) for path in sorted(tabular)]
    for metadata in report["tabular_metadata"]:
        if metadata.get("image_level_label_columns"):
            report["image_level_metadata_files"].append(metadata["path"])
        if metadata.get("spatial_mask_or_polygon_columns"):
            report["mask_or_polygon_asset_candidates"].append(metadata["path"])
        if metadata.get("bounding_box_columns"):
            report["bounding_box_asset_candidates"].append(metadata["path"])

    structured = [path for path in files if path.suffix.lower() in {".json", ".jsonl", ".xml"}]
    report["structured_annotation_metadata"] = [
        inspected for path in sorted(structured)
        if (inspected := inspect_structured_annotation(path, root)) is not None
    ]
    for metadata in report["structured_annotation_metadata"]:
        if metadata.get("spatial_mask_or_polygon_keys"):
            report["mask_or_polygon_asset_candidates"].append(metadata["path"])
        if metadata.get("bounding_box_keys"):
            report["bounding_box_asset_candidates"].append(metadata["path"])

    text_files = [path for path in files if path.suffix.lower() in TEXT_ANNOTATION_EXTENSIONS]
    report["text_annotation_asset_candidates"] = sorted(
        str(path.relative_to(root))
        for path in text_files
        if SPATIAL_NAME.search(path.relative_to(root).as_posix())
        or BBOX_NAME.search(path.relative_to(root).as_posix())
        or ANNOTATION_NAME.search(path.relative_to(root).as_posix())
    )

    has_spatial_candidates = bool(
        report["mask_or_polygon_asset_candidates"]
        or report["bounding_box_asset_candidates"]
        or report["text_annotation_asset_candidates"]
    )
    report["spatial_annotation_evidence"] = (
        "candidate_files_require_manual_verification" if has_spatial_candidates
        else "no_spatial_annotation_candidates_found"
    )
    report["limitations"].append(
        "Filename and column scanning only discovers candidates; it cannot verify annotation meaning, coordinate convention, image-to-label pairing, or annotation quality."
    )
    report["limitations"].append(
        "Lesion diameter metadata is not a bounding box or pixel mask and is not treated as spatial ground truth."
    )
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset_root", type=Path, help="Root folder of the selected dataset")
    parser.add_argument("--output", type=Path, help="Optional JSON report path")
    args = parser.parse_args()
    report = audit(args.dataset_root)
    rendered = json.dumps(report, indent=2, ensure_ascii=False)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
