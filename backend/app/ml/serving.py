"""Optional inference adapters. Models are loaded only from explicitly configured files."""
from __future__ import annotations

import hashlib
import json
import os
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from app.image_preprocessing import preprocess_image_bytes


class ClassifierService:
    def __init__(self) -> None:
        model_dir = Path(__file__).resolve().parents[2] / "models"
        new_default = model_dir / "mobilenetv3large.keras"
        legacy_default = model_dir / "dermai_mobilenetv2.keras"
        default = new_default if new_default.is_file() else legacy_default
        self.path = Path(os.getenv("DERMAI_CLASSIFIER_MODEL_PATH", default))
        self.model = None
        self.labels: dict[int, str] = {}
        self.model_version: str | None = None
        self.display_name = self.path.stem
        self.input_scale = "minus1_to_1"
        self.temperature = 1.0
        self.calibration_available = False
        self._cam_base = None
        self._cam_pre_layers = []
        self._cam_head = []
        if not self.path.is_file():
            return
        manifest_path = self.path.with_suffix(".json")
        if manifest_path.is_file():
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.display_name = str(manifest.get("display_name", self.display_name))
            self.input_scale = str(manifest.get("input_scale", self.input_scale))
            if self.input_scale not in {"minus1_to_1", "0_255"}:
                raise RuntimeError(f"Unsupported classifier input scale: {self.input_scale}")
        mapping_path = Path(os.getenv("DERMAI_CLASS_MAPPING_PATH", self.path.parent / "class_mapping.json"))
        if not mapping_path.is_file():
            raise RuntimeError("Classifier model is present but its class_mapping.json is missing.")
        raw_labels = json.loads(mapping_path.read_text(encoding="utf-8"))
        self.labels = {int(key): str(value) for key, value in raw_labels.items()}
        if sorted(self.labels) != list(range(len(self.labels))) or len(self.labels) != 6:
            raise RuntimeError("Classifier mapping must contain six contiguous class IDs starting at zero.")
        try:
            import tensorflow as tf
        except ImportError:
            # Keep upload/auth available in a base install without the optional ML extra.
            return
        self.model = tf.keras.models.load_model(self.path, compile=False)
        self.model_version = f"{self.display_name}-{_file_digest(self.path)}-{_file_digest(mapping_path)}"
        default_calibration = self.path.with_name(f"{self.path.stem}_calibration.json")
        if not default_calibration.is_file() and self.path.stem == "dermai_mobilenetv2":
            default_calibration = self.path.parent / "classifier_calibration.json"
        calibration_path = Path(os.getenv("DERMAI_CLASSIFIER_CALIBRATION_PATH", default_calibration))
        if calibration_path.is_file():
            calibration = json.loads(calibration_path.read_text(encoding="utf-8"))
            model_digest = hashlib.sha256(self.path.read_bytes()).hexdigest()
            if calibration.get("method") == "temperature_scaling" and calibration.get("model_sha256") == model_digest:
                temperature = float(calibration.get("temperature", 1.0))
                if np.isfinite(temperature) and 0.05 <= temperature <= 20:
                    self.temperature = temperature
                    self.calibration_available = True

        self._tf = tf
        nested = [layer for layer in self.model.layers if isinstance(layer, tf.keras.Model)]
        base = next((layer for layer in nested if "backbone" in layer.name.lower()), None)
        if base is None:
            base = next((layer for layer in nested if layer.name.lower() != "augmentation"), None)
        if base is not None:
            base_index = self.model.layers.index(base)
            conv = next((layer for layer in reversed(base.layers) if isinstance(layer, tf.keras.layers.Conv2D)), None)
            if conv is not None:
                self._cam_base = tf.keras.Model(base.input, [conv.output, base.output])
                self._cam_pre_layers = [
                    layer for layer in self.model.layers[1:base_index]
                    if not isinstance(layer, tf.keras.layers.InputLayer)
                ]
                self._cam_head = self.model.layers[base_index + 1:]

    @property
    def available(self) -> bool:
        return self.model is not None

    @property
    def explainability_available(self) -> bool:
        return self._cam_base is not None

    def _model_input(self, prepared) -> np.ndarray:
        return prepared.model_pixels if self.input_scale == "0_255" else prepared.model_input

    def predict(self, image_bytes: bytes) -> dict[str, float]:
        if self.model is None:
            raise RuntimeError("No classifier model is configured.")
        prepared = preprocess_image_bytes(image_bytes)
        prediction = np.asarray(self.model.predict(self._model_input(prepared), verbose=0))[0].astype(float)
        if prediction.shape != (len(self.labels),) or not np.isfinite(prediction).all():
            raise RuntimeError("Classifier output does not match its configured class mapping.")
        prediction = np.clip(prediction, 0.0, 1.0)
        total = float(prediction.sum())
        if total <= 0:
            raise RuntimeError("Classifier returned invalid scores.")
        prediction /= total
        return {self.labels[i]: round(float(prediction[i]), 7) for i in range(len(self.labels))}

    def calibrate(self, raw_scores: dict[str, float]) -> dict[str, float]:
        if not self.calibration_available:
            return dict(raw_scores)
        labels = list(self.labels.values())
        logits = np.log(np.clip([raw_scores[label] for label in labels], 1e-12, 1.0)) / self.temperature
        logits -= logits.max()
        scores = np.exp(logits)
        scores /= scores.sum()
        return {label: round(float(scores[i]), 7) for i, label in enumerate(labels)}

    def gradcam(self, image_bytes: bytes, class_code: str) -> bytes | None:
        if self.model is None or self._cam_base is None or class_code not in self.labels.values():
            return None
        import tensorflow as tf
        from PIL import Image
        prepared = preprocess_image_bytes(image_bytes)
        batch = tf.convert_to_tensor(self._model_input(prepared))
        class_index = next(index for index, name in self.labels.items() if name == class_code)
        with tf.GradientTape() as tape:
            backbone_input = batch
            for layer in self._cam_pre_layers:
                backbone_input = layer(backbone_input, training=False)
            conv, features = self._cam_base(backbone_input, training=False)
            output = features
            for layer in self._cam_head:
                output = layer(output, training=False)
            target = output[:, class_index]
        gradients = tape.gradient(target, conv)
        if gradients is None:
            return None
        weights = tf.reduce_mean(gradients, axis=(1, 2), keepdims=True)
        heat = tf.nn.relu(tf.reduce_sum(conv * weights, axis=-1))[0]
        maximum = tf.reduce_max(heat)
        heat = tf.where(maximum > 0, heat / maximum, heat)
        heat = np.asarray(tf.image.resize(heat[..., None], (224, 224))[..., 0])
        red = np.clip(1.5 - np.abs(4 * heat - 3), 0, 1)
        green = np.clip(1.5 - np.abs(4 * heat - 2), 0, 1)
        blue = np.clip(1.5 - np.abs(4 * heat - 1), 0, 1)
        color = (np.stack([red, green, blue], axis=-1) * 255).astype(np.uint8)
        with Image.open(BytesIO(prepared.image_bytes)) as base:
            original = np.asarray(base.convert("RGB"), dtype=np.float32)
        overlay = Image.fromarray(np.clip(original * 0.58 + color.astype(np.float32) * 0.42, 0, 255).astype(np.uint8), "RGB")
        output_bytes = BytesIO()
        overlay.save(output_bytes, format="PNG", optimize=True)
        return output_bytes.getvalue()


class SegmentationService:
    def __init__(self) -> None:
        default = Path(__file__).resolve().parents[2] / "models" / "localization" / "isic2016_tiny_unet.keras"
        self.path = Path(os.getenv("DERMAI_SEGMENTATION_MODEL_PATH", default))
        self.enabled = os.getenv("DERMAI_ENABLE_EXPERIMENTAL_SEGMENTATION", "false").lower() in {"1", "true", "yes"}
        self.model = None
        self.model_version: str | None = None
        if not self.enabled or not self.path.is_file():
            return
        try:
            from app.ml.lesion_localization import load_model
        except ImportError as exc:
            raise RuntimeError("Install backend/requirements-ml.txt to load segmentation.") from exc
        self.model = load_model(self.path)
        self.model_version = _file_digest(self.path)

    @property
    def available(self) -> bool:
        return self.model is not None

    def predict(self, image_bytes: bytes) -> tuple[bytes, float]:
        if self.model is None:
            raise RuntimeError("Experimental segmentation is not enabled.")
        with Image.open(BytesIO(image_bytes)) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
            resized = image.resize((224, 224), Image.Resampling.BILINEAR)
        batch = np.expand_dims(np.asarray(resized, dtype=np.float32) / 255.0, axis=0)
        probabilities = np.asarray(self.model.predict(batch, verbose=0))[0, ..., 0]
        mask = (probabilities >= 0.5).astype(np.uint8) * 255
        mask_image = Image.fromarray(mask, mode="L").resize(image.size, Image.Resampling.NEAREST)
        output = BytesIO()
        mask_image.save(output, format="PNG", optimize=True)
        return output.getvalue(), round(float(mask.mean() / 255.0), 6)


def _file_digest(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()[:16]
