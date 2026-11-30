"""Lazy model loading and inference for uploaded DermAI images."""

from pathlib import Path
from threading import Lock

import torch
from PIL import Image, ImageOps
from torchvision import transforms

from dermai.dataset import CLASS_NAMES, IMAGENET_MEAN, IMAGENET_STD
from dermai.model import build_model


MODEL_NAME = "EfficientNet-B0"
ARCHITECTURE = "efficientnet_b0"
PROJECT_ROOT = Path(__file__).resolve().parents[2]
CHECKPOINT_PATH = PROJECT_ROOT / "reports" / "model" / "efficientnet_b0_best.pt"

_model = None
_model_lock = Lock()
_transform = transforms.Compose(
    [
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
    ]
)


def _get_model():
    global _model
    if _model is not None:
        return _model
    with _model_lock:
        if _model is None:
            if not CHECKPOINT_PATH.is_file():
                raise FileNotFoundError(
                    f"Prediction checkpoint not found: {CHECKPOINT_PATH}"
                )
            checkpoint = torch.load(
                CHECKPOINT_PATH,
                map_location="cpu",
                weights_only=False,
            )
            if checkpoint.get("class_names") != CLASS_NAMES:
                raise ValueError("Prediction checkpoint class order is invalid.")
            model = build_model(ARCHITECTURE, pretrained=False)
            model.load_state_dict(checkpoint["model_state_dict"])
            model.eval()
            _model = model
    return _model


def predict_image(image_path: Path):
    try:
        with Image.open(image_path) as image:
            image = ImageOps.exif_transpose(image).convert("RGB")
            tensor = _transform(image).unsqueeze(0)
    except (OSError, ValueError) as exc:
        raise ValueError("Unable to prepare image for prediction.") from exc

    model = _get_model()
    with torch.inference_mode():
        probabilities = torch.softmax(model(tensor), dim=1)[0]
    confidence, index = torch.max(probabilities, dim=0)
    return {
        "model_name": MODEL_NAME,
        "predicted_class": CLASS_NAMES[index.item()],
        "confidence": round(float(confidence.item()), 6),
        "probabilities": {
            class_name: round(float(probability.item()), 6)
            for class_name, probability in zip(CLASS_NAMES, probabilities)
        },
    }
