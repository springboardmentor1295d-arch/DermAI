"""Fetch a deterministic small subset of the official ISIC 2016 Task 1 data.

Only the selected image/mask pairs are stored locally. Image members are read
from the official ZIP using HTTP byte ranges; the 600+ MB image archive is not
downloaded in full. The official ground-truth mask archive is small and is
read in memory.
"""

from __future__ import annotations

import argparse
from collections import OrderedDict
import csv
from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
import random
import urllib.request
import zipfile


IMAGE_ZIP_URL = "https://isic-archive.s3.amazonaws.com/challenges/2016/ISBI2016_ISIC_Part1_Training_Data.zip"
MASK_ZIP_URL = "https://isic-archive.s3.amazonaws.com/challenges/2016/ISBI2016_ISIC_Part1_Training_GroundTruth.zip"
DATA_PAGE_URL = "https://challenge.isic-archive.com/data/"
CHALLENGE_URL = "https://challenge.isic-archive.com/landing/2016/37/"
BLOCK_SIZE = 128 * 1024


class HttpRangeReader:
    """Minimal seekable reader over an HTTP server supporting Range requests."""

    def __init__(self, url: str):
        self.url = url
        request = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "DermAI research prototype"})
        with urllib.request.urlopen(request, timeout=60) as response:
            self.size = int(response.headers["Content-Length"])
        self.position = 0
        self.cache: OrderedDict[int, bytes] = OrderedDict()

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.position

    def seek(self, offset: int, whence: int = 0) -> int:
        if whence == 0:
            position = offset
        elif whence == 1:
            position = self.position + offset
        elif whence == 2:
            position = self.size + offset
        else:
            raise ValueError("invalid whence")
        if position < 0:
            raise ValueError("negative seek position")
        self.position = position
        return position

    def _block(self, block_start: int) -> bytes:
        cached = self.cache.get(block_start)
        if cached is not None:
            self.cache.move_to_end(block_start)
            return cached
        end = min(self.size, block_start + BLOCK_SIZE) - 1
        request = urllib.request.Request(
            self.url,
            headers={
                "Range": f"bytes={block_start}-{end}",
                "User-Agent": "DermAI research prototype",
            },
        )
        last_error = None
        for attempt in range(3):
            try:
                with urllib.request.urlopen(request, timeout=120) as response:
                    if response.status != 206:
                        raise RuntimeError(f"Server ignored byte-range request (HTTP {response.status}).")
                    data = response.read()
                break
            except (TimeoutError, OSError) as exc:
                last_error = exc
        else:
            raise TimeoutError(f"Could not retrieve archive range at byte {block_start} after 3 attempts") from last_error
        self.cache[block_start] = data
        self.cache.move_to_end(block_start)
        while len(self.cache) > 4:
            self.cache.popitem(last=False)
        return data

    def read(self, size: int = -1) -> bytes:
        if size is None or size < 0:
            size = max(0, self.size - self.position)
        remaining = min(size, max(0, self.size - self.position))
        chunks: list[bytes] = []
        while remaining:
            block_start = (self.position // BLOCK_SIZE) * BLOCK_SIZE
            block = self._block(block_start)
            offset = self.position - block_start
            count = min(remaining, len(block) - offset)
            if count <= 0:
                break
            chunks.append(block[offset : offset + count])
            self.position += count
            remaining -= count
        return b"".join(chunks)

    def close(self) -> None:
        self.cache.clear()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("data/localization/isic2016_small"))
    parser.add_argument("--samples", type=int, default=32)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument(
        "--max-image-mb",
        type=float,
        default=0.75,
        help="Transfer-limited subset only: sample among source JPEGs no larger than this compressed size.",
    )
    args = parser.parse_args()
    if args.samples < 20:
        parser.error("Use at least 20 pairs to create train, validation, and test partitions.")

    print("Reading the official mask index…", flush=True)
    mask_cache = args.output.parent / "_cache" / "isic2016_training_masks.zip"
    mask_cache.parent.mkdir(parents=True, exist_ok=True)
    if mask_cache.is_file():
        mask_archive_bytes = mask_cache.read_bytes()
    else:
        with urllib.request.urlopen(MASK_ZIP_URL, timeout=300) as response:
            mask_archive_bytes = response.read()
        mask_cache.write_bytes(mask_archive_bytes)
    with zipfile.ZipFile(BytesIO(mask_archive_bytes)) as mask_archive:
        masks = sorted(
            name for name in mask_archive.namelist()
            if name.lower().endswith("_segmentation.png")
        )
        args.output.mkdir(parents=True, exist_ok=True)
        image_dir = args.output / "images"
        mask_dir = args.output / "masks"
        image_dir.mkdir(exist_ok=True)
        mask_dir.mkdir(exist_ok=True)
        manifest_path = args.output / "manifest.csv"

        print("Reading the official image ZIP index with byte ranges…", flush=True)
        rows = []
        with zipfile.ZipFile(HttpRangeReader(IMAGE_ZIP_URL)) as image_archive:
            image_by_basename = {
                Path(info.filename).name: info
                for info in image_archive.infolist()
                if info.filename.lower().endswith(".jpg")
            }
            mask_by_basename = {Path(name).name: name for name in masks}
            max_bytes = int(args.max_image_mb * 1024 * 1024)
            candidates = [
                mask_by_basename[mask_basename]
                for image_basename, info in image_by_basename.items()
                if info.compress_size <= max_bytes
                and (mask_basename := image_basename[:-len(".jpg")] + "_Segmentation.png") in mask_by_basename
            ]
            print(f"Found {len(candidates)} paired JPEGs at or below {args.max_image_mb:.2f} MB compressed size.", flush=True)
            if args.samples > len(candidates):
                parser.error(
                    f"Only {len(candidates)} paired images satisfy --max-image-mb; "
                    "increase the limit or reduce --samples."
                )
            rng = random.Random(args.seed)
            selected = rng.sample(sorted(candidates), args.samples)
            rng.shuffle(selected)
            train_count = int(args.samples * 0.70)
            validation_count = int(args.samples * 0.15)
            split_by_mask = {
                name: ("train" if index < train_count else "validation" if index < train_count + validation_count else "test")
                for index, name in enumerate(selected)
            }
            for index, mask_name in enumerate(selected):
                mask_filename = Path(mask_name).name
                image_name = mask_filename[:-len("_Segmentation.png")] + ".jpg"
                image_id = image_name[:-len(".jpg")]
                image_path = image_dir / image_name
                mask_path = mask_dir / mask_filename
                if not image_path.is_file():
                    image_path.write_bytes(image_archive.read(image_by_basename[image_name].filename))
                if not mask_path.is_file():
                    mask_path.write_bytes(mask_archive.read(mask_name))
                rows.append({
                    "image_id": image_id,
                    "image_path": f"images/{image_name}",
                    "mask_path": f"masks/{mask_filename}",
                    "split": split_by_mask[mask_name],
                })
                print(f"Verified pair {index + 1}/{args.samples}: {image_id}", flush=True)

    with manifest_path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=["image_id", "image_path", "mask_path", "split"])
        writer.writeheader()
        writer.writerows(rows)

    metadata = {
        "dataset": "ISIC 2016 Challenge Task 1: Lesion Segmentation",
        "source_data_page": DATA_PAGE_URL,
        "source_task_page": CHALLENGE_URL,
        "image_archive": IMAGE_ZIP_URL,
        "mask_archive": MASK_ZIP_URL,
        "license": "CC0, as listed on the official ISIC challenge data page",
        "sample_count": len(rows),
        "split_counts": {
            split: sum(row["split"] == split for row in rows)
            for split in ("train", "validation", "test")
        },
        "seed": args.seed,
        "selection": (
            "random sample without replacement from paired official training image/mask filenames "
            f"whose JPEG compressed size is <= {args.max_image_mb:.2f} MB, to limit transfer volume"
        ),
        "maximum_jpeg_compressed_size_mb": args.max_image_mb,
        "downloaded_at_utc": datetime.now(timezone.utc).isoformat(),
        "patient_ids_available_in_download": False,
        "limitations": [
            "Dermoscopic images are a different acquisition domain from PAD-UFES smartphone clinical images.",
            "This small random subset is for a pipeline prototype, not a clinical-performance claim.",
            "Patient identifiers are not included in this challenge download; split is image-level.",
        ],
    }
    (args.output / "dataset-source.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metadata, indent=2))


if __name__ == "__main__":
    main()
