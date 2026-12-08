"""Train/evaluate a compact U-Net on the downloaded ISIC 2016 sample."""

from __future__ import annotations

import argparse
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import random

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image
import tensorflow as tf

from app.ml.lesion_localization import (
    INPUT_SIZE,
    binary_crossentropy_plus_dice,
    build_unet,
    dice_score,
    iou_score,
    load_image_and_mask,
    load_model,
)


ROOT = Path(__file__).resolve().parents[2]


def read_manifest(data_dir: Path):
    rows = []
    with (data_dir / "manifest.csv").open("r", encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            row["image_file"] = data_dir / row["image_path"]
            row["mask_file"] = data_dir / row["mask_path"]
            if not row["image_file"].is_file() or not row["mask_file"].is_file():
                raise FileNotFoundError(f"Missing image/mask pair for {row['image_id']}")
            rows.append(row)
    if not rows:
        raise ValueError(f"No samples found in {data_dir / 'manifest.csv'}")
    return rows


def prepare_split(rows):
    images, masks = [], []
    for row in rows:
        image, mask = load_image_and_mask(row["image_file"], row["mask_file"])
        images.append(image)
        masks.append(mask)
    return np.stack(images), np.stack(masks)


def make_dataset(images, masks, batch_size: int, training: bool, seed: int):
    dataset = tf.data.Dataset.from_tensor_slices((images, masks))
    if training:
        dataset = dataset.shuffle(len(images), seed=seed, reshuffle_each_iteration=True)

        def augment(image, mask):
            image = tf.image.random_flip_left_right(image, seed=seed)
            mask = tf.image.random_flip_left_right(mask, seed=seed)
            image = tf.image.random_flip_up_down(image, seed=seed + 1)
            mask = tf.image.random_flip_up_down(mask, seed=seed + 1)
            rotation = tf.random.stateless_uniform([], seed=[seed, seed + 2], minval=0, maxval=4, dtype=tf.int32)
            image = tf.image.rot90(image, rotation)
            mask = tf.image.rot90(mask, rotation)
            return image, mask

        dataset = dataset.map(augment, num_parallel_calls=1)
    return dataset.batch(batch_size).prefetch(1)


def score_arrays(truth, probabilities):
    predicted = probabilities >= 0.5
    target = truth >= 0.5
    per_image = []
    for image_id, y_true, y_pred in zip(range(len(target)), target, predicted):
        intersection = int(np.logical_and(y_true, y_pred).sum())
        union = int(np.logical_or(y_true, y_pred).sum())
        target_count = int(y_true.sum())
        predicted_count = int(y_pred.sum())
        dice = (2 * intersection / (target_count + predicted_count)) if target_count + predicted_count else 1.0
        iou = (intersection / union) if union else 1.0
        per_image.append({"sample_index": image_id, "dice": dice, "iou": iou})
    return per_image


def overlay(image: np.ndarray, mask: np.ndarray, color: tuple[int, int, int]):
    output = image.copy()
    selected = mask.astype(bool)
    tint = np.asarray(color, dtype=np.float32)
    output[selected] = (0.48 * output[selected] + 0.52 * tint).clip(0, 255).astype(np.uint8)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data/localization/isic2016_tiny")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "reports/localization/isic2016_tiny")
    parser.add_argument("--model-path", type=Path, default=ROOT / "backend/models/localization/isic2016_tiny_unet.keras")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()

    random.seed(args.seed)
    np.random.seed(args.seed)
    tf.keras.utils.set_random_seed(args.seed)
    try:
        tf.config.threading.set_intra_op_parallelism_threads(2)
        tf.config.threading.set_inter_op_parallelism_threads(2)
    except RuntimeError:
        pass

    rows = read_manifest(args.data_dir)
    splits = {name: [row for row in rows if row["split"] == name] for name in ("train", "validation", "test")}
    if any(not split for split in splits.values()):
        raise ValueError("Manifest must contain non-empty train, validation, and test splits.")

    arrays = {name: prepare_split(split) for name, split in splits.items()}
    datasets = {
        name: make_dataset(*arrays[name], args.batch_size, name == "train", args.seed)
        for name in arrays
    }

    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.model_path.parent.mkdir(parents=True, exist_ok=True)
    config = {
        "experiment": "small ISIC 2016 lesion segmentation U-Net",
        "seed": args.seed,
        "split_counts": {name: len(value) for name, value in splits.items()},
        "input_size": list(INPUT_SIZE),
        "input_channels": "RGB",
        "image_interpolation": "bilinear",
        "mask_interpolation": "nearest",
        "input_normalization": "RGB uint8 / 255 to float32 [0,1]",
        "mask_encoding": "grayscale PNG threshold >=128 to binary [0,1]",
        "loss": "binary_crossentropy + soft Dice loss",
        "optimizer": "Adam",
        "learning_rate": 0.001,
        "batch_size": args.batch_size,
        "maximum_epochs": args.epochs,
        "checkpoint_criterion": "maximum validation thresholded Dice at 0.5",
        "early_stopping": "validation Dice patience 4, restore best weights",
        "augmentation": "training-only horizontal/vertical flips and 90-degree rotations",
        "device": [device.name for device in tf.config.list_physical_devices()],
    }
    (args.output_dir / "training_config.json").write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")

    model = build_unet((*INPUT_SIZE, 3))
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
        loss=binary_crossentropy_plus_dice,
        metrics=[dice_score, iou_score],
    )
    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(
            filepath=str(args.model_path),
            monitor="val_dice_score",
            mode="max",
            save_best_only=True,
            verbose=1,
        ),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_dice_score",
            mode="max",
            patience=4,
            restore_best_weights=True,
            verbose=1,
        ),
        tf.keras.callbacks.CSVLogger(str(args.output_dir / "training_history.csv")),
    ]
    history = model.fit(
        datasets["train"],
        validation_data=datasets["validation"],
        epochs=args.epochs,
        callbacks=callbacks,
        verbose=2,
    )

    model = load_model(args.model_path)
    test_images, test_masks = arrays["test"]
    probabilities = model.predict(test_images, batch_size=args.batch_size, verbose=0)
    per_image = score_arrays(test_masks, probabilities)
    metrics = {
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat(),
        "checkpoint": str(args.model_path),
        "checkpoint_selected_by": config["checkpoint_criterion"],
        "test_count": len(per_image),
        "mean_dice": float(np.mean([item["dice"] for item in per_image])),
        "std_dice": float(np.std([item["dice"] for item in per_image])),
        "mean_iou": float(np.mean([item["iou"] for item in per_image])),
        "std_iou": float(np.std([item["iou"] for item in per_image])),
        "per_image": [
            {"image_id": splits["test"][item["sample_index"]]["image_id"], "dice": item["dice"], "iou": item["iou"]}
            for item in per_image
        ],
        "limitations": [
            "Only a deterministic small subset of the official training set was sampled.",
            "Evaluation is on an image-level held-out subset, not the official challenge test split.",
            "No patient identifiers are present in this download; patient-level splitting could not be applied.",
            "Results do not establish performance on PAD-UFES smartphone clinical images or in clinical use.",
        ],
    }
    (args.output_dir / "test_metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")

    with (args.output_dir / "test_per_image.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=["image_id", "dice", "iou"])
        writer.writeheader()
        writer.writerows(metrics["per_image"])

    figure, axes = plt.subplots(2, 4, figsize=(14, 7))
    for index, axis in enumerate(axes.flat):
        if index >= len(test_images):
            axis.axis("off")
            continue
        image = (test_images[index] * 255).astype(np.uint8)
        truth = test_masks[index, ..., 0] >= 0.5
        predicted = probabilities[index, ..., 0] >= 0.5
        axis.imshow(overlay(image, predicted, (255, 48, 48)))
        axis.contour(truth, levels=[0.5], colors=["#51e1a3"], linewidths=1)
        axis.set_title(
            f"{splits['test'][index]['image_id']}\nDice {per_image[index]['dice']:.3f} · IoU {per_image[index]['iou']:.3f}",
            fontsize=8,
        )
        axis.axis("off")
    figure.suptitle("Held-out sample: red = predicted mask; green outline = expert mask", fontsize=11)
    figure.tight_layout()
    figure.savefig(args.output_dir / "test_overlays.png", dpi=160, bbox_inches="tight")
    plt.close(figure)

    figure, axes = plt.subplots(1, 2, figsize=(10, 3.5))
    axes[0].plot(history.history.get("loss", []), label="train")
    axes[0].plot(history.history.get("val_loss", []), label="validation")
    axes[0].set_title("Loss per epoch")
    axes[1].plot(history.history.get("dice_score", []), label="train")
    axes[1].plot(history.history.get("val_dice_score", []), label="validation")
    axes[1].set_title("Thresholded Dice per epoch")
    for axis in axes:
        axis.set_xlabel("Epoch")
        axis.grid(alpha=0.2)
        axis.legend()
    figure.tight_layout()
    figure.savefig(args.output_dir / "training_history.png", dpi=160, bbox_inches="tight")
    plt.close(figure)

    print(json.dumps({key: value for key, value in metrics.items() if key != "per_image"}, indent=2))


if __name__ == "__main__":
    main()
