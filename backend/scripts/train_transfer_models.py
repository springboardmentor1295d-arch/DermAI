"""Train/evaluate EfficientNet-B0 and MobileNetV3-Large on PAD-UFES-20.

Training reads only train and validation partitions until final evaluation.
ImageNet weights are bundled under backend/models/pretrained so training does
not depend on a runtime download. Pass --weights none for random initialization.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
import tensorflow as tf
from sklearn.metrics import accuracy_score, balanced_accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.utils.class_weight import compute_class_weight


ROOT = Path(__file__).resolve().parents[2]
CLASSES = ("ACK", "BCC", "MEL", "NEV", "SCC", "SEK")
ARCHITECTURES = ("efficientnetb0", "mobilenetv3large")
IMAGE_SIZE = (224, 224)


def read_split(dataset_root: Path, name: str) -> pd.DataFrame:
    csv_path = dataset_root / "preprocessed_224" / f"{name}_labeled.csv"
    if not csv_path.is_file():
        raise FileNotFoundError(f"Missing split manifest: {csv_path}")
    frame = pd.read_csv(csv_path, dtype={"patient_id": str, "image_id": str})
    required = {"preprocessed_path", "label_id", "patient_id", "image_id", "diagnostic"}
    missing = required - set(frame.columns)
    if missing:
        raise ValueError(f"{csv_path} lacks required columns: {sorted(missing)}")
    frame["diagnostic"] = frame["diagnostic"].astype(str).str.strip().str.upper()
    frame["patient_id"] = frame["patient_id"].astype(str).str.strip()
    frame["image_id"] = frame["image_id"].astype(str).str.strip()
    frame["label_id"] = frame["label_id"].astype(int)
    if frame.empty or frame["image_id"].duplicated().any():
        raise ValueError(f"{csv_path} is empty or has duplicate image IDs")
    if set(frame["diagnostic"]) - set(CLASSES):
        raise ValueError(f"{csv_path} contains labels outside {CLASSES}")
    expected_ids = frame["diagnostic"].map({label: index for index, label in enumerate(CLASSES)})
    if not np.array_equal(expected_ids.to_numpy(), frame["label_id"].to_numpy()):
        raise ValueError(f"Class IDs in {csv_path} do not match the documented class order")
    resolved_paths = []
    for value in frame["preprocessed_path"].astype(str):
        path = Path(value)
        if not path.is_absolute():
            path = dataset_root / "preprocessed_224" / path
        path = path.resolve()
        if not path.is_file():
            raise FileNotFoundError(f"Prepared image is missing: {path}")
        resolved_paths.append(str(path))
    frame["resolved_path"] = resolved_paths
    if set(frame["diagnostic"]) != set(CLASSES):
        raise ValueError(f"{name} split must contain all six classes")
    return frame


def validate_patient_splits(splits: dict[str, pd.DataFrame]) -> None:
    names = ("train", "validation", "test")
    for left_index, left in enumerate(names):
        left_ids = set(splits[left]["patient_id"])
        for right in names[left_index + 1:]:
            overlap = left_ids & set(splits[right]["patient_id"])
            if overlap:
                raise ValueError(f"Patient leakage detected between {left} and {right}: {len(overlap)} IDs")


def make_dataset(frame: pd.DataFrame, batch_size: int, training: bool, seed: int) -> tf.data.Dataset:
    paths = frame["resolved_path"].astype(str).to_numpy()
    labels = frame["label_id"].to_numpy(dtype=np.int32)
    dataset = tf.data.Dataset.from_tensor_slices((paths, labels))
    if training:
        dataset = dataset.shuffle(len(frame), seed=seed, reshuffle_each_iteration=True)

    def load(path: tf.Tensor, label: tf.Tensor) -> tuple[tf.Tensor, tf.Tensor]:
        image = tf.io.decode_image(tf.io.read_file(path), channels=3, expand_animations=False)
        image.set_shape([None, None, 3])
        image = tf.image.resize(image, IMAGE_SIZE, method="bilinear", antialias=True)
        # Keras Applications contain their own input rescaling layers.
        return tf.cast(image, tf.float32), label

    return dataset.map(load, num_parallel_calls=tf.data.AUTOTUNE).batch(batch_size).prefetch(tf.data.AUTOTUNE)


def build_model(architecture: str, weights: str) -> tuple[tf.keras.Model, tf.keras.Model, str]:
    if architecture == "efficientnetb0":
        constructor = tf.keras.applications.EfficientNetB0
        display_name = "EfficientNet-B0"
        backbone_name = "efficientnet_b0_backbone"
    elif architecture == "mobilenetv3large":
        constructor = tf.keras.applications.MobileNetV3Large
        display_name = "MobileNetV3-Large"
        backbone_name = "mobilenetv3_large_backbone"
    else:
        raise ValueError(f"Unsupported architecture: {architecture}")

    input_image = tf.keras.Input(shape=(*IMAGE_SIZE, 3), name="rgb_224")
    augmentation = tf.keras.Sequential([
        tf.keras.layers.RandomFlip("horizontal_and_vertical", seed=2026),
        tf.keras.layers.RandomRotation(0.04, seed=2027),
        tf.keras.layers.RandomZoom(0.08, seed=2028),
        tf.keras.layers.RandomContrast(0.08, seed=2029),
    ], name="augmentation")
    augmented = augmentation(input_image)
    if weights == "imagenet":
        pretrained_paths = {
            "efficientnetb0": ROOT / "backend" / "models" / "pretrained" / "efficientnetb0_notop.h5",
            "mobilenetv3large": ROOT / "backend" / "models" / "pretrained" / "mobilenet_v3_large_224_1.0_float_no_top_v2.h5",
        }
        pretrained_path = pretrained_paths[architecture]
        if not pretrained_path.is_file():
            raise FileNotFoundError(
                f"Bundled ImageNet weights are missing: {pretrained_path}. "
                "Restore backend/models/pretrained or pass --weights none."
            )
        initial_weights: str | None = str(pretrained_path)
    else:
        initial_weights = None
    backbone_kwargs = {
        "include_top": False,
        "weights": initial_weights,
        "input_shape": (*IMAGE_SIZE, 3),
        "name": backbone_name,
    }
    if architecture == "mobilenetv3large":
        backbone_kwargs["include_preprocessing"] = True
    backbone = constructor(**backbone_kwargs)
    backbone.trainable = weights == "none"
    features = backbone(augmented, training=False)
    features = tf.keras.layers.GlobalAveragePooling2D(name="global_average_pooling")(features)
    features = tf.keras.layers.Dropout(0.30, name="classifier_dropout")(features)
    scores = tf.keras.layers.Dense(len(CLASSES), activation="softmax", name="class_scores")(features)
    model = tf.keras.Model(input_image, scores, name=architecture)
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss=tf.keras.losses.SparseCategoricalCrossentropy(),
        metrics=[tf.keras.metrics.SparseCategoricalAccuracy(name="accuracy")],
    )
    print(f"Built {display_name}: {model.count_params():,} parameters; initialization={weights}")
    return model, backbone, backbone_name


def callbacks_for(best_path: Path, patience: int) -> list[tf.keras.callbacks.Callback]:
    return [
        tf.keras.callbacks.ModelCheckpoint(best_path, monitor="val_loss", save_best_only=True, verbose=1),
        tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=patience, restore_best_weights=True),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.25, patience=2, min_lr=1e-7, verbose=1),
    ]


def temperature_scale(probabilities: np.ndarray, temperature: float) -> np.ndarray:
    logits = np.log(np.clip(probabilities, 1e-12, 1.0)) / temperature
    logits -= logits.max(axis=1, keepdims=True)
    scaled = np.exp(logits)
    return scaled / scaled.sum(axis=1, keepdims=True)


def fit_temperature(probabilities: np.ndarray, labels: np.ndarray) -> tuple[float, float]:
    logits = np.log(np.clip(probabilities, 1e-12, 1.0))
    candidates = np.geomspace(0.05, 20.0, 501)
    losses = []
    for temperature in candidates:
        scaled = temperature_scale(np.exp(logits), float(temperature))
        losses.append(float(-np.log(np.clip(scaled[np.arange(len(labels)), labels], 1e-12, 1.0)).mean()))
    best = int(np.argmin(losses))
    return float(candidates[best]), float(losses[best])


def calibration_metrics(probabilities: np.ndarray, labels: np.ndarray, bins: int = 10) -> dict[str, float]:
    one_hot = np.eye(len(CLASSES), dtype=np.float64)[labels]
    confidence = probabilities.max(axis=1)
    correct = probabilities.argmax(axis=1) == labels
    ece = 0.0
    for lower in np.linspace(0.0, 1.0, bins, endpoint=False):
        upper = lower + 1.0 / bins
        selected = (confidence >= lower) & (confidence < upper if upper < 1.0 else confidence <= upper)
        if selected.any():
            ece += float(selected.mean()) * abs(float(correct[selected].mean()) - float(confidence[selected].mean()))
    return {
        "nll": float(-np.log(np.clip(probabilities[np.arange(len(labels)), labels], 1e-12, 1.0)).mean()),
        "brier": float(np.square(probabilities - one_hot).sum(axis=1).mean()),
        "ece_10_bins": float(ece),
    }


def save_training_charts(report_dir: Path, histories: list[dict[str, float | int | str]],
                         matrix: np.ndarray, calibration: dict[str, object]) -> None:
    import matplotlib.pyplot as plt
    frame = pd.DataFrame(histories)
    figure, axes = plt.subplots(2, 2, figsize=(11, 8), sharex=True)
    panels = (("loss", "Training loss", axes[0, 0]),
              ("val_loss", "Validation loss", axes[0, 1]),
              ("accuracy", "Training accuracy", axes[1, 0]),
              ("val_accuracy", "Validation accuracy", axes[1, 1]))
    for key, title, axis in panels:
        if key in frame:
            axis.plot(frame["epoch"], frame[key], marker="o", label=title.lower())
        axis.set_title(title)
        axis.set_xlabel("Epoch")
        axis.grid(alpha=0.25)
        axis.set_ylabel("Value")
        if key in frame:
            axis.legend()
    figure.tight_layout()
    figure.savefig(report_dir / "training_curves.png", dpi=160)
    plt.close(figure)

    figure, axis = plt.subplots(figsize=(6, 5))
    image = axis.imshow(matrix, cmap="Blues")
    axis.set_xticks(range(len(CLASSES)), CLASSES, rotation=35, ha="right")
    axis.set_yticks(range(len(CLASSES)), CLASSES)
    axis.set_xlabel("Predicted class")
    axis.set_ylabel("True class")
    axis.set_title("Patient-disjoint held-out test confusion matrix")
    for row in range(len(CLASSES)):
        for column in range(len(CLASSES)):
            axis.text(column, row, str(int(matrix[row, column])), ha="center", va="center",
                      color="white" if matrix[row, column] > matrix.max() * 0.55 else "black")
    figure.colorbar(image, ax=axis)
    figure.tight_layout()
    figure.savefig(report_dir / "confusion_matrix.png", dpi=160)
    plt.close(figure)

    figure, axis = plt.subplots(figsize=(6, 5))
    for label, probs in (("Raw", calibration["raw_probabilities"]),
                         ("Temperature-scaled", calibration["scaled_probabilities"])):
        confidence = probs.max(axis=1)
        correct = probs.argmax(axis=1) == calibration["labels"]
        points_x, points_y = [], []
        for lower in np.linspace(0.0, 1.0, 10, endpoint=False):
            upper = lower + 0.1
            chosen = (confidence >= lower) & (confidence < upper if upper < 1.0 else confidence <= upper)
            if chosen.any():
                points_x.append(float(confidence[chosen].mean()))
                points_y.append(float(correct[chosen].mean()))
        axis.plot(points_x, points_y, marker="o", label=label)
    axis.plot([0, 1], [0, 1], linestyle="--", color="gray", label="Perfect calibration")
    axis.set(xlabel="Mean confidence", ylabel="Accuracy", title="Test reliability (descriptive)")
    axis.grid(alpha=0.25)
    axis.legend()
    figure.tight_layout()
    figure.savefig(report_dir / "reliability_diagram.png", dpi=160)
    plt.close(figure)


def train_one(
    architecture: str,
    weights: str,
    splits: dict[str, pd.DataFrame],
    datasets: dict[str, tf.data.Dataset],
    args: argparse.Namespace,
) -> dict[str, object]:
    model, backbone, backbone_name = build_model(architecture, weights)
    model_dir = ROOT / "backend" / "models"
    report_dir = ROOT / "reports" / "model_comparison" / architecture
    model_dir.mkdir(parents=True, exist_ok=True)
    report_dir.mkdir(parents=True, exist_ok=True)
    model_path = model_dir / f"{architecture}.keras"
    head_best_path = report_dir / "head_best.keras"
    fine_best_path = report_dir / "fine_tune_best.keras"
    y_train = splits["train"]["label_id"].to_numpy(dtype=np.int32)
    class_weights = compute_class_weight(class_weight="balanced", classes=np.arange(len(CLASSES)), y=y_train)
    class_weight_map = {index: float(value) for index, value in enumerate(class_weights)}
    histories: list[dict[str, float | int | str]] = []

    head_history = model.fit(
        datasets["train"],
        validation_data=datasets["validation"],
        epochs=args.head_epochs,
        class_weight=class_weight_map,
        callbacks=callbacks_for(head_best_path, args.patience),
        shuffle=False,
        verbose=2,
    )
    for epoch in range(len(head_history.epoch)):
        histories.append({"phase": "head", "epoch": int(head_history.epoch[epoch] + 1),
                          **{key: float(values[epoch]) for key, values in head_history.history.items()}})

    head_best = tf.keras.models.load_model(head_best_path)
    head_loss = float(head_best.evaluate(datasets["validation"], verbose=0)[0])
    selected_model = head_best
    selected_val_loss = head_loss

    if weights != "none" and args.fine_tune_epochs > 0:
        model = head_best
        backbone = model.get_layer(backbone_name)
        backbone.trainable = True
        cutoff = max(0, len(backbone.layers) - args.unfreeze_layers)
        for index, layer in enumerate(backbone.layers):
            layer.trainable = index >= cutoff and not isinstance(layer, tf.keras.layers.BatchNormalization)
        model.compile(
            optimizer=tf.keras.optimizers.Adam(learning_rate=args.fine_tune_lr),
            loss=tf.keras.losses.SparseCategoricalCrossentropy(),
            metrics=[tf.keras.metrics.SparseCategoricalAccuracy(name="accuracy")],
        )
        fine_history = model.fit(
            datasets["train"],
            validation_data=datasets["validation"],
            initial_epoch=len(head_history.epoch),
            epochs=len(head_history.epoch) + args.fine_tune_epochs,
            class_weight=class_weight_map,
            callbacks=callbacks_for(fine_best_path, args.patience),
            shuffle=False,
            verbose=2,
        )
        for epoch in range(len(fine_history.epoch)):
            histories.append({"phase": "fine_tune", "epoch": int(fine_history.epoch[epoch] + 1),
                              **{key: float(values[epoch]) for key, values in fine_history.history.items()}})
        if fine_best_path.is_file():
            fine_best = tf.keras.models.load_model(fine_best_path)
            fine_loss = float(fine_best.evaluate(datasets["validation"], verbose=0)[0])
            if fine_loss < selected_val_loss:
                selected_model = fine_best
                selected_val_loss = fine_loss

    selected_model.save(model_path)
    validation_probabilities = np.asarray(selected_model.predict(datasets["validation"], verbose=0), dtype=np.float64)
    y_validation = splits["validation"]["label_id"].to_numpy(dtype=np.int32)
    temperature, validation_nll = fit_temperature(validation_probabilities, y_validation)
    calibration_path = model_dir / f"{architecture}_calibration.json"
    calibration_manifest = {
        "method": "temperature_scaling",
        "temperature": temperature,
        "validation_nll": validation_nll,
        "fitted_on": "patient-disjoint validation split only",
        "model_sha256": hashlib.sha256(model_path.read_bytes()).hexdigest(),
    }
    calibration_path.write_text(json.dumps(calibration_manifest, indent=2), encoding="utf-8")
    # The held-out test split is read only after model and checkpoint selection and calibration fitting.
    probabilities = np.asarray(selected_model.predict(datasets["test"], verbose=0), dtype=np.float64)
    scaled_probabilities = temperature_scale(probabilities, temperature)
    y_true = splits["test"]["label_id"].to_numpy(dtype=np.int32)
    y_pred = probabilities.argmax(axis=1)
    raw_calibration = calibration_metrics(probabilities, y_true)
    scaled_calibration = calibration_metrics(scaled_probabilities, y_true)
    class_report = classification_report(y_true, y_pred, labels=np.arange(len(CLASSES)),
                                         target_names=CLASSES, output_dict=True, zero_division=0)
    matrix = confusion_matrix(y_true, y_pred, labels=np.arange(len(CLASSES)))
    pd.DataFrame(histories).to_csv(report_dir / "training_history.csv", index=False)
    pd.DataFrame(matrix, index=CLASSES, columns=CLASSES).rename_axis("actual").to_csv(report_dir / "confusion_matrix.csv")
    pd.DataFrame(class_report).transpose().to_csv(report_dir / "classification_report.csv")
    chart_calibration = {
        "raw_probabilities": probabilities,
        "scaled_probabilities": scaled_probabilities,
        "labels": y_true,
    }
    save_training_charts(report_dir, histories, matrix, chart_calibration)
    prediction_rows = []
    for row_index, ((_, row), scores, predicted) in enumerate(zip(splits["test"].iterrows(), probabilities, y_pred)):
        prediction_rows.append({
            "image_id": row["image_id"],
            "patient_id": row["patient_id"],
            "actual": row["diagnostic"],
            "predicted": CLASSES[int(predicted)],
            "top_score": float(scores[predicted]),
            **{f"score_{label}": float(scores[index]) for index, label in enumerate(CLASSES)},
            **{f"calibrated_{label}": float(scaled_probabilities[row_index, index])
               for index, label in enumerate(CLASSES)},
        })
    pd.DataFrame(prediction_rows).to_csv(report_dir / "test_predictions.csv", index=False)

    metrics: dict[str, object] = {
        "architecture": architecture,
        "display_name": "EfficientNet-B0" if architecture == "efficientnetb0" else "MobileNetV3-Large",
        "weights_initialization": weights,
        "training_config": {
            "head_epochs_requested": args.head_epochs,
            "head_epochs_completed": sum(item["phase"] == "head" for item in histories),
            "fine_tune_epochs_requested": args.fine_tune_epochs,
            "fine_tune_epochs_completed": sum(item["phase"] == "fine_tune" for item in histories),
            "batch_size": args.batch_size,
            "patience": args.patience,
            "unfreeze_layers": args.unfreeze_layers if weights != "none" else 0,
            "fine_tune_learning_rate": args.fine_tune_lr,
            "seed": args.seed,
        },
        "class_order": list(CLASSES),
        "dataset": "PAD-UFES-20",
        "split": "patient-disjoint held-out test; test data used only after training and validation",
        "records": {name: int(len(frame)) for name, frame in splits.items()},
        "patients": {name: int(splits[name]["patient_id"].nunique()) for name in splits},
        "selected_validation_loss": selected_val_loss,
        "test_accuracy": float(accuracy_score(y_true, y_pred)),
        "test_balanced_accuracy": float(balanced_accuracy_score(y_true, y_pred)),
        "test_macro_f1": float(f1_score(y_true, y_pred, average="macro", zero_division=0)),
        "test_weighted_f1": float(f1_score(y_true, y_pred, average="weighted", zero_division=0)),
        "test_melanoma_support": int(np.sum(y_true == CLASSES.index("MEL"))),
        "temperature": temperature,
        "test_calibration_raw": raw_calibration,
        "test_calibration_temperature_scaled": scaled_calibration,
        "classification_report": class_report,
        "model_file": str(model_path.relative_to(ROOT)),
        "report_directory": str(report_dir.relative_to(ROOT)),
        "limitations": [
            "Research prototype only; not a diagnostic or screening service.",
            "PAD-UFES-20 has a small MEL test support; class-specific estimates are uncertain.",
            "Patient-level splitting protects against patient overlap but does not replace external validation.",
        ],
    }
    (report_dir / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    model_manifest = {
        "architecture": architecture,
        "display_name": metrics["display_name"],
        "class_order": list(CLASSES),
        "input_scale": "0_255",
        "input_shape": [224, 224, 3],
        "backbone_preprocessing": "included in Keras Applications model",
        "model_file": model_path.name,
        "weights_initialization": weights,
        "calibration_file": calibration_path.name,
    }
    (model_dir / f"{architecture}.json").write_text(json.dumps(model_manifest, indent=2), encoding="utf-8")
    print(json.dumps({key: metrics[key] for key in (
        "display_name", "test_accuracy", "test_balanced_accuracy", "test_macro_f1", "test_weighted_f1",
        "test_melanoma_support", "model_file", "report_directory",
    )}, indent=2))
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", type=Path, default=ROOT / "data" / "PAD-UFES-20")
    parser.add_argument("--models", nargs="+", choices=ARCHITECTURES + ("all",), default=["all"])
    parser.add_argument("--weights", choices=("imagenet", "none"), default="imagenet")
    parser.add_argument("--head-epochs", type=int, default=8)
    parser.add_argument("--fine-tune-epochs", type=int, default=4)
    parser.add_argument("--unfreeze-layers", type=int, default=30)
    parser.add_argument("--fine-tune-lr", type=float, default=1e-5)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--patience", type=int, default=3)
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()
    if args.head_epochs < 1 or args.fine_tune_epochs < 0 or args.unfreeze_layers < 1 or args.batch_size < 1:
        parser.error("Epochs, batch size, and unfreeze layers must be positive (fine-tune epochs may be zero).")
    dataset_root = args.dataset_root.resolve()
    splits = {name: read_split(dataset_root, name) for name in ("train", "validation", "test")}
    validate_patient_splits(splits)
    print("Patient-disjoint split verified:", {name: len(data) for name, data in splits.items()})
    tf.keras.utils.set_random_seed(args.seed)
    datasets = {
        "train": make_dataset(splits["train"], args.batch_size, True, args.seed),
        "validation": make_dataset(splits["validation"], args.batch_size, False, args.seed),
        "test": make_dataset(splits["test"], args.batch_size, False, args.seed),
    }
    architectures = ARCHITECTURES if "all" in args.models else args.models
    results = []
    for index, architecture in enumerate(architectures):
        tf.keras.backend.clear_session()
        tf.keras.utils.set_random_seed(args.seed + index)
        results.append(train_one(architecture, args.weights, splits, datasets, args))
    summary = [{
        key: result[key] for key in (
            "display_name", "test_accuracy", "test_balanced_accuracy", "test_macro_f1", "test_weighted_f1",
            "test_melanoma_support", "model_file", "report_directory",
        )
    } for result in results]
    (ROOT / "reports" / "model_comparison" / "requested_architectures.json").write_text(
        json.dumps({"dataset": "PAD-UFES-20", "patient_disjoint": True, "results": summary}, indent=2),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
