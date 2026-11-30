
"""Unified held-out test evaluation for DermAI models."""

import csv
import json
from pathlib import Path

import torch
from torch.utils.data import DataLoader

from dermai.dataset import CLASS_NAMES, PADUFESDataset
from dermai.model import build_model


PROJECT_ROOT = Path(__file__).resolve().parents[2]
IMAGE_ROOT = PROJECT_ROOT / "data" / "raw" / "images"
SPLIT_CSV = PROJECT_ROOT / "reports" / "patient_level_split.csv"
MODEL_DIR = PROJECT_ROOT / "reports" / "model"
EVALUATION_DIR = MODEL_DIR / "selected_evaluation"

BATCH_SIZE = 8
DEVICE = torch.device("cpu")

MODELS = [
    {
        "name": "mobilenetv3_large",
        "architecture": "mobilenet_v3_large",
        "checkpoint": MODEL_DIR / "mobilenetv3_large_best.pt",
    },
    {
        "name": "efficientnet_b0",
        "architecture": "efficientnet_b0",
        "checkpoint": MODEL_DIR / "efficientnet_b0_best.pt",
    },
]


def calculate_auc(targets, probabilities, class_index):
    """Calculate one-vs-rest ROC-AUC using the rank method."""

    binary_targets = [
        1 if target == class_index else 0
        for target in targets
    ]

    positives = sum(binary_targets)
    negatives = len(binary_targets) - positives

    if positives == 0 or negatives == 0:
        return None

    # Average ranks are assigned to tied probability values.
    sorted_indices = sorted(
        range(len(probabilities)),
        key=lambda i: probabilities[i][class_index]
    )

    ranks = [0.0] * len(probabilities)
    position = 0

    while position < len(sorted_indices):
        end = position + 1
        score = probabilities[sorted_indices[position]][class_index]

        while (
            end < len(sorted_indices)
            and probabilities[sorted_indices[end]][class_index] == score
        ):
            end += 1

        average_rank = ((position + 1) + end) / 2

        for j in range(position, end):
            ranks[sorted_indices[j]] = average_rank

        position = end

    positive_rank_sum = sum(
        ranks[i]
        for i, label in enumerate(binary_targets)
        if label == 1
    )

    auc = (
        positive_rank_sum - positives * (positives + 1) / 2
    ) / (positives * negatives)

    return auc


def evaluate_model(model_config, test_loader, test_ds, output_dir=None):
    model_name = model_config["name"]
    architecture = model_config["architecture"]
    checkpoint_path = model_config["checkpoint"]
    output_dir = Path(output_dir) if output_dir else MODEL_DIR

    if not checkpoint_path.exists():
        raise FileNotFoundError(
            f"Checkpoint not found: {checkpoint_path}"
        )

    print(f"\nEvaluating {model_name}...")

    checkpoint = torch.load(
        checkpoint_path,
        map_location=DEVICE,
        weights_only=False
    )

    if checkpoint["class_names"] != CLASS_NAMES:
        raise ValueError(
            f"Class order mismatch in {model_name} checkpoint."
        )

    model = build_model(
        architecture=architecture,
        pretrained=False
    )

    model.load_state_dict(checkpoint["model_state_dict"])
    model.to(DEVICE)
    model.eval()

    targets = []
    predictions = []
    all_probabilities = []

    with torch.no_grad():
        for images, labels in test_loader:
            logits = model(images.to(DEVICE))
            probabilities = torch.softmax(logits, dim=1)

            predicted_labels = logits.argmax(dim=1).cpu().tolist()

            targets.extend(labels.tolist())
            predictions.extend(predicted_labels)
            all_probabilities.extend(
                probabilities.cpu().tolist()
            )

    n_classes = len(CLASS_NAMES)

    confusion = [
        [0 for _ in range(n_classes)]
        for _ in range(n_classes)
    ]

    for actual, predicted in zip(targets, predictions):
        confusion[actual][predicted] += 1

    report_rows = []

    for i, class_name in enumerate(CLASS_NAMES):
        tp = confusion[i][i]
        support = sum(confusion[i])
        predicted_count = sum(row[i] for row in confusion)

        fp = predicted_count - tp
        fn = support - tp
        tn = len(targets) - tp - fp - fn

        precision = tp / (tp + fp) if tp + fp else 0.0
        sensitivity = tp / (tp + fn) if tp + fn else 0.0
        specificity = tn / (tn + fp) if tn + fp else 0.0

        f1 = (
            2 * precision * sensitivity / (precision + sensitivity)
            if precision + sensitivity else 0.0
        )

        auc = calculate_auc(
            targets,
            all_probabilities,
            i
        )

        report_rows.append({
            "class": class_name,
            "precision": precision,
            "recall": sensitivity,
            "sensitivity": sensitivity,
            "specificity": specificity,
            "f1_score": f1,
            "auc_roc": auc,
            "support": support,
            "predicted_count": predicted_count,
        })

    accuracy = sum(
        actual == predicted
        for actual, predicted in zip(targets, predictions)
    ) / len(targets)

    macro_precision = sum(
        row["precision"] for row in report_rows
    ) / n_classes

    macro_recall = sum(
        row["recall"] for row in report_rows
    ) / n_classes

    macro_sensitivity = sum(
        row["sensitivity"] for row in report_rows
    ) / n_classes

    macro_specificity = sum(
        row["specificity"] for row in report_rows
    ) / n_classes

    macro_f1 = sum(
        row["f1_score"] for row in report_rows
    ) / n_classes

    valid_auc_values = [
        row["auc_roc"]
        for row in report_rows
        if row["auc_roc"] is not None
    ]

    macro_auc = (
        sum(valid_auc_values) / len(valid_auc_values)
        if valid_auc_values else None
    )

    balanced_accuracy = macro_recall

    mel_row = next(
        row for row in report_rows
        if row["class"] == "MEL"
    )

    output_dir.mkdir(parents=True, exist_ok=True)

    # Save per-class classification report.
    report_path = (
        output_dir / f"{model_name}_test_classification_report.csv"
    )

    with report_path.open(
        "w", newline="", encoding="utf-8"
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=report_rows[0].keys()
        )
        writer.writeheader()
        writer.writerows(report_rows)

    # Save confusion matrix.
    confusion_path = (
        output_dir / f"{model_name}_test_confusion_matrix.csv"
    )

    with confusion_path.open(
        "w", newline="", encoding="utf-8"
    ) as file:
        writer = csv.writer(file)
        writer.writerow(["true/predicted"] + CLASS_NAMES)

        for class_name, row in zip(CLASS_NAMES, confusion):
            writer.writerow([class_name] + row)

    # Save predictions and probabilities.
    prediction_path = (
        output_dir / f"{model_name}_test_predictions.csv"
    )

    prediction_rows = []

    for index, (actual, predicted, probs) in enumerate(
        zip(targets, predictions, all_probabilities)
    ):
        record = test_ds.records[index]

        row = {
            "img_id": record[2],
            "true_label": CLASS_NAMES[actual],
            "predicted_label": CLASS_NAMES[predicted],
            "correct": actual == predicted,
        }

        for class_index, class_name in enumerate(CLASS_NAMES):
            row[f"prob_{class_name}"] = probs[class_index]

        prediction_rows.append(row)

    with prediction_path.open(
        "w", newline="", encoding="utf-8"
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=prediction_rows[0].keys()
        )
        writer.writeheader()
        writer.writerows(prediction_rows)

    results = {
        "model": model_name,
        "architecture": architecture,
        "dataset": "PAD-UFES-20",
        "checkpoint_epoch": checkpoint["best_epoch"],
        "test_images": len(test_ds),
        "accuracy": accuracy,
        "macro_precision": macro_precision,
        "macro_recall": macro_recall,
        "macro_sensitivity": macro_sensitivity,
        "macro_specificity": macro_specificity,
        "macro_f1": macro_f1,
        "macro_auc_roc_ovr": macro_auc,
        "balanced_accuracy": balanced_accuracy,
        "melanoma_test_support": mel_row["support"],
        "melanoma_precision": mel_row["precision"],
        "melanoma_recall": mel_row["recall"],
        "melanoma_f1": mel_row["f1_score"],
        "warning": (
            "Only 5 MEL images are in the held-out test split. "
            "MEL metrics and the overall multiclass estimates "
            "are preliminary and are not evidence of clinical "
            "diagnostic performance."
        ),
    }

    metrics_path = output_dir / f"{model_name}_test_metrics.json"

    metrics_path.write_text(
        json.dumps(results, indent=2),
        encoding="utf-8"
    )

    from sklearn.metrics import roc_curve

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    roc_path = output_dir / f"{model_name}_test_roc_curves.png"
    figure, axis = plt.subplots(figsize=(8, 6))
    for class_index, class_name in enumerate(CLASS_NAMES):
        binary_targets = [
            int(target == class_index) for target in targets
        ]
        if not any(binary_targets) or all(binary_targets):
            continue
        false_positive_rate, true_positive_rate, _ = roc_curve(
            binary_targets,
            [row[class_index] for row in all_probabilities],
        )
        axis.plot(
            false_positive_rate,
            true_positive_rate,
            label=f"{class_name} (AUC {report_rows[class_index]['auc_roc']:.3f})",
        )
    axis.plot([0, 1], [0, 1], linestyle="--", color="grey")
    axis.set(
        xlabel="False positive rate",
        ylabel="True positive rate",
        title=f"{model_name} one-vs-rest ROC curves",
    )
    axis.legend(loc="lower right")
    figure.tight_layout()
    figure.savefig(roc_path, dpi=160)
    plt.close(figure)

    print(f"Checkpoint epoch: {checkpoint['best_epoch']}")
    print(f"Test images: {len(test_ds)}")
    print(f"Accuracy: {accuracy:.4f}")
    print(f"Macro Precision: {macro_precision:.4f}")
    print(f"Macro Recall: {macro_recall:.4f}")
    print(f"Macro Sensitivity: {macro_sensitivity:.4f}")
    print(f"Macro Specificity: {macro_specificity:.4f}")
    print(f"Macro F1: {macro_f1:.4f}")
    print(
        f"Macro AUC-ROC (OVR): "
        f"{macro_auc:.4f}" if macro_auc is not None
        else "Macro AUC-ROC (OVR): unavailable"
    )
    print(f"Balanced Accuracy: {balanced_accuracy:.4f}")

    print(f"Saved results for {model_name}.")

    return results


def main():
    print("DermAI: Unified Two-Model Test Evaluation")
    print("==========================================")

    test_ds = PADUFESDataset(
        IMAGE_ROOT,
        SPLIT_CSV,
        "test"
    )

    test_loader = DataLoader(
        test_ds,
        batch_size=BATCH_SIZE,
        shuffle=False,
        num_workers=0
    )

    print(f"Test dataset size: {len(test_ds)}")
    print(f"Class order: {CLASS_NAMES}")

    comparison_results = []

    for model_config in MODELS:
        results = evaluate_model(
            model_config,
            test_loader,
            test_ds,
            EVALUATION_DIR / model_config["name"],
        )
        comparison_results.append(results)

    # Save consolidated comparison.
    comparison_fields = [
        "model",
        "architecture",
        "checkpoint_epoch",
        "test_images",
        "accuracy",
        "macro_precision",
        "macro_recall",
        "macro_sensitivity",
        "macro_specificity",
        "macro_f1",
        "macro_auc_roc_ovr",
        "balanced_accuracy",
    ]

    comparison_path = EVALUATION_DIR / "two_model_comparison.csv"

    with comparison_path.open(
        "w", newline="", encoding="utf-8"
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=comparison_fields
        )
        writer.writeheader()

        for result in comparison_results:
            writer.writerow({
                field: result.get(field)
                for field in comparison_fields
            })

    json_path = EVALUATION_DIR / "two_model_comparison.json"

    json_path.write_text(
        json.dumps(comparison_results, indent=2),
        encoding="utf-8"
    )

    print("\nFINAL TWO-MODEL COMPARISON")
    print("==========================")

    for result in comparison_results:
        print(f"\n{result['model']}")
        print(f"Accuracy: {result['accuracy']:.4f}")
        print(f"Macro Precision: {result['macro_precision']:.4f}")
        print(f"Macro Recall: {result['macro_recall']:.4f}")
        print(f"Macro Specificity: {result['macro_specificity']:.4f}")
        print(f"Macro F1: {result['macro_f1']:.4f}")
        print(f"Macro AUC-ROC: {result['macro_auc_roc_ovr']:.4f}")
        print(f"Balanced Accuracy: {result['balanced_accuracy']:.4f}")

    print("\nBoth selected models evaluated successfully.")
    print(f"Comparison CSV: {comparison_path}")
    print(f"Comparison JSON: {json_path}")


if __name__ == "__main__":
    main()
