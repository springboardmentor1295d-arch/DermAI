"""Create the table/chart comparing the requested model evaluation reports."""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
ARCHITECTURES = ("efficientnetb0", "mobilenetv3large")
METRICS = (
    ("test_accuracy", "Accuracy"),
    ("test_balanced_accuracy", "Balanced accuracy"),
    ("test_macro_f1", "Macro F1"),
    ("test_weighted_f1", "Weighted F1"),
)


def main() -> None:
    rows: list[dict[str, object]] = []
    for architecture in ARCHITECTURES:
        path = ROOT / "reports" / "model_comparison" / architecture / "metrics.json"
        if not path.is_file():
            raise FileNotFoundError(f"Run training first; model report is missing: {path}")
        report = json.loads(path.read_text(encoding="utf-8"))
        history_path = path.parent / "training_history.csv"
        history = pd.read_csv(history_path)
        import matplotlib.pyplot as plt

        figure, axes = plt.subplots(2, 2, figsize=(11, 8), sharex=True)
        panels = (("loss", "Training loss", axes[0, 0]),
                  ("val_loss", "Validation loss", axes[0, 1]),
                  ("accuracy", "Training accuracy", axes[1, 0]),
                  ("val_accuracy", "Validation accuracy", axes[1, 1]))
        for key, title, axis in panels:
            if key in history:
                axis.plot(history["epoch"], history[key], marker="o", label=title.lower())
                axis.legend()
            axis.set_title(title)
            axis.set_xlabel("Epoch")
            axis.set_ylabel("Value")
            axis.grid(alpha=0.25)
        figure.suptitle(str(report["display_name"]))
        figure.tight_layout()
        figure.savefig(path.parent / "training_curves.png", dpi=160)
        plt.close(figure)
        row: dict[str, object] = {
            "architecture": architecture,
            "display_name": report["display_name"],
            "weights_initialization": report["weights_initialization"],
            "test_records": report["records"]["test"],
            "test_melanoma_support": report["test_melanoma_support"],
        }
        row.update({key: report[key] for key, _ in METRICS})
        rows.append(row)

    output = ROOT / "reports" / "model_comparison"
    output.mkdir(parents=True, exist_ok=True)
    frame = pd.DataFrame(rows)
    frame.to_csv(output / "requested_architectures.csv", index=False)
    (output / "requested_architectures.json").write_text(
        json.dumps({"dataset": "PAD-UFES-20", "patient_disjoint": True, "results": rows}, indent=2),
        encoding="utf-8",
    )

    import matplotlib.pyplot as plt

    figure, axis = plt.subplots(figsize=(9, 5))
    x = range(len(rows))
    width = 0.18
    for index, (metric, label) in enumerate(METRICS):
        values = [float(row[metric]) for row in rows]
        positions = [value + (index - (len(METRICS) - 1) / 2) * width for value in x]
        axis.bar(positions, values, width=width, label=label)
    axis.set_xticks(list(x), [str(row["display_name"]) for row in rows])
    axis.set_ylim(0, 1)
    axis.set_ylabel("Score")
    axis.set_title("PAD-UFES-20 patient-disjoint test split")
    axis.grid(axis="y", alpha=0.25)
    axis.legend(ncols=2)
    figure.tight_layout()
    figure.savefig(output / "requested_architectures.png", dpi=180)
    plt.close(figure)

    lines = [
        "# EfficientNet-B0 and MobileNetV3-Large comparison",
        "",
        "Both models use the same patient-disjoint PAD-UFES-20 split. The held-out test split is evaluated after model selection and validation-only temperature fitting.",
        "",
        "| Model | Accuracy | Balanced accuracy | Macro F1 | Weighted F1 | Test records | MEL support |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for row in rows:
        lines.append(
            f"| {row['display_name']} | {float(row['test_accuracy']):.3f} | "
            f"{float(row['test_balanced_accuracy']):.3f} | {float(row['test_macro_f1']):.3f} | "
            f"{float(row['test_weighted_f1']):.3f} | {row['test_records']} | {row['test_melanoma_support']} |"
        )
    lines.extend([
        "",
        "![Requested architecture comparison](../../reports/model_comparison/requested_architectures.png)",
        "",
        "The test split contains only five MEL images. These scores are specific to this split and short training configuration; they do not establish clinical accuracy or generalization.",
        "",
        "Per-model JSON metrics, class-wise reports, test predictions, confusion matrices, and training curves are in `../../reports/model_comparison/efficientnetb0/` and `../../reports/model_comparison/mobilenetv3large/`.",
    ])
    (ROOT / "docs" / "reports" / "cnn-architecture-comparison.md").write_text(
        "\n".join(lines) + "\n", encoding="utf-8"
    )
    print(frame[["display_name", "test_accuracy", "test_balanced_accuracy", "test_macro_f1", "test_weighted_f1"]].to_string(index=False))


if __name__ == "__main__":
    main()
