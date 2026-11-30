"""Grad-CAM visual explainability for DermAI skin lesion classification.

Produces class-activation heatmaps and alpha-blended overlays highlighting
the image regions that most strongly influenced the neural network prediction.
"""

from __future__ import annotations

from pathlib import Path
from typing import Tuple

import cv2
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image, ImageOps
from torchvision import transforms

from src.preprocessing import IMAGENET_MEAN, IMAGENET_STD, IMAGE_SIZE


class GradCAM:
    """Computes Grad-CAM visualizations for convolutional neural networks."""

    def __init__(self, model: torch.nn.Module, target_layer: torch.nn.Module):
        self.model = model
        self.target_layer = target_layer
        self.gradients: torch.Tensor | None = None
        self.activations: torch.Tensor | None = None

        # Register forward and backward hooks
        self._hook_handles = [
            self.target_layer.register_forward_hook(self._save_activation),
            self.target_layer.register_full_backward_hook(self._save_gradient),
        ]

    def _save_activation(self, module, input, output):
        self.activations = output.detach()

    def _save_gradient(self, module, grad_input, grad_output):
        self.gradients = grad_output[0].detach()

    def generate(
        self,
        input_tensor: torch.Tensor,
        target_class: int | None = None,
    ) -> np.ndarray:
        """Generate a 2D normalized Grad-CAM activation map (values 0..1)."""
        self.model.eval()
        self.model.zero_grad()

        # Forward pass
        input_tensor.requires_grad_(True)
        logits = self.model(input_tensor)

        if target_class is None:
            target_class = int(logits.argmax(dim=1).item())

        # Backward pass on the specific class score
        score = logits[0, target_class]
        score.backward(retain_graph=False)

        if self.gradients is None or self.activations is None:
            raise RuntimeError("Failed to capture feature gradients or activations for Grad-CAM.")

        # Global average pooling of gradients
        # gradients shape: [1, C, H, W]
        weights = torch.mean(self.gradients, dim=(2, 3), keepdim=True)  # [1, C, 1, 1]

        # Weighted combination of forward activation maps
        cam = torch.sum(weights * self.activations, dim=1, keepdim=True)  # [1, 1, H, W]

        # ReLU to keep only positive influence
        cam = F.relu(cam)

        # Upsample to match model input resolution (224x224)
        cam = F.interpolate(cam, size=(IMAGE_SIZE, IMAGE_SIZE), mode="bilinear", align_corners=False)
        cam = cam.squeeze().cpu().numpy()

        # Normalize to [0, 1]
        cam_min, cam_max = cam.min(), cam.max()
        if cam_max - cam_min > 1e-8:
            cam = (cam - cam_min) / (cam_max - cam_min)
        else:
            cam = np.zeros_like(cam)

        return cam

    def remove_hooks(self):
        for handle in self._hook_handles:
            handle.remove()


def generate_gradcam_images(
    model: torch.nn.Module,
    model_name: str,
    original_pil_image: Image.Image,
    target_class_idx: int | None = None,
    device: torch.device | None = None,
) -> Tuple[Image.Image, Image.Image, np.ndarray]:
    """Generate Grad-CAM heatmap and blended overlay images.

    Returns:
        (heatmap_pil, overlay_pil, raw_cam_2d_array)
    """
    device = device or torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = model.to(device)

    # Determine target layer based on model architecture
    if hasattr(model, "features"):
        target_layer = model.features[-1]
    else:
        raise ValueError(f"Unknown target layer structure for model {model_name}")

    gradcam = GradCAM(model, target_layer)

    # Prepare standard input tensor
    rgb_image = ImageOps.exif_transpose(original_pil_image).convert("RGB")
    orig_w, orig_h = rgb_image.size

    transform = transforms.Compose([
        transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
        transforms.ToTensor(),
        transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
    ])
    input_tensor = transform(rgb_image).unsqueeze(0).to(device)

    try:
        cam_2d = gradcam.generate(input_tensor, target_class=target_class_idx)
    finally:
        gradcam.remove_hooks()

    # Resize CAM to match original image dimensions
    cam_resized = cv2.resize(cam_2d, (orig_w, orig_h), interpolation=cv2.INTER_LINEAR)
    heatmap_uint8 = np.uint8(255 * cam_resized)

    # Apply COLORMAP_JET
    heatmap_bgr = cv2.applyColorMap(heatmap_uint8, cv2.COLORMAP_JET)
    heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)

    # Blend with original image (0.6 original + 0.4 heatmap, as in assignment specification)
    orig_np = np.array(rgb_image)
    overlay_rgb = cv2.addWeighted(orig_np, 0.6, heatmap_rgb, 0.4, 0)

    heatmap_pil = Image.fromarray(heatmap_rgb)
    overlay_pil = Image.fromarray(overlay_rgb)

    return heatmap_pil, overlay_pil, cam_resized
