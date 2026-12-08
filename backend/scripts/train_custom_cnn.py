
from pathlib import Path
import os
import json
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import tensorflow as tf

from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    ConfusionMatrixDisplay,
)
from sklearn.utils.class_weight import compute_class_weight


# ==================================================
# 1. PROJECT PATHS AND CONFIGURATION
# ==================================================
BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.getenv("DERMAI_PAD_UFES_DIR", BASE_DIR / "data" / "PAD-UFES-20")).resolve()
PREPROCESSED_DIR = DATA_DIR / "preprocessed_224"
SPLITS_DIR = DATA_DIR / "splits"
OUTPUT_DIR = BASE_DIR / "reports" / "model_comparison" / "custom_cnn"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

IMAGE_SIZE = (224, 224)
BATCH_SIZE = 16
EPOCHS = 10
SEED = 42

tf.keras.utils.set_random_seed(SEED)

MODEL_PATH = OUTPUT_DIR / "custom_cnn_baseline.keras"
HISTORY_CSV = OUTPUT_DIR / "training_history.csv"
HISTORY_PLOT = OUTPUT_DIR / "training_history.png"
METRICS_JSON = OUTPUT_DIR / "baseline_evaluation_metrics.json"
REPORT_CSV = OUTPUT_DIR / "baseline_classification_report.csv"
CONFUSION_CSV = OUTPUT_DIR / "baseline_confusion_matrix.csv"
CLASS_MAPPING_JSON = OUTPUT_DIR / "dermai_class_names.json"


# ==================================================
# 2. LOAD AND VERIFY DATA SPLITS
# ==================================================
def load_split(split_name):
    csv_path = SPLITS_DIR / f"{split_name}.csv"
    image_dir = PREPROCESSED_DIR / split_name

    if not csv_path.exists():
        raise FileNotFoundError(f"Missing CSV: {csv_path}")

    if not image_dir.exists():
        raise FileNotFoundError(f"Missing image folder: {image_dir}")

    df = pd.read_csv(csv_path)

    required_columns = {"img_id", "diagnostic"}
    if not required_columns.issubset(df.columns):
        raise ValueError(
            f"{csv_path} must contain {required_columns}"
        )

    df = df.dropna(subset=["img_id", "diagnostic"]).copy()
    df["img_id"] = df["img_id"].astype(str)
    df["diagnostic"] = df["diagnostic"].astype(str).str.strip()

    df["image_file"] = df["img_id"].map(
        lambda name: image_dir / Path(name).name
    )

    missing = df[~df["image_file"].map(Path.exists)]

    if not missing.empty:
        raise FileNotFoundError(
            f"{len(missing)} images missing from {split_name}. "
            f"Example: {missing.iloc[0]['image_file']}"
        )

    print(f"\n{split_name}: {len(df)} images")
    print(df["diagnostic"].value_counts().to_string())

    return df


train_df = load_split("train")
val_df = load_split("validation")
test_df = load_split("test")


# ==================================================
# 3. CONSISTENT CLASS MAPPING
# ==================================================
class_names = ["ACK", "BCC", "MEL", "NEV", "SCC", "SEK"]

unknown_train = set(train_df["diagnostic"].unique()) - set(class_names)
unknown_val = set(val_df["diagnostic"].unique()) - set(class_names)
unknown_test = set(test_df["diagnostic"].unique()) - set(class_names)

if unknown_train or unknown_val or unknown_test:
    raise ValueError(
        f"Unexpected labels: train={unknown_train}, "
        f"validation={unknown_val}, test={unknown_test}"
    )

class_to_id = {
    name: index for index, name in enumerate(class_names)
}

for split_name, df in [
    ("validation", val_df),
    ("test", test_df),
]:
    unknown = set(df["diagnostic"].unique()) - set(class_names)

    if unknown:
        raise ValueError(
            f"Unknown classes in {split_name}: {unknown}"
        )

print("\nClass mapping:", class_to_id)

with CLASS_MAPPING_JSON.open("w", encoding="utf-8") as file:
    json.dump(
        {
            "class_to_id": class_to_id,
            "id_to_class": {
                str(index): name
                for name, index in class_to_id.items()
            },
        },
        file,
        indent=2,
    )


# ==================================================
# 4. IMAGE LOADING AND PREPROCESSING
# ==================================================
def load_image(path, label):
    image_bytes = tf.io.read_file(path)

    # Supports PNG, JPEG and other formats recognized by TensorFlow.
    image = tf.io.decode_image(
        image_bytes,
        channels=3,
        expand_animations=False,
    )

    image.set_shape([None, None, 3])
    image = tf.image.resize(image, IMAGE_SIZE)
    image = tf.cast(image, tf.float32) / 255.0

    return image, label


def make_dataset(df, training=False):
    paths = df["image_file"].map(str).to_numpy()

    labels = df["diagnostic"].map(class_to_id).to_numpy(
        dtype=np.int32
    )

    dataset = tf.data.Dataset.from_tensor_slices((paths, labels))

    if training:
        dataset = dataset.shuffle(
            buffer_size=len(df),
            seed=SEED,
            reshuffle_each_iteration=True,
        )

    dataset = dataset.map(
        load_image,
        num_parallel_calls=tf.data.AUTOTUNE,
    )

    return dataset.batch(BATCH_SIZE).prefetch(tf.data.AUTOTUNE)


train_ds = make_dataset(train_df, training=True)
val_ds = make_dataset(val_df)
test_ds = make_dataset(test_df)


# ==================================================
# 5. CALCULATE CLASS WEIGHTS
# ==================================================
y_train = train_df["diagnostic"].map(class_to_id).to_numpy(
    dtype=np.int32
)

present_classes = np.unique(y_train)

weights = compute_class_weight(
    class_weight="balanced",
    classes=present_classes,
    y=y_train,
)

class_weights = {
    int(class_id): float(weight)
    for class_id, weight in zip(present_classes, weights)
}

print("\nClass weights:", class_weights)


# ==================================================
# 6. BUILD BASELINE CNN MODEL
# ==================================================
num_classes = len(class_names)

model = tf.keras.Sequential([
    tf.keras.layers.Input(shape=(224, 224, 3)),

    tf.keras.layers.Conv2D(
        32, 3, padding="same", activation="relu"
    ),
    tf.keras.layers.MaxPooling2D(),

    tf.keras.layers.Conv2D(
        64, 3, padding="same", activation="relu"
    ),
    tf.keras.layers.MaxPooling2D(),

    tf.keras.layers.Conv2D(
        128, 3, padding="same", activation="relu"
    ),
    tf.keras.layers.MaxPooling2D(),

    tf.keras.layers.GlobalAveragePooling2D(),
    tf.keras.layers.Dense(128, activation="relu"),
    tf.keras.layers.Dropout(0.4),
    tf.keras.layers.Dense(num_classes, activation="softmax"),
])

model.compile(
    optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
    loss="sparse_categorical_crossentropy",
    metrics=["accuracy"],
)

model.summary()


# ==================================================
# 7. CALLBACKS
# ==================================================
callbacks = [
    tf.keras.callbacks.ModelCheckpoint(
        filepath=str(MODEL_PATH),
        monitor="val_loss",
        save_best_only=True,
        verbose=1,
    ),

    tf.keras.callbacks.EarlyStopping(
        monitor="val_loss",
        patience=3,
        restore_best_weights=True,
        verbose=1,
    ),

    tf.keras.callbacks.ReduceLROnPlateau(
        monitor="val_loss",
        factor=0.5,
        patience=2,
        min_lr=0.00001,
        verbose=1,
    ),
]


# ==================================================
# 8. TRAIN MODEL AND SAVE HISTORY
# ==================================================
print("\nStarting baseline CNN training...")

history = model.fit(
    train_ds,
    validation_data=val_ds,
    epochs=EPOCHS,
    class_weight=class_weights,
    callbacks=callbacks,
)

history_df = pd.DataFrame(history.history)
history_df.insert(
    0,
    "epoch",
    range(1, len(history_df) + 1),
)

history_df.to_csv(HISTORY_CSV, index=False)

print("\nTraining history:")
print(history_df.to_string(index=False))
print(f"\nHistory CSV saved to: {HISTORY_CSV}")


# ==================================================
# 9. PLOT TRAINING ACCURACY AND LOSS
# ==================================================
fig, axes = plt.subplots(1, 2, figsize=(12, 5))

axes[0].plot(
    history.history["accuracy"],
    label="Training accuracy",
)
axes[0].plot(
    history.history["val_accuracy"],
    label="Validation accuracy",
)
axes[0].set_title("Training and Validation Accuracy")
axes[0].set_xlabel("Epoch")
axes[0].set_ylabel("Accuracy")
axes[0].legend()
axes[0].grid(True)

axes[1].plot(
    history.history["loss"],
    label="Training loss",
)
axes[1].plot(
    history.history["val_loss"],
    label="Validation loss",
)
axes[1].set_title("Training and Validation Loss")
axes[1].set_xlabel("Epoch")
axes[1].set_ylabel("Loss")
axes[1].legend()
axes[1].grid(True)

fig.tight_layout()
fig.savefig(HISTORY_PLOT, dpi=150)
plt.close(fig)

print(f"Training graph saved to: {HISTORY_PLOT}")


# ==================================================
# 10. LOAD BEST CHECKPOINT AND EVALUATE ON TEST SET
# ==================================================
if not MODEL_PATH.exists():
    raise FileNotFoundError(
        "No best model checkpoint was created. "
        "Check the training output before evaluation."
    )

best_model = tf.keras.models.load_model(MODEL_PATH)

test_loss, test_accuracy = best_model.evaluate(
    test_ds,
    verbose=1,
)

print(f"\nTest loss: {test_loss:.4f}")
print(f"Test accuracy: {test_accuracy:.4f}")


# ==================================================
# 11. SAVE CLASSIFICATION REPORT AND CONFUSION MATRIX
# ==================================================
y_test = test_df["diagnostic"].map(class_to_id).to_numpy(
    dtype=np.int32
)

probabilities = best_model.predict(test_ds, verbose=1)
y_pred = np.argmax(probabilities, axis=1)

report_dict = classification_report(
    y_test,
    y_pred,
    labels=list(range(num_classes)),
    target_names=class_names,
    output_dict=True,
    zero_division=0,
)

report_df = pd.DataFrame(report_dict).transpose()
report_df.to_csv(REPORT_CSV, index=True)

matrix = confusion_matrix(
    y_test,
    y_pred,
    labels=list(range(num_classes)),
)

matrix_df = pd.DataFrame(
    matrix,
    index=class_names,
    columns=class_names,
)

matrix_df.index.name = "actual"
matrix_df.to_csv(CONFUSION_CSV)

print("\nClassification report:")
print(
    classification_report(
        y_test,
        y_pred,
        labels=list(range(num_classes)),
        target_names=class_names,
        zero_division=0,
    )
)

print("\nConfusion matrix:")
print(matrix_df)

# Save a visual confusion matrix
display = ConfusionMatrixDisplay(
    confusion_matrix=matrix,
    display_labels=class_names,
)

display.plot(
    xticks_rotation=45,
    values_format="d",
)

plt.title("Baseline CNN - Test Confusion Matrix")
plt.tight_layout()

confusion_plot_path = OUTPUT_DIR / "baseline_confusion_matrix.png"
plt.savefig(confusion_plot_path, dpi=150)
plt.close()

# Save machine-readable evaluation metrics
metrics = {
    "model": str(MODEL_PATH),
    "test_images_evaluated": int(len(y_test)),
    "failed_images": 0,
    "test_loss": float(test_loss),
    "accuracy": float(test_accuracy),
    "class_names": class_names,
    "classification_report": report_dict,
    "note": (
        "Experimental research model only; not validated for "
        "medical diagnosis."
    ),
}

with METRICS_JSON.open("w", encoding="utf-8") as file:
    json.dump(metrics, file, indent=2)

print("\nAll training and evaluation files saved:")
print("Model:", MODEL_PATH)
print("Class mapping:", CLASS_MAPPING_JSON)
print("History CSV:", HISTORY_CSV)
print("History graph:", HISTORY_PLOT)
print("Metrics JSON:", METRICS_JSON)
print("Classification report:", REPORT_CSV)
print("Confusion matrix CSV:", CONFUSION_CSV)
print("Confusion matrix graph:", confusion_plot_path)
