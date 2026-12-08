
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATASET1_DIR = PROJECT_ROOT / "Dataset1"
DATASET2_DIR = PROJECT_ROOT / "Dataset2"

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

for name, folder in [
    ("PAD-UFES-20", DATASET1_DIR),
    ("Fitzpatrick17k", DATASET2_DIR),
]:
    print(f"\n--- {name} ---")
    print("Folder:", folder)
    print("Exists:", folder.exists())

    if not folder.exists():
        continue

    csv_files = list(folder.rglob("*.csv"))
    print("\nCSV files:")
    for csv_file in csv_files:
        print(" ", csv_file.relative_to(folder))

    image_count = sum(
        1 for file in folder.rglob("*")
        if file.is_file()
        and file.suffix.lower() in IMAGE_EXTENSIONS
    )
    print("\nTotal image files found:", image_count)

print("\nDataset check completed.")
