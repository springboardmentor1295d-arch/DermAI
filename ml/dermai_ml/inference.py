"""Use a saved checkpoint outside the training script: load it, preprocess a new image exactly as in
training, and return the model's real output. Invalid input raises InvalidImageError, never a made-up prediction."""
from datetime import datetime, timezone
import hashlib
from pathlib import Path
from typing import Optional, Union, Dict, Any, List

import numpy as np
from PIL import Image
import torch
import torch.nn.functional as F

from . import preprocessing as prep
from .data import make_eval_transform
from .explainability import GradCAM
from .modeling import load_checkpoint

# Option A: Clinical screening triage tiers based on oncological priority
TRIAGE_TIERS: Dict[str, Dict[str, str]] = {
    "MEL": {
        "tier": "High Priority",
        "urgency": "high",
        "clinical_category": "Malignant Melanoma",
        "recommended_action": "Urgent dermatological assessment and excisional biopsy evaluation recommended.",
    },
    "BCC": {
        "tier": "High Priority",
        "urgency": "high",
        "clinical_category": "Basal Cell Carcinoma (Malignant)",
        "recommended_action": "Dermatology referral for histological confirmation and surgical excision / treatment.",
    },
    "SCC": {
        "tier": "High Priority",
        "urgency": "high",
        "clinical_category": "Squamous Cell Carcinoma (Malignant)",
        "recommended_action": "Prompt clinical consultation and biopsy; risk of localized tissue invasion.",
    },
    "ACK": {
        "tier": "Moderate Priority",
        "urgency": "moderate",
        "clinical_category": "Actinic Keratosis (Pre-cancerous)",
        "recommended_action": "Clinical evaluation for topical therapy or cryotherapy to prevent potential malignant transformation.",
    },
    "NEV": {
        "tier": "Low Priority",
        "urgency": "low",
        "clinical_category": "Melanocytic Nevus (Benign)",
        "recommended_action": "Routine observation. Monitor for ABCDE changes (Asymmetry, Border, Color, Diameter, Evolution).",
    },
    "SEK": {
        "tier": "Low Priority",
        "urgency": "low",
        "clinical_category": "Seborrheic Keratosis (Benign)",
        "recommended_action": "Benign epidermal growth. Routine reassurance; clinical review only if symptomatic or irritated.",
    },
}


def get_top_predictions(
    probabilities: torch.Tensor,
    class_names: List[str],
    top_n: int = 3
) -> List[Dict[str, Any]]:
    """Return top N predicted classes with confidence scores."""
    k = min(top_n, len(class_names))
    top_probs, top_indices = torch.topk(probabilities, k=k, dim=1)
    results = []
    for prob, idx in zip(top_probs[0], top_indices[0]):
        results.append({
            "class_name": class_names[idx.item()],
            "score": round(prob.item(), 4)
        })
    return results


class Predictor:
    def __init__(self, checkpoint_path, device="cpu"):
        self.checkpoint_path = Path(checkpoint_path)
        self.device = torch.device(device)
        self.model, self.ckpt = load_checkpoint(self.checkpoint_path, self.device)
        self.classes = list(self.ckpt["classes"])
        self.transform = make_eval_transform(self.ckpt["mean"], self.ckpt["std"])  # identical to training
        digest = hashlib.sha256(self.checkpoint_path.read_bytes()).hexdigest()[:12]
        self.model_version = f"{self.ckpt['config']['run_name']}@{digest}"
        self._gradcam: Optional[GradCAM] = None

    def predict(
        self,
        source: Union[bytes, str, Path, Image.Image],
        top_n: int = 3,
        temperature: float = 1.0
    ) -> Dict[str, Any]:
        """`source`: bytes, file path, or PIL Image.
        Returns predicted class, confidence, top_predictions, all probabilities, and triage priority.
        """
        pil_image = prep.validate_input_image(source, size=self.ckpt["image_size"])
        tensor = self.transform(pil_image).unsqueeze(0).to(self.device)

        with torch.no_grad():
            logits = self.model(tensor)
            if temperature != 1.0 and temperature > 0:
                scaled_logits = logits / temperature
            else:
                scaled_logits = logits
            probabilities = F.softmax(scaled_logits, dim=1)
            probs_list = probabilities[0].cpu().tolist()

        best_idx = int(torch.argmax(probabilities, dim=1).item())
        predicted_class = self.classes[best_idx]
        confidence = round(probs_list[best_idx], 4)

        all_probs = {c: round(p, 4) for c, p in zip(self.classes, probs_list)}
        top_preds = get_top_predictions(probabilities, self.classes, top_n=top_n)

        # Lookup clinical triage information
        triage = TRIAGE_TIERS.get(predicted_class, {
            "tier": "Requires Clinical Review",
            "urgency": "unknown",
            "clinical_category": "Unclassified lesion",
            "recommended_action": "Professional in-person dermatological evaluation required."
        })

        timestamp = datetime.now(timezone.utc).isoformat()

        return {
            "predicted_class": predicted_class,
            "confidence": confidence,
            "top_predictions": top_preds,
            "probabilities": all_probs,  # backward compatibility
            "all_probabilities": all_probs,
            "risk_triage": triage,
            "model": {
                "architecture": self.ckpt["model_name"],
                "version": self.model_version,
                "trained_for_epochs_best": self.ckpt.get("best_epoch", "unknown"),
            },
            "inference_timestamp": timestamp,
            "note": "AI preliminary decision-support output. Model scores are not calibrated probabilities and do not constitute an autonomous medical diagnosis.",
        }

    def explain(
        self,
        source: Union[bytes, str, Path, Image.Image],
        target_class_idx: Optional[int] = None,
        alpha: float = 0.6,
        top_n: int = 3
    ) -> Dict[str, Any]:
        """Compute prediction and generate Grad-CAM visualizations.

        Returns:
            Dict containing the prediction result alongside:
            - 'cam_map': 2D float ndarray [0, 1]
            - 'heatmap_rgb': uint8 ndarray (H, W, 3)
            - 'overlay_rgb': uint8 ndarray (H, W, 3)
            - 'composite_rgb': uint8 ndarray (H + header, 3W, 3)
            - 'original_rgb': uint8 ndarray (H, W, 3)
        """
        pil_image = prep.validate_input_image(source, size=self.ckpt["image_size"])
        tensor = self.transform(pil_image).unsqueeze(0).to(self.device)

        if self._gradcam is None:
            self._gradcam = GradCAM(self.model)

        cam_map, cls_idx, score = self._gradcam.generate_cam(tensor, target_class_idx=target_class_idx)

        # Predict full structured output with requested top_n
        prediction_result = self.predict(source, top_n=top_n)

        # Convert original image to uint8 RGB array
        orig_rgb = np.array(pil_image.convert("RGB"))
        heatmap_rgb, overlay_rgb = self._gradcam.overlay_heatmap(orig_rgb, cam_map, alpha=alpha)

        pred_name = self.classes[cls_idx]
        title = f"DermAI Grad-CAM: {pred_name} (Score: {score:.1%})"
        subtitle = f"Triage: {prediction_result['risk_triage']['tier']} | Model: {self.ckpt['model_name']}"

        composite = self._gradcam.create_side_by_side(
            orig_rgb, heatmap_rgb, overlay_rgb,
            title=title, subtitle=subtitle
        )

        return {
            "prediction": prediction_result,
            "cam_map": cam_map,
            "heatmap_rgb": heatmap_rgb,
            "overlay_rgb": overlay_rgb,
            "composite_rgb": composite,
            "original_rgb": orig_rgb,
        }
