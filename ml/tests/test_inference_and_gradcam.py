"""Tests for Predictor, GradCAM, triage mapping, and confidence calibration."""
import io
from pathlib import Path
import numpy as np
from PIL import Image
import pytest
import torch

from dermai_ml.calibration import compute_calibration_curve, TemperatureScaler
from dermai_ml.explainability import GradCAM
from dermai_ml.inference import Predictor, TRIAGE_TIERS, get_top_predictions
from dermai_ml.preprocessing import InvalidImageError


@pytest.fixture(scope="module")
def checkpoint_path():
    ckpt = Path(__file__).resolve().parents[2] / "runs" / "m1_mobilenetv3_class_weighted" / "best.pt"
    if not ckpt.exists():
        pytest.skip(f"Checkpoint {ckpt} not found")
    return ckpt


@pytest.fixture(scope="module")
def sample_image_bytes():
    """Create a synthetic RGB test image in JPEG format."""
    img = Image.new("RGB", (256, 256), color=(180, 120, 100))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_triage_tiers_coverage():
    """Verify all 6 PAD-UFES-20 disease classes have defined clinical triage tiers."""
    expected_classes = {"ACK", "BCC", "MEL", "NEV", "SCC", "SEK"}
    assert set(TRIAGE_TIERS.keys()) == expected_classes
    for cls_name, info in TRIAGE_TIERS.items():
        assert "tier" in info
        assert "urgency" in info
        assert "clinical_category" in info
        assert "recommended_action" in info
        if cls_name in {"MEL", "BCC", "SCC"}:
            assert info["tier"] == "High Priority"
        elif cls_name == "ACK":
            assert info["tier"] == "Moderate Priority"
        else:
            assert info["tier"] == "Low Priority"


def test_get_top_predictions():
    probs = torch.tensor([[0.05, 0.65, 0.02, 0.10, 0.15, 0.03]])
    classes = ["ACK", "BCC", "MEL", "NEV", "SCC", "SEK"]
    top3 = get_top_predictions(probs, classes, top_n=3)
    assert len(top3) == 3
    assert top3[0]["class_name"] == "BCC"
    assert top3[0]["score"] == 0.65
    assert top3[1]["class_name"] == "SCC"
    assert top3[1]["score"] == 0.15
    assert top3[2]["class_name"] == "NEV"
    assert top3[2]["score"] == 0.10


def test_predictor_predict_output(checkpoint_path, sample_image_bytes):
    predictor = Predictor(checkpoint_path)
    res = predictor.predict(sample_image_bytes, top_n=3)

    assert "predicted_class" in res
    assert res["predicted_class"] in predictor.classes
    assert "confidence" in res
    assert 0.0 <= res["confidence"] <= 1.0
    assert len(res["top_predictions"]) == 3
    assert len(res["all_probabilities"]) == 6
    assert abs(sum(res["all_probabilities"].values()) - 1.0) < 1e-2

    # Check triage info
    assert "risk_triage" in res
    assert res["risk_triage"]["tier"] in {"High Priority", "Moderate Priority", "Low Priority"}

    # Check metadata & timestamp
    assert "model" in res
    assert res["model"]["architecture"] == "mobilenet_v3_large"
    assert "inference_timestamp" in res
    assert "note" in res


def test_predictor_explain_gradcam(checkpoint_path, sample_image_bytes):
    predictor = Predictor(checkpoint_path)
    res = predictor.explain(sample_image_bytes)

    assert "prediction" in res
    assert "cam_map" in res
    assert "heatmap_rgb" in res
    assert "overlay_rgb" in res
    assert "composite_rgb" in res

    cam = res["cam_map"]
    assert isinstance(cam, np.ndarray)
    assert cam.ndim == 2
    assert 0.0 <= cam.min()
    assert cam.max() <= 1.0

    overlay = res["overlay_rgb"]
    assert overlay.shape == (224, 224, 3)
    assert overlay.dtype == np.uint8

    composite = res["composite_rgb"]
    assert composite.shape[1] == 224 * 3  # 3 panels horizontally


def test_predictor_rejects_invalid_input(checkpoint_path):
    predictor = Predictor(checkpoint_path)
    with pytest.raises(InvalidImageError):
        predictor.predict(b"not an image file content")


def test_calibration_curve_computation():
    confidences = np.array([0.95, 0.90, 0.85, 0.75, 0.60, 0.55, 0.40, 0.30])
    accuracies = np.array([1, 1, 1, 0, 1, 0, 0, 0])
    res = compute_calibration_curve(confidences, accuracies, n_bins=5)

    assert "ece" in res
    assert "mce" in res
    assert 0.0 <= res["ece"] <= 1.0
    assert 0.0 <= res["mce"] <= 1.0
    assert len(res["bin_accuracies"]) == 5
    assert len(res["bin_counts"]) == 5


def test_temperature_scaler():
    logits = np.array([
        [3.0, 1.0, 0.2],
        [0.5, 2.5, 0.1],
        [1.2, 0.8, 2.9],
        [2.1, 0.4, 0.3],
    ])
    labels = np.array([0, 1, 2, 0])
    scaler = TemperatureScaler()
    temp = scaler.fit(logits, labels)
    assert temp > 0.0
    scaled_probs = scaler.scale_probabilities(logits)
    assert np.allclose(scaled_probs.sum(axis=1), 1.0)
    # Argmax predictions must not change
    assert np.array_equal(scaled_probs.argmax(axis=1), logits.argmax(axis=1))
