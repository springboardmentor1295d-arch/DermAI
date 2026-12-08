"""AI inference and explainability service for DermAI backend."""
import logging
from pathlib import Path
import sys
from typing import Optional, Tuple

import cv2

from .errors import AppError

log = logging.getLogger("dermai")

# Ensure ml package is on sys.path
_ML_DIR = Path(__file__).resolve().parents[2] / "ml"
if str(_ML_DIR) not in sys.path:
    sys.path.insert(0, str(_ML_DIR))


class InferenceService:
    def __init__(self, checkpoint_path: Path):
        self.checkpoint_path = Path(checkpoint_path)
        self._predictor = None

    @property
    def predictor(self):
        if self._predictor is None:
            if not self.checkpoint_path.exists():
                log.error("Model checkpoint not found at: %s", self.checkpoint_path)
                raise AppError(503, "model_unavailable", "AI model checkpoint is not available on this server.")
            try:
                from dermai_ml.inference import Predictor
                log.info("Loading DermAI model from %s", self.checkpoint_path)
                self._predictor = Predictor(self.checkpoint_path)
                log.info("Loaded model version: %s", self._predictor.model_version)
            except Exception as exc:
                log.exception("Failed to load model from checkpoint")
                raise AppError(500, "model_load_failure", f"Failed to initialize model: {exc}") from exc
        return self._predictor

    def analyze(self, image_bytes: bytes, top_n: int = 3) -> Tuple[dict, Optional[bytes]]:
        """Run real inference and Grad-CAM explainability on image bytes.

        Returns:
            Tuple of (prediction_dict, heatmap_overlay_png_bytes)
        """
        try:
            explanation = self.predictor.explain(image_bytes, top_n=top_n)
            pred = explanation["prediction"]

            # Encode overlay_rgb to PNG
            overlay_rgb = explanation["overlay_rgb"]
            overlay_bgr = cv2.cvtColor(overlay_rgb, cv2.COLOR_RGB2BGR)
            success, encoded_png = cv2.imencode(".png", overlay_bgr)
            heatmap_bytes = encoded_png.tobytes() if success else None

            return pred, heatmap_bytes
        except AppError:
            raise
        except Exception as exc:
            from dermai_ml.preprocessing import InvalidImageError
            if isinstance(exc, InvalidImageError):
                raise AppError(422, "invalid_image", exc.message) from exc
            log.exception("Inference failed for image")
            raise AppError(500, "inference_failed", "Deep learning inference failed to process this image.") from exc
