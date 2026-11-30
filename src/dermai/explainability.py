
"""Grad-CAM explainability for DermAI EfficientNet-B0 predictions."""

from pathlib import Path
from threading import Lock

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image, ImageOps

from dermai.dataset import CLASS_NAMES
from dermai.prediction import _get_model, _transform


_gradcam_lock = Lock()


def generate_gradcam(image_path: Path):
    """Generate a Grad-CAM overlay for the model's predicted class."""

    activations = {}
    gradients = {}

    try:
        with Image.open(image_path) as source:
            original = ImageOps.exif_transpose(source).convert("RGB")

        input_tensor = _transform(original).unsqueeze(0)
        model = _get_model()

        target_layer = model.features[-1]

        def capture_activation(module, inputs, output):
            activations["value"] = output
            output.register_hook(
                lambda grad: gradients.update({"value": grad})
            )

        with _gradcam_lock:
            handle = target_layer.register_forward_hook(
                capture_activation
            )

            try:
                model.zero_grad(set_to_none=True)

                with torch.enable_grad():
                    logits = model(input_tensor)
                    predicted_index = int(logits.argmax(dim=1).item())
                    logits[0, predicted_index].backward()

                feature_maps = activations["value"]
                feature_gradients = gradients["value"]

                weights = feature_gradients.mean(
                    dim=(2, 3), keepdim=True
                )

                cam = torch.sum(
                    weights * feature_maps, dim=1
                )

                cam = F.relu(cam)

                cam = F.interpolate(
                    cam.unsqueeze(1),
                    size=(original.height, original.width),
                    mode="bilinear",
                    align_corners=False,
                )[0, 0]

                cam = cam.detach().cpu().numpy()

            finally:
                handle.remove()
                model.zero_grad(set_to_none=True)

        # Normalize the heatmap.
        cam -= cam.min()
        maximum = cam.max()

        if maximum > 0:
            cam /= maximum

        # Create a simple red-yellow heatmap.
        red = np.clip(cam * 2.0, 0, 1)
        green = np.clip((cam - 0.25) * 2.0, 0, 1)
        blue = np.zeros_like(cam)

        heatmap = np.stack(
            [red, green, blue], axis=-1
        )

        heatmap_image = Image.fromarray(
            (heatmap * 255).astype(np.uint8)
        )

        # Blend the heatmap with the original image.
        overlay = Image.blend(
            original,
            heatmap_image,
            alpha=0.40,
        )

        return {
            "image": overlay,
            "predicted_class": CLASS_NAMES[predicted_index],
            "explanation": (
                "Grad-CAM highlights image regions that influenced "
                "the model's predicted class. It is not a clinical "
                "lesion boundary or diagnostic confirmation."
            ),
        }

    except (OSError, ValueError, RuntimeError) as exc:
        raise ValueError(
            "Unable to generate the Grad-CAM explanation."
        ) from exc
