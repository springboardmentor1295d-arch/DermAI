
"""Improved MobileNetV3-Small training for DermAI."""

import csv
import json
import random
from pathlib import Path

import numpy as np
import torch
from torch.utils.data import DataLoader

from dermai.dataset import CLASS_NAMES, PADUFESDataset
from dermai.model import build_model, build_loss, calculate_class_weights


SEED = 42
BATCH_SIZE = 8
MAX_EPOCHS = 20
PATIENCE = 5
LEARNING_RATE = 0.0001
WEIGHT_DECAY = 0.01
TRAINABLE_BLOCKS = 4

PROJECT_ROOT = Path(__file__).resolve().parents[2]
IMAGE_ROOT = PROJECT_ROOT / "data" / "raw" / "images"
SPLIT_CSV = PROJECT_ROOT / "reports" / "patient_level_split.csv"
OUTPUT_DIR = PROJECT_ROOT / "reports" / "model"

# Separate files: preserve all previous experiments.
CHECKPOINT_PATH = OUTPUT_DIR / "mobilenetv3_small_tuned_best.pt"
HISTORY_PATH = OUTPUT_DIR / "mobilenetv3_small_tuned_history.csv"
CONFIG_PATH = OUTPUT_DIR / "mobilenetv3_small_tuned_config.json"


def set_seed(seed=SEED):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def calculate_metrics(targets, predictions, num_classes):
    correct = sum(t == p for t, p in zip(targets, predictions))
    accuracy = correct / max(len(targets), 1)

    f1_scores = []

    for class_index in range(num_classes):
        tp = sum(
            t == class_index and p == class_index
            for t, p in zip(targets, predictions)
        )
        fp = sum(
            t != class_index and p == class_index
            for t, p in zip(targets, predictions)
        )
        fn = sum(
            t == class_index and p != class_index
            for t, p in zip(targets, predictions)
        )

        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0

        f1 = (
            2 * precision * recall / (precision + recall)
            if precision + recall else 0.0
        )

        f1_scores.append(f1)

    return accuracy, sum(f1_scores) / num_classes


def run_epoch(model, loader, loss_fn, optimizer, device, training):
    model.train(training)

    total_loss = 0.0
    total_count = 0
    targets = []
    predictions = []

    context = torch.enable_grad() if training else torch.no_grad()

    with context:
        for images, labels in loader:
            images = images.to(device)
            labels = labels.to(device)

            if training:
                optimizer.zero_grad(set_to_none=True)

            logits = model(images)
            loss = loss_fn(logits, labels)

            if training:
                loss.backward()
                optimizer.step()

            batch_size = labels.size(0)

            total_loss += loss.item() * batch_size
            total_count += batch_size

            predictions.extend(logits.argmax(dim=1).cpu().tolist())
            targets.extend(labels.cpu().tolist())

    accuracy, macro_f1 = calculate_metrics(
        targets, predictions, len(CLASS_NAMES)
    )

    return {
        "loss": total_loss / max(total_count, 1),
        "accuracy": accuracy,
        "macro_f1": macro_f1,
    }


def main():
    set_seed()
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    device = torch.device("cpu")

    print("=" * 55)
    print("DermAI - Improved MobileNetV3-Small Training")
    print("=" * 55)
    print(f"Device: {device}")
    print(f"Classes: {CLASS_NAMES}")

    train_ds = PADUFESDataset(
        IMAGE_ROOT, SPLIT_CSV, "train"
    )

    val_ds = PADUFESDataset(
        IMAGE_ROOT, SPLIT_CSV, "validation"
    )

    train_loader = DataLoader(
        train_ds,
        batch_size=BATCH_SIZE,
        shuffle=True,
        num_workers=0,
    )

    val_loader = DataLoader(
        val_ds,
        batch_size=BATCH_SIZE,
        shuffle=False,
        num_workers=0,
    )

    train_labels = [
        record[1] for record in train_ds.records
    ]

    class_weights = calculate_class_weights(
        train_labels
    ).to(device)

    model = build_model(pretrained=True).to(device)

    # Freeze all feature extraction layers initially.
    for parameter in model.features.parameters():
        parameter.requires_grad = False

    # Unfreeze the last four feature blocks.
    feature_blocks = list(model.features.children())

    for block in feature_blocks[-TRAINABLE_BLOCKS:]:
        for parameter in block.parameters():
            parameter.requires_grad = True

    # Always train the classification head.
    for parameter in model.classifier.parameters():
        parameter.requires_grad = True

    trainable_parameters = [
        parameter
        for parameter in model.parameters()
        if parameter.requires_grad
    ]

    print(
        f"Trainable parameters: "
        f"{sum(p.numel() for p in trainable_parameters):,}"
    )

    optimizer = torch.optim.AdamW(
        trainable_parameters,
        lr=LEARNING_RATE,
        weight_decay=WEIGHT_DECAY,
    )

    scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(
        optimizer,
        mode="max",
        factor=0.5,
        patience=2,
    )

    loss_fn = build_loss(class_weights)

    config = {
        "architecture": "MobileNetV3-Small",
        "experiment": "Improved fine-tuning",
        "pretrained": "ImageNet",
        "dataset": "PAD-UFES-20",
        "class_names": CLASS_NAMES,
        "seed": SEED,
        "batch_size": BATCH_SIZE,
        "max_epochs": MAX_EPOCHS,
        "early_stopping_patience": PATIENCE,
        "learning_rate": LEARNING_RATE,
        "weight_decay": WEIGHT_DECAY,
        "trainable_feature_blocks": TRAINABLE_BLOCKS,
        "loss": "class-weighted cross entropy",
        "class_weights": {
            name: float(class_weights[i])
            for i, name in enumerate(CLASS_NAMES)
        },
        "device": str(device),
        "train_images": len(train_ds),
        "validation_images": len(val_ds),
    }

    CONFIG_PATH.write_text(
        json.dumps(config, indent=2),
        encoding="utf-8",
    )

    best_f1 = -1.0
    epochs_without_improvement = 0
    history = []

    for epoch in range(1, MAX_EPOCHS + 1):

        train_metrics = run_epoch(
            model,
            train_loader,
            loss_fn,
            optimizer,
            device,
            True,
        )

        val_metrics = run_epoch(
            model,
            val_loader,
            loss_fn,
            optimizer,
            device,
            False,
        )

        scheduler.step(val_metrics["macro_f1"])

        row = {
            "epoch": epoch,
            "train_loss": train_metrics["loss"],
            "train_accuracy": train_metrics["accuracy"],
            "train_macro_f1": train_metrics["macro_f1"],
            "val_loss": val_metrics["loss"],
            "val_accuracy": val_metrics["accuracy"],
            "val_macro_f1": val_metrics["macro_f1"],
            "learning_rate": optimizer.param_groups[0]["lr"],
        }

        history.append(row)

        print(
            f"\nEpoch {epoch:02d}/{MAX_EPOCHS}"
            f" | Train Loss: {row['train_loss']:.4f}"
            f" | Train Acc: {row['train_accuracy']:.4f}"
            f" | Val Loss: {row['val_loss']:.4f}"
            f" | Val Acc: {row['val_accuracy']:.4f}"
            f" | Val Macro-F1: {row['val_macro_f1']:.4f}"
        )

        if val_metrics["macro_f1"] > best_f1:

            best_f1 = val_metrics["macro_f1"]
            epochs_without_improvement = 0

            torch.save(
                {
                    "model_state_dict": model.state_dict(),
                    "class_names": CLASS_NAMES,
                    "best_epoch": epoch,
                    "best_val_macro_f1": best_f1,
                    "config": config,
                },
                CHECKPOINT_PATH,
            )

            print("  Best checkpoint saved.")

        else:
            epochs_without_improvement += 1

        with HISTORY_PATH.open(
            "w", newline="", encoding="utf-8"
        ) as file:
            writer = csv.DictWriter(
                file,
                fieldnames=history[0].keys(),
            )
            writer.writeheader()
            writer.writerows(history)

        if epochs_without_improvement >= PATIENCE:
            print("\nEarly stopping triggered.")
            break

    print("\n" + "=" * 55)
    print("TRAINING COMPLETED")
    print("=" * 55)
    print(f"Best validation macro-F1: {best_f1:.4f}")
    print(f"Checkpoint: {CHECKPOINT_PATH}")
    print(f"History: {HISTORY_PATH}")
    print(f"Config: {CONFIG_PATH}")

    print(
        "\nNote: Validation MEL support is very small. "
        "Interpret validation metrics cautiously."
    )


if __name__ == "__main__":
    main()
