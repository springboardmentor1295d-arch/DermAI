"""Summarize metadata missingness and Fitzpatrick-field coverage.

Run from the project root:
  python backend/scripts/audit_metadata_coverage.py
"""
from __future__ import annotations

import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--metadata", type=Path, default=PROJECT_ROOT / "data/PAD-UFES-20/metadata.csv")
    parser.add_argument("--output", type=Path, default=PROJECT_ROOT / "reports/dataset/pad_ufes20")
    parser.add_argument("--label-column", default="diagnostic")
    parser.add_argument("--skin-tone-column", default="fitspatrick")
    args = parser.parse_args()

    with args.metadata.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        rows = list(reader)
        columns = reader.fieldnames or []
    if not rows:
        parser.error(f"metadata file is empty: {args.metadata}")
    for column in (args.label_column, args.skin_tone_column):
        if column not in columns:
            parser.error(f"required column {column!r} not found; available columns: {columns}")

    missingness = {}
    for column in columns:
        missing_count = sum(not (row.get(column) or "").strip() for row in rows)
        missingness[column] = {
            "missing_count": missing_count,
            "missing_percent": round(100 * missing_count / len(rows), 2),
        }

    tone_counts: Counter[str] = Counter()
    grouped: dict[str, Counter[str]] = defaultdict(Counter)
    class_counts: Counter[str] = Counter()
    for row in rows:
        label = (row.get(args.label_column) or "").strip() or "<missing>"
        tone = (row.get(args.skin_tone_column) or "").strip() or "<missing>"
        tone_counts[tone] += 1
        grouped[label][tone] += 1
        class_counts[label] += 1

    args.output.mkdir(parents=True, exist_ok=True)
    with (args.output / "fitspatrick_by_diagnostic.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["diagnostic", args.skin_tone_column, "count", "diagnostic_count", "percent_of_diagnostic"])
        for label in sorted(grouped):
            for tone, count in sorted(grouped[label].items()):
                writer.writerow([label, tone, count, class_counts[label], round(100 * count / class_counts[label], 2)])

    report = {
        "metadata_file": str(args.metadata.resolve()),
        "record_count": len(rows),
        "columns": columns,
        "missingness_by_column": missingness,
        "skin_tone_column": args.skin_tone_column,
        "skin_tone_value_counts": dict(sorted(tone_counts.items())),
        "skin_tone_distribution_by_diagnostic_csv": "fitspatrick_by_diagnostic.csv",
        "interpretation": (
            "The source column is named 'fitspatrick'. Values are reported as supplied and are not independently "
            "validated skin-tone measurements. Missingness and group counts describe this dataset only; they do not "
            "establish representative coverage, fairness, or model performance across skin tones."
        ),
    }
    (args.output / "metadata_coverage.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({
        "record_count": len(rows),
        "fitspatrick_counts": report["skin_tone_value_counts"],
        "fitspatrick_missing_percent": missingness[args.skin_tone_column]["missing_percent"],
        "outputs": ["metadata_coverage.json", "fitspatrick_by_diagnostic.csv"],
    }, indent=2))


if __name__ == "__main__":
    main()
