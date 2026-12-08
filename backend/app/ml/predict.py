
from pathlib import Path

import numpy as np
import tensorflow as tf
from PIL import Image, ImageOps


# Project paths
PROJECT_DIR = Path(__file__).resolve().parents[3]
MODEL_PATH = PROJECT_DIR / "backend" / "models" / "dermai_mobilenetv2.keras"

IMAGE_SIZE = (224, 224)

CLASS_NAMES = {
    0: "ACK",
    1: "BCC",
    2: "MEL",
    3: "NEV",
    4: "SCC",
    5: "SEK",
}

# Load the trained model once when this module is imported.
if not MODEL_PATH.is_file():
    raise FileNotFoundError(f"Trained model not found: {MODEL_PATH}")

model = tf.keras.models.load_model(MODEL_PATH)


def predict_image(image_path: str) -> dict:
    """Predict a class for one image using the trained baseline model."""

    with Image.open(image_path) as image:
        image = ImageOps.exif_transpose(image).convert("RGB")
        image = image.resize(IMAGE_SIZE)

        pixels = np.asarray(image, dtype=np.float32)

    # MobileNetV2 expects pixels scaled to [-1, 1].
    pixels = tf.keras.applications.mobilenet_v2.preprocess_input(
        pixels
    )
    batch = np.expand_dims(pixels, axis=0)

    probabilities = model.predict(batch, verbose=0)[0]
    predicted_id = int(np.argmax(probabilities))

    return {
        "predicted_class": CLASS_NAMES[predicted_id],
        "confidence": round(float(probabilities[predicted_id]), 4),
        "class_probabilities": {
            CLASS_NAMES[i]: round(float(probabilities[i]), 4)
            for i in range(len(CLASS_NAMES))
        },
        "model_type": "MobileNetV2 baseline",
        "medical_notice": (
            "Experimental research output only. "
            "Not a medical diagnosis."
        ),
    }
