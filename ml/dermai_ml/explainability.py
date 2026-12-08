"""Grad-CAM explainability for DermAI classification models.

Visualizes which image regions influence the model's prediction using Gradient-weighted
Class Activation Mapping (Grad-CAM) on the final convolutional layer.
NOTE: Grad-CAM shows where the classifier attended; it is an explainability tool,
NOT an autonomous lesion segmentation or clinical diagnosis.
"""
from typing import Optional, Tuple
import cv2
import numpy as np
from PIL import Image
import torch
import torch.nn.functional as F


def get_default_target_layer(model, model_name: str):
    """Return the final convolutional block for supported architectures."""
    if hasattr(model, "features") and len(model.features) > 0:
        return model.features[-1]
    raise ValueError(f"Unable to auto-detect target layer for model: {model_name}")


class GradCAM:
    """Computes Grad-CAM heatmaps for a PyTorch classification model."""

    def __init__(self, model: torch.nn.Module, target_layer: Optional[torch.nn.Module] = None):
        self.model = model
        self.model.eval()
        self.target_layer = target_layer if target_layer is not None else model.features[-1]
        
        self.activations: Optional[torch.Tensor] = None
        self.gradients: Optional[torch.Tensor] = None
        self._handles = []
        self._register_hooks()

    def _register_hooks(self):
        def forward_hook(module, inp, out):
            self.activations = out.detach()

        def backward_hook(module, grad_in, grad_out):
            self.gradients = grad_out[0].detach()

        self._handles.append(self.target_layer.register_forward_hook(forward_hook))
        self._handles.append(self.target_layer.register_full_backward_hook(backward_hook))

    def remove_hooks(self):
        for h in self._handles:
            h.remove()
        self._handles.clear()

    def generate_cam(
        self,
        input_tensor: torch.Tensor,
        target_class_idx: Optional[int] = None
    ) -> Tuple[np.ndarray, int, float]:
        """Generate normalized 2D Grad-CAM heatmap for the given input tensor.

        Args:
            input_tensor: (1, 3, H, W) normalized image tensor.
            target_class_idx: class index to explain. If None, uses top predicted class.

        Returns:
            Tuple of (cam_2d_float [0, 1], target_class_idx, probability)
        """
        self.model.zero_grad()
        logits = self.model(input_tensor)
        probabilities = F.softmax(logits, dim=1)

        if target_class_idx is None:
            target_class_idx = int(torch.argmax(logits, dim=1).item())

        score = float(probabilities[0, target_class_idx].item())
        target_logit = logits[0, target_class_idx]
        target_logit.backward(retain_graph=True)

        if self.gradients is None or self.activations is None:
            raise RuntimeError("Gradients or activations were not captured. Check target_layer registration.")

        # Global average pooling of gradients: alpha_k = (1/Z) * sum(dY/dA)
        alpha = torch.mean(self.gradients, dim=(2, 3), keepdim=True)
        # Weighted combination of forward activation maps
        cam = torch.sum(alpha * self.activations, dim=1, keepdim=True)
        # ReLU: keep only features that positively influence the target class
        cam = F.relu(cam)

        # Normalize to [0, 1]
        cam_min, cam_max = cam.min(), cam.max()
        if cam_max > cam_min:
            cam = (cam - cam_min) / (cam_max - cam_min + 1e-8)
        else:
            cam = torch.zeros_like(cam)

        cam_np = cam.squeeze().cpu().numpy()
        return cam_np, target_class_idx, score

    @staticmethod
    def overlay_heatmap(
        original_image_rgb: np.ndarray,
        cam_map: np.ndarray,
        alpha: float = 0.6,
        colormap: int = cv2.COLORMAP_JET
    ) -> Tuple[np.ndarray, np.ndarray]:
        """Resize CAM to image dimensions, apply colormap, and blend with original image.

        Args:
            original_image_rgb: uint8 array (H, W, 3) in RGB order.
            cam_map: 2D float array [0, 1] (h, w).
            alpha: weight of original image in blending (0 to 1).
            colormap: OpenCV colormap (default cv2.COLORMAP_JET).

        Returns:
            (heatmap_rgb, blended_overlay_rgb) both uint8 arrays (H, W, 3) in RGB order.
        """
        orig_h, orig_w = original_image_rgb.shape[:2]
        cam_resized = cv2.resize(cam_map, (orig_w, orig_h), interpolation=cv2.INTER_LINEAR)
        cam_uint8 = np.uint8(np.clip(cam_resized * 255.0, 0, 255))

        # applyColorMap outputs BGR
        heatmap_bgr = cv2.applyColorMap(cam_uint8, colormap)
        heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)

        overlay_rgb = cv2.addWeighted(
            original_image_rgb, alpha,
            heatmap_rgb, 1.0 - alpha,
            0
        )
        return heatmap_rgb, overlay_rgb

    @staticmethod
    def create_side_by_side(
        original_rgb: np.ndarray,
        heatmap_rgb: np.ndarray,
        overlay_rgb: np.ndarray,
        title: str = "",
        subtitle: str = ""
    ) -> np.ndarray:
        """Create a 3-panel horizontal composite: Original | Heatmap | Overlay."""
        h, w = original_rgb.shape[:2]
        
        # Header banner height
        header_h = 60 if (title or subtitle) else 0
        panel_w = w
        composite = np.full((h + header_h, panel_w * 3, 3), 255, dtype=np.uint8)

        # Place panels
        composite[header_h:header_h + h, 0:panel_w] = original_rgb
        composite[header_h:header_h + h, panel_w:panel_w * 2] = heatmap_rgb
        composite[header_h:header_h + h, panel_w * 2:panel_w * 3] = overlay_rgb

        # Labels on panels
        labels = ["Original Image", "Grad-CAM Heatmap", "Blended Overlay"]
        for idx, text in enumerate(labels):
            x_pos = idx * panel_w + 12
            cv2.putText(composite, text, (x_pos, header_h + 26),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 255), 3, cv2.LINE_AA)
            cv2.putText(composite, text, (x_pos, header_h + 26),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.65, (10, 10, 10), 1, cv2.LINE_AA)

        if header_h > 0:
            if title:
                cv2.putText(composite, title, (16, 26),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.75, (20, 20, 20), 2, cv2.LINE_AA)
            if subtitle:
                cv2.putText(composite, subtitle, (16, 50),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.52, (80, 80, 80), 1, cv2.LINE_AA)

        return composite
