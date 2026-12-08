"""Metrics, confusion matrices and run comparison. Only predict_loader needs PyTorch (imported lazily)."""
import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import (balanced_accuracy_score, classification_report, confusion_matrix, f1_score,
                             precision_score, recall_score)

from .preprocessing import CLASSES


def predict_loader(model, loader, device="cpu"):
    """Run the model over a DataLoader. Returns (true labels, predicted labels, class probabilities)."""
    import torch
    model.eval()
    labels_all, preds_all, probs_all = [], [], []
    with torch.no_grad():
        for images, labels in loader:
            probs = torch.softmax(model(images.to(device)), dim=1).cpu()
            probs_all.append(probs.numpy())
            preds_all.append(probs.argmax(dim=1).numpy())
            labels_all.append(labels.numpy())
    return np.concatenate(labels_all), np.concatenate(preds_all), np.concatenate(probs_all)


def summary_metrics(labels, preds, classes=CLASSES) -> dict:
    idx = list(range(len(classes)))
    return {
        "accuracy": float((np.asarray(labels) == np.asarray(preds)).mean()),
        "balanced_accuracy": float(balanced_accuracy_score(labels, preds)),
        "macro_precision": float(precision_score(labels, preds, labels=idx, average="macro", zero_division=0)),
        "macro_recall": float(recall_score(labels, preds, labels=idx, average="macro", zero_division=0)),
        "macro_f1": float(f1_score(labels, preds, labels=idx, average="macro", zero_division=0)),
        "weighted_f1": float(f1_score(labels, preds, labels=idx, average="weighted", zero_division=0)),
    }


def classification_table(labels, preds, classes=CLASSES) -> pd.DataFrame:
    """Per-class precision, recall (sensitivity), F1 and support, plus macro and weighted averages."""
    report = classification_report(labels, preds, labels=list(range(len(classes))), target_names=list(classes),
                                   output_dict=True, zero_division=0)
    table = pd.DataFrame(report).T.loc[list(classes) + ["macro avg", "weighted avg"],
                                       ["precision", "recall", "f1-score", "support"]]
    table["support"] = table["support"].astype(int)
    return table.round(3)


def plot_confusion_matrices(labels, preds, classes=CLASSES, title=""):
    """Left: counts. Right: each row divided by its total, so the diagonal is the recall of that class."""
    idx = list(range(len(classes)))
    cm = confusion_matrix(labels, preds, labels=idx)
    row_sums = cm.sum(axis=1, keepdims=True)
    cm_norm = np.divide(cm, row_sums, out=np.zeros_like(cm, dtype=float), where=row_sums > 0)
    fig, axes = plt.subplots(1, 2, figsize=(13, 5))
    for ax, matrix, fmt, sub in ((axes[0], cm, "d", "counts"), (axes[1], cm_norm, ".2f", "share of the true class")):
        ax.imshow(matrix, cmap="Blues")
        ax.set_xticks(idx); ax.set_xticklabels(classes); ax.set_yticks(idx); ax.set_yticklabels(classes)
        ax.set_xlabel("predicted"); ax.set_ylabel("true"); ax.set_title(f"{title} ({sub})")
        for i in idx:
            for j in idx:
                ax.text(j, i, format(matrix[i, j], fmt), ha="center", va="center",
                        color="white" if matrix[i, j] > matrix.max() / 2 else "black")
    fig.tight_layout()
    return fig


def most_confused_pairs(labels, preds, classes=CLASSES, top: int = 5) -> pd.DataFrame:
    cm = confusion_matrix(labels, preds, labels=list(range(len(classes))))
    rows = [{"true": classes[i], "predicted_as": classes[j], "count": int(cm[i, j])}
            for i in range(len(classes)) for j in range(len(classes)) if i != j and cm[i, j] > 0]
    return pd.DataFrame(rows).sort_values("count", ascending=False).head(top).reset_index(drop=True) \
        if rows else pd.DataFrame(columns=["true", "predicted_as", "count"])


def bootstrap_macro_f1_ci(labels, preds, n_boot: int = 1000, seed: int = 42, classes=CLASSES):
    """95% bootstrap interval for macro-F1. It resamples IMAGES, ignoring that images of one patient are
    related, so the real uncertainty is larger than this interval suggests."""
    labels, preds = np.asarray(labels), np.asarray(preds)
    rng = np.random.default_rng(seed)
    idx = list(range(len(classes)))
    scores = []
    for _ in range(n_boot):
        pick = rng.integers(0, len(labels), len(labels))
        scores.append(f1_score(labels[pick], preds[pick], labels=idx, average="macro", zero_division=0))
    low, high = np.percentile(scores, [2.5, 97.5])
    return float(low), float(high)


def compare_runs(run_dirs) -> pd.DataFrame:
    """One row per training run, read from the summary.json and config.json files the runs saved."""
    rows = []
    for d in run_dirs:
        d = Path(d)
        summary = json.loads((d / "summary.json").read_text(encoding="utf-8"))
        config = json.loads((d / "config.json").read_text(encoding="utf-8"))
        best = summary["best_metrics"]
        rows.append({
            "run": config["run_name"], "model": config["model_name"], "class_weights": config["use_class_weights"],
            "lr": config["lr"], "batch": config["batch_size"], "seed": config["seed"],
            "fine_tune_blocks": config["fine_tune_blocks"],
            "best_epoch": summary["best_epoch"], "epochs_run": summary["epochs_run"],
            "stopped_by": " / ".join(f"{k}: {v}" for k, v in summary["stop_reasons"].items()),
            "val_loss": round(best["loss"], 4), "val_macro_f1": round(best["macro_f1"], 4),
            "val_balanced_acc": round(best["balanced_acc"], 4), "val_acc": round(best["acc"], 4),
            "minutes": round(summary["total_seconds"] / 60, 1), "sec_per_epoch": round(summary["seconds_per_epoch"], 1),
            "trainable_params": summary["params_trainable_stage1"],
        })
    return pd.DataFrame(rows)
