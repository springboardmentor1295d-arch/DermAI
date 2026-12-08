
from pathlib import Path
import csv
from collections import Counter, defaultdict

PROJECT_ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = PROJECT_ROOT / "Dataset1" / "preprocessed_224"

SPLITS = {
    "train": DATA_DIR / "train_labeled.csv",
    "validation": DATA_DIR / "validation_labeled.csv",
    "test": DATA_DIR / "test_labeled.csv",
}

patient_sets = {}
label_mapping = defaultdict(set)

for split_name, csv_path in SPLITS.items():
    print(f"\n{'=' * 50}")
    print(f"SPLIT: {split_name}")

    if not csv_path.exists():
        print("ERROR: CSV file not found:", csv_path)
        continue

    with csv_path.open(
        "r", encoding="utf-8-sig", newline=""
    ) as file:
        rows = list(csv.DictReader(file))

    print("Rows:", len(rows))

    required = {"patient_id", "diagnostic", "label_id",
                "preprocessed_path"}
    if rows and not required.issubset(rows[0].keys()):
        print("ERROR: Missing columns:", required - rows[0].keys())
        continue

    diagnoses = Counter()
    missing_images = []
    patients = set()

    for row in rows:
        diagnosis = row["diagnostic"].strip()
        label_id = row["label_id"].strip()
        diagnoses[diagnosis] += 1

        label_mapping[diagnosis].add(label_id)

        patient = row["patient_id"].strip()
        if patient:
            patients.add(patient)

        image_path = Path(row["preprocessed_path"])
        if not image_path.is_file():
            if len(missing_images) < 10:
                missing_images.append(str(image_path))

    patient_sets[split_name] = patients

    print("Diagnosis counts:", dict(sorted(diagnoses.items())))
    print("Unique patients:", len(patients))
    print("Missing preprocessed images:", len(missing_images))

    for path in missing_images:
        print(" MISSING:", path)

print(f"\n{'=' * 50}")
print("LABEL MAPPING CHECK")

for diagnosis, ids in sorted(label_mapping.items()):
    print(f"{diagnosis}: label IDs = {sorted(ids)}")
    if len(ids) > 1:
        print("WARNING: This diagnosis has multiple label IDs!")

print("\nPATIENT OVERLAP CHECK")
split_names = list(patient_sets)

for i, first in enumerate(split_names):
    for second in split_names[i + 1:]:
        overlap = patient_sets[first] & patient_sets[second]
        print(f"{first} vs {second}: {len(overlap)} shared patients")

print("\nVerification finished. No files were modified.")
