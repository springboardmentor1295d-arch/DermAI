"""Small U-Net lesion-mask prototype for the ISIC 2016 Task 1 sample."""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, UnidentifiedImageError
import tensorflow as tf


INPUT_SIZE = (224, 224)


@tf.keras.utils.register_keras_serializable(package="DermAI")
def dice_score(y_true, y_pred):
    truth = tf.cast(y_true, tf.float32)
    prediction = tf.cast(y_pred >= 0.5, tf.float32)
    axes = (1, 2, 3)
    intersection = tf.reduce_sum(truth * prediction, axis=axes)
    denominator = tf.reduce_sum(truth + prediction, axis=axes)
    return tf.reduce_mean((2.0 * intersection + 1.0) / (denominator + 1.0))


@tf.keras.utils.register_keras_serializable(package="DermAI")
def soft_dice_loss(y_true, y_pred):
    truth = tf.cast(y_true, tf.float32)
    prediction = tf.cast(y_pred, tf.float32)
    axes = (1, 2, 3)
    intersection = tf.reduce_sum(truth * prediction, axis=axes)
    denominator = tf.reduce_sum(truth + prediction, axis=axes)
    return 1.0 - tf.reduce_mean((2.0 * intersection + 1.0) / (denominator + 1.0))


@tf.keras.utils.register_keras_serializable(package="DermAI")
def binary_crossentropy_plus_dice(y_true, y_pred):
    bce = tf.keras.losses.binary_crossentropy(y_true, y_pred)
    return tf.reduce_mean(bce) + soft_dice_loss(y_true, y_pred)


@tf.keras.utils.register_keras_serializable(package="DermAI")
def iou_score(y_true, y_pred):
    truth = tf.cast(y_true, tf.float32)
    prediction = tf.cast(y_pred >= 0.5, tf.float32)
    axes = (1, 2, 3)
    intersection = tf.reduce_sum(truth * prediction, axis=axes)
    union = tf.reduce_sum(tf.cast((truth + prediction) > 0, tf.float32), axis=axes)
    return tf.reduce_mean((intersection + 1.0) / (union + 1.0))


def build_unet(input_shape=(224, 224, 3)) -> tf.keras.Model:
    """Build a compact U-Net with a one-channel sigmoid mask output."""
    inputs = tf.keras.Input(shape=input_shape, name="rgb_image_0_1")

    def block(value, filters: int, name: str):
        value = tf.keras.layers.Conv2D(filters, 3, padding="same", use_bias=False, name=f"{name}_conv1")(value)
        value = tf.keras.layers.BatchNormalization(name=f"{name}_bn1")(value)
        value = tf.keras.layers.Activation("relu", name=f"{name}_relu1")(value)
        value = tf.keras.layers.Conv2D(filters, 3, padding="same", use_bias=False, name=f"{name}_conv2")(value)
        value = tf.keras.layers.BatchNormalization(name=f"{name}_bn2")(value)
        return tf.keras.layers.Activation("relu", name=f"{name}_relu2")(value)

    skip1 = block(inputs, 16, "enc1")
    value = tf.keras.layers.MaxPooling2D(name="pool1")(skip1)
    skip2 = block(value, 32, "enc2")
    value = tf.keras.layers.MaxPooling2D(name="pool2")(skip2)
    skip3 = block(value, 64, "enc3")
    value = tf.keras.layers.MaxPooling2D(name="pool3")(skip3)
    value = block(value, 128, "bottleneck")

    for index, (skip, filters) in enumerate(((skip3, 64), (skip2, 32), (skip1, 16)), start=1):
        value = tf.keras.layers.UpSampling2D(interpolation="bilinear", name=f"up{index}")(value)
        value = tf.keras.layers.Concatenate(name=f"skip{index}")([value, skip])
        value = block(value, filters, f"dec{index}")

    outputs = tf.keras.layers.Conv2D(1, 1, activation="sigmoid", name="lesion_probability")(value)
    return tf.keras.Model(inputs, outputs, name="dermai_small_unet")


def load_image_and_mask(image_path: Path, mask_path: Path, size=INPUT_SIZE):
    """Load a paired RGB image/mask and resize with image/mask-safe filters."""
    try:
        with Image.open(image_path) as source:
            image = source.convert("RGB").resize(size, Image.Resampling.BILINEAR)
        with Image.open(mask_path) as source_mask:
            mask = source_mask.convert("L").resize(size, Image.Resampling.NEAREST)
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ValueError(f"Could not read image/mask pair: {image_path} / {mask_path}") from exc

    image_array = np.asarray(image, dtype=np.float32) / 255.0
    mask_array = (np.asarray(mask, dtype=np.uint8) >= 128).astype(np.float32)[..., None]
    if image_array.shape != (*size, 3) or mask_array.shape != (*size, 1):
        raise ValueError("Preprocessed image/mask has an unexpected shape.")
    return image_array, mask_array


def load_model(model_path: Path) -> tf.keras.Model:
    return tf.keras.models.load_model(
        model_path,
        custom_objects={
            "dice_score": dice_score,
            "iou_score": iou_score,
            "soft_dice_loss": soft_dice_loss,
            "binary_crossentropy_plus_dice": binary_crossentropy_plus_dice,
        },
    )
