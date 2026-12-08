"""Tests for AI inference, Grad-CAM heatmap generation, and prediction history API."""
import uuid
import pytest
from tests.conftest import create_case, make_image, upload


def test_analyze_image_end_to_end(client, alice):
    # 1. Create a case
    case_id = create_case(client, alice)

    # 2. Upload a valid skin photo
    image_bytes = make_image(size=(300, 300))
    up_res = upload(client, alice, case_id, image_bytes)
    assert up_res.status_code == 201
    image_id = up_res.json()["image"]["image_id"]

    # 3. Request AI analysis
    analyze_res = client.post(
        f"/api/v1/cases/{case_id}/images/{image_id}/analyze?top_n=3",
        headers=alice
    )
    assert analyze_res.status_code == 200
    data = analyze_res.json()

    assert data["case_id"] == case_id
    assert data["case_status"] == "completed"
    assert data["image_id"] == image_id

    # Check prediction payload
    pred = data["prediction"]
    assert "prediction_id" in pred
    assert pred["image_id"] == image_id
    assert pred["predicted_class"] in {"ACK", "BCC", "MEL", "NEV", "SCC", "SEK"}
    assert 0.0 <= pred["confidence"] <= 1.0

    # Top-3 predictions
    top_n = pred["top_predictions"]
    assert len(top_n) == 3
    assert all("class_name" in p and "score" in p for p in top_n)

    # Clinical risk triage
    assert "risk_triage" in pred
    triage = pred["risk_triage"]
    assert triage["tier"] in {"High Priority", "Moderate Priority", "Low Priority"}
    assert "recommended_action" in triage

    # Model metadata
    assert "model" in pred
    assert pred["model"]["architecture"] == "mobilenet_v3_large"

    # Heatmap URL
    assert data["heatmap_url"] == f"/api/v1/cases/{case_id}/images/{image_id}/heatmap"
    assert pred["has_heatmap"] is True

    # 4. Fetch Grad-CAM heatmap image
    hm_res = client.get(data["heatmap_url"], headers=alice)
    assert hm_res.status_code == 200
    assert hm_res.headers["content-type"] == "image/png"
    assert hm_res.content.startswith(b"\x89PNG\r\n\x1a\n")

    # 5. Fetch prediction history for the case
    hist_res = client.get(f"/api/v1/cases/{case_id}/predictions", headers=alice)
    assert hist_res.status_code == 200
    hist = hist_res.json()
    assert len(hist) >= 1
    assert hist[0]["prediction_id"] == pred["prediction_id"]
    assert hist[0]["predicted_class"] == pred["predicted_class"]


def test_analyze_respects_case_ownership(client, alice, bob):
    alice_case = create_case(client, alice)
    image_bytes = make_image(size=(300, 300))
    up_res = upload(client, alice, alice_case, image_bytes)
    image_id = up_res.json()["image"]["image_id"]

    # Bob attempts to analyze Alice's image -> 404 (pretend non-existent)
    bob_res = client.post(
        f"/api/v1/cases/{alice_case}/images/{image_id}/analyze",
        headers=bob
    )
    assert bob_res.status_code == 404

    # Bob attempts to view history -> 404
    bob_hist = client.get(f"/api/v1/cases/{alice_case}/predictions", headers=bob)
    assert bob_hist.status_code == 404


def test_analyze_nonexistent_image(client, alice):
    case_id = create_case(client, alice)
    random_img_id = str(uuid.uuid4())
    res = client.post(
        f"/api/v1/cases/{case_id}/images/{random_img_id}/analyze",
        headers=alice
    )
    assert res.status_code == 404


def test_unauthenticated_requests_rejected(client):
    random_id = str(uuid.uuid4())
    res = client.post(f"/api/v1/cases/{random_id}/images/{random_id}/analyze")
    assert res.status_code == 401
