
from pathlib import Path
import csv

PROJECT_ROOT = Path(__file__).resolve().parents[3]
DATASET_DIR = PROJECT_ROOT / "Dataset1"

FILES_TO_INSPECT = [
    DATASET_DIR / "metadata.csv",
    DATASET_DIR / "splits" / "train.csv",
    DATASET_DIR / "splits" / "validation.csv",
    DATASET_DIR / "splits" / "test.csv",
    DATASET_DIR / "preprocessed_224" / "train_labeled.csv",
]

for file_path in FILES_TO_INSPECT:
    print("\n" + "=" * 60)
    print("FILE:", file_path.relative_to(DATASET_DIR))

    if not file_path.exists():
        print("File not found.")
        continue

    try:
        with file_path.open(
            "r", encoding="utf-8-sig", newline=""
        ) as file:
            reader = csv.DictReader(file)
            print("COLUMNS:", reader.fieldnames)

            for index, row in enumerate(reader):
                if index >= 3:
                    break
                print("SAMPLE:", row)

    except Exception as error:
        print("Could not read file:", error)

print("\nInspection completed.")
