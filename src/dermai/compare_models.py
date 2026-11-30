"""Build a comparison report from the retained model evaluation artifacts."""

import csv
import json
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]
REPORTS_DIR = PROJECT_ROOT / "reports"
MODEL_DIR = REPORTS_DIR / "model"
MODEL_REPORTS = [
    ("MobileNetV3-Large", "MobileNetV3", "mobilenetv3_large_test_metrics.json"),
    ("EfficientNet-B0", "EfficientNet-B0", "efficientnet_b0_test_metrics.json"),
]
METRIC_FIELDS = [
    "accuracy",
    "macro_precision",
    "macro_recall",
    "macro_sensitivity",
    "macro_specificity",
    "macro_f1",
    "macro_auc_roc_ovr",
    "balanced_accuracy",
]


def load_json(path):
    if not path.is_file():
        raise FileNotFoundError(f"Required report not found: {path}")
    with path.open(encoding="utf-8") as file:
        return json.load(file)


def load_model_rows():
    rows = []
    for model_name, architecture, report_name in MODEL_REPORTS:
        metrics = load_json(MODEL_DIR / report_name)
        row = {
            "model": model_name,
            "architecture": architecture,
            "checkpoint_epoch": metrics["checkpoint_epoch"],
            "test_images": metrics["test_images"],
        }
        row.update({field: metrics[field] for field in METRIC_FIELDS})
        rows.append(row)
    return rows


def main():
    models = load_model_rows()
    csv_path = REPORTS_DIR / "model_comparison.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=models[0].keys())
        writer.writeheader()
        writer.writerows(models)

    markdown_path = REPORTS_DIR / "model_comparison.md"
    metric_labels = [
        ("Accuracy", "accuracy"),
        ("Precision", "macro_precision"),
        ("Recall / Sensitivity", "macro_recall"),
        ("Macro F1-score", "macro_f1"),
        ("AUC-ROC", "macro_auc_roc_ovr"),
    ]
    headers = " | ".join(["Metric"] + [row["model"] for row in models])
    separator = " | ".join(["---"] * (len(models) + 1))
    metric_rows = "\n".join(
        "| "
        + " | ".join(
            [label]
            + [f"{row[field] * 100:.2f}%" for row in models]
        )
        + " |"
        for label, field in metric_labels
    )
    warning = next(
        (row["warning"] for row in (
            load_json(MODEL_DIR / report_name)
            for _, _, report_name in MODEL_REPORTS
        ) if row.get("warning")),
        "Metrics are experimental and do not establish clinical diagnostic performance.",
    )
    markdown = f"""# DermAI Model Comparison

## Evaluation source

This report summarizes the existing held-out PAD-UFES-20 test evaluation artifacts. No model was retrained or selected during report generation.

## Overall results

| {headers} |
| {separator} |
{metric_rows}

EfficientNet-B0 is the model currently configured for live inference. MobileNetV3-Large is retained as the MobileNetV3 comparison model. Per-class metrics and confusion matrices remain available in `reports/model/`.

## Limitation

{warning}
"""
    markdown_path.write_text(markdown, encoding="utf-8")

    print("Two-model comparison completed.")
    for row in models:
        print(
            f"{row['model']}: accuracy={row['accuracy']:.2%}, "
            f"macro-F1={row['macro_f1']:.4f}, "
            f"AUC-ROC={row['macro_auc_roc_ovr']:.4f}"
        )
    print(f"CSV report: {csv_path}")
    print(f"Markdown report: {markdown_path}")


if __name__ == "__main__":
    main()
