
import csv
import json
from pathlib import Path
from collections import Counter

import numpy as np
import tensorflow as tf
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.utils.class_weight import compute_class_weight


# --------------------------------------------------
# 1. Project paths and configuration
# --------------------------------------------------
ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = ROOT / "data" / "PAD-UFES-20" / "preprocessed_224"
MODEL_DIR = ROOT / "backend" / "models"

MODEL_DIR.mkdir(parents=True, exist_ok=True)

TRAIN_CSV = DATA_DIR / "train_labeled.csv"
VAL_CSV = DATA_DIR / "validation_labeled.csv"
TEST_CSV = DATA_DIR / "test_labeled.csv"

IMAGE_SIZE = (224, 224)
BATCH_SIZE = 16
EPOCHS = 5

CLASS_NAMES = ["ACK", "BCC", "MEL", "NEV", "SCC", "SEK"]
NUM_CLASSES = len(CLASS_NAMES)

MODEL_PATH = MODEL_DIR / "dermai_mobilenetv2.keras"


# --------------------------------------------------
# 2. Read image paths and labels from CSV
# --------------------------------------------------
def read_csv_data(csv_path):
    paths = []
    labels = []

    if not csv_path.exists():
        raise FileNotFoundError(f"CSV file not found: {csv_path}")

    with csv_path.open(
        "r", newline="", encoding="utf-8-sig"
    ) as file:
        reader = csv.DictReader(file)

        required = {"preprocessed_path", "label_id"}
        if not required.issubset(reader.fieldnames or []):
            raise ValueError(
                f"Required columns missing in {csv_path.name}"
            )

        for row in reader:
            image_path = Path(row["preprocessed_path"])
            label = int(row["label_id"])

            if not image_path.is_absolute():
                image_path = ROOT / image_path

            if not image_path.is_file():
                raise FileNotFoundError(
                    f"Image not found: {image_path}"
                )

            if label < 0 or label >= NUM_CLASSES:
                raise ValueError(f"Invalid label_id: {label}")

            paths.append(str(image_path))
            labels.append(label)

    if not paths:
        raise ValueError(f"No images found in {csv_path}")

    print(f"{csv_path.name}: {len(paths)} images")
    print("Class counts:", dict(sorted(Counter(labels).items())))

    return paths, np.asarray(labels, dtype=np.int32)


# --------------------------------------------------
# 3. Build TensorFlow image pipeline
# --------------------------------------------------
def make_dataset(paths, labels, training=False):
    dataset = tf.data.Dataset.from_tensor_slices((paths, labels))

    if training:
        dataset = dataset.shuffle(
            buffer_size=len(paths),
            seed=42,
            reshuffle_each_iteration=True
        )

    def load_image(path, label):
        image_bytes = tf.io.read_file(path)
        image = tf.io.decode_image(
            image_bytes,
            channels=3,
            expand_animations=False
        )
        image.set_shape([None, None, 3])
        image = tf.image.resize(image, IMAGE_SIZE)
        image = tf.keras.applications.mobilenet_v2.preprocess_input(
            image
        )
        return image, label

    dataset = dataset.map(
        load_image,
        num_parallel_calls=tf.data.AUTOTUNE
    )
    dataset = dataset.batch(BATCH_SIZE)
    dataset = dataset.prefetch(tf.data.AUTOTUNE)

    return dataset


# --------------------------------------------------
# 4. Load training, validation and test data
# --------------------------------------------------
def main():
    print("TensorFlow version:", tf.__version__)
    print("Project directory:", ROOT)

    train_paths, y_train = read_csv_data(TRAIN_CSV)
    val_paths, y_val = read_csv_data(VAL_CSV)
    test_paths, y_test = read_csv_data(TEST_CSV)

    train_ds = make_dataset(train_paths, y_train, training=True)
    val_ds = make_dataset(val_paths, y_val)
    test_ds = make_dataset(test_paths, y_test)

    # Balance class influence during training.
    present_classes = np.unique(y_train)
    weights = compute_class_weight(
        class_weight="balanced",
        classes=present_classes,
        y=y_train
    )
    class_weights = {
        int(label): float(weight)
        for label, weight in zip(present_classes, weights)
    }

    print("Class weights:", class_weights)

    # --------------------------------------------------
    # 5. Build MobileNetV2 transfer-learning model
    # --------------------------------------------------
    base_model = tf.keras.applications.MobileNetV2(
        input_shape=(224, 224, 3),
        include_top=False,
        weights="imagenet"
    )
    base_model.trainable = False

    inputs = tf.keras.Input(shape=(224, 224, 3))
    x = base_model(inputs, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dropout(0.3)(x)
    outputs = tf.keras.layers.Dense(
        NUM_CLASSES,
        activation="softmax"
    )(x)

    model = tf.keras.Model(inputs, outputs)

    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"]
    )

    model.summary()

    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(
            filepath=str(MODEL_PATH),
            monitor="val_loss",
            save_best_only=True,
            verbose=1
        ),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss",
            patience=2,
            restore_best_weights=True,
            verbose=1
        )
    ]

    # --------------------------------------------------
    # 6. Train the model
    # --------------------------------------------------
    history = model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=EPOCHS,
        class_weight=class_weights,
        callbacks=callbacks
    )

    # Load the best checkpoint selected by validation loss.
    model = tf.keras.models.load_model(MODEL_PATH)

    # --------------------------------------------------
    # 7. Evaluate once on the held-out test set
    # --------------------------------------------------
    test_loss, test_accuracy = model.evaluate(test_ds, verbose=1)

    probabilities = model.predict(test_ds, verbose=1)
    predictions = np.argmax(probabilities, axis=1)

    print("\nTest loss:", round(float(test_loss), 4))
    print("Test accuracy:", round(float(test_accuracy), 4))

    print("\nClassification report:")
    print(
        classification_report(
            y_test,
            predictions,
            labels=list(range(NUM_CLASSES)),
            target_names=CLASS_NAMES,
            zero_division=0
        )
    )

    print("Confusion matrix:")
    print(
        confusion_matrix(
            y_test,
            predictions,
            labels=list(range(NUM_CLASSES))
        )
    )
    metrics = {
        "model": "MobileNetV2",
        "test_loss": float(test_loss),
        "test_accuracy": float(test_accuracy),
        "classification_report": classification_report(
            y_test, predictions, labels=list(range(NUM_CLASSES)), target_names=CLASS_NAMES,
            output_dict=True, zero_division=0,
        ),
        "confusion_matrix": confusion_matrix(y_test, predictions, labels=list(range(NUM_CLASSES))).tolist(),
        "training_history": {key: [float(v) for v in values] for key, values in history.history.items()},
        "class_order": CLASS_NAMES,
        "split_source": str(DATA_DIR / "split_manifest.csv"),
        "confidence_calibrated": False,
    }
    (MODEL_DIR / "dermai_mobilenetv2_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    # Save class order for later inference in the backend.
    mapping_path = MODEL_DIR / "class_mapping.json"
    with mapping_path.open("w", encoding="utf-8") as file:
        json.dump(
            {str(i): name for i, name in enumerate(CLASS_NAMES)},
            file,
            indent=2
        )

    print("\nModel saved to:", MODEL_PATH)
    print("Class mapping saved to:", mapping_path)


if __name__ == "__main__":
    main()
