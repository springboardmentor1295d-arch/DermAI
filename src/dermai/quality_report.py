
import csv
from collections import Counter
from pathlib import Path

from dermai.quality import assess_image_quality


PROJECT_ROOT = Path(__file__).resolve().parents[2]
IMAGE_ROOT = PROJECT_ROOT / "data" / "raw" / "images"
REPORT_DIR = PROJECT_ROOT / "reports"
CSV_PATH = REPORT_DIR / "image_quality_report.csv"


def main():
    image_paths = sorted(
        path
        for path in IMAGE_ROOT.rglob("*")
        if path.is_file()
        and path.suffix.lower() in {".png", ".jpg", ".jpeg"}
    )

    if not image_paths:
        raise RuntimeError(f"No images found under {IMAGE_ROOT}")

    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    flag_counts = Counter()
    unreadable_count = 0

    fieldnames = [
        "image",
        "readable",
        "width",
        "height",
        "brightness",
        "contrast",
        "blur_score",
        "flags",
    ]

    with CSV_PATH.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=fieldnames)
        writer.writeheader()

        for index, image_path in enumerate(image_paths, start=1):
            result = assess_image_quality(image_path)
            result["flags"] = ";".join(result["flags"])

            writer.writerow(result)

            if not result["readable"]:
                unreadable_count += 1

            for flag in result["flags"].split(";"):
                if flag:
                    flag_counts[flag] += 1

            if index % 250 == 0 or index == len(image_paths):
                print(f"Processed {index}/{len(image_paths)} images")

    print("\nImage quality assessment complete")
    print(f"Total images scanned: {len(image_paths)}")
    print(f"Unreadable images: {unreadable_count}")
    print(f"CSV report: {CSV_PATH}")

    print("\nFlag counts (one image may have multiple flags):")
    for flag, count in sorted(flag_counts.items()):
        print(f"{flag}: {count}")


if __name__ == "__main__":
    main()
