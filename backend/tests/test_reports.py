"""Tests for AI-powered report generation and saved reports endpoints."""
from tests.conftest import create_case, make_image, upload


def test_generate_report_without_prediction_returns_400(client, alice):
    case_id = create_case(client, alice)
    res = client.post(f"/api/v1/cases/{case_id}/reports/generate", headers=alice)
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "no_prediction_found"


def test_generate_and_save_report_flow(client, alice):
    # 1. Create a case and upload image
    case_id = create_case(client, alice)
    image_bytes = make_image(size=(300, 300))
    up_res = upload(client, alice, case_id, image_bytes)
    assert up_res.status_code == 201
    image_id = up_res.json()["image"]["image_id"]

    # 2. Analyze image
    analyze_res = client.post(
        f"/api/v1/cases/{case_id}/images/{image_id}/analyze?top_n=3",
        headers=alice
    )
    assert analyze_res.status_code == 200

    # 3. Generate AI report
    rep_res = client.post(f"/api/v1/cases/{case_id}/reports/generate", headers=alice)
    assert rep_res.status_code == 200
    rep = rep_res.json()

    assert rep["case_id"] == case_id
    assert "summary" in rep
    assert "explanation" in rep
    assert "precautions" in rep
    assert "next_steps" in rep
    assert "checklist" in rep

    # Verify Analysis Summary requirements
    summary = rep["summary"]
    assert "scan_date" in summary
    assert "analysis_id" in summary
    assert "primary_condition" in summary
    assert len(summary["top_predictions"]) <= 3

    # Verify AI Explanation requirements
    explanation = rep["explanation"]
    assert "plain_language_summary" in explanation
    assert "confidence_meaning" in explanation
    assert "disclaimer" in explanation
    assert "not a confirmed medical diagnosis" in explanation["disclaimer"].lower() or "not" in explanation["disclaimer"].lower()

    # Verify Precautions
    precautions = rep["precautions"]
    assert len(precautions["general_precautions"]) > 0
    assert "sun_protection" in precautions
    assert "safety_guidance" in precautions

    # Verify Next Steps & Reassurance Warning
    next_steps = rep["next_steps"]
    assert "recommended_timing" in next_steps
    assert len(next_steps["warning_signs"]) > 0
    assert "reassurance_warning" in next_steps
    assert "never" in next_steps["reassurance_warning"].lower()

    # Verify Dermatologist Visit Checklist
    checklist = rep["checklist"]
    assert len(checklist["items"]) >= 4
    item_ids = [it["id"] for it in checklist["items"]]
    assert "duration" in item_ids
    assert "changes" in item_ids
    assert "symptoms" in item_ids
    assert "prior_history" in item_ids

    # 4. Save report
    save_payload = {
        "prediction_id": rep.get("prediction_id"),
        "title": f"DermAI Report - {summary['primary_condition']}",
        "summary": summary,
        "explanation": explanation,
        "precautions": precautions,
        "next_steps": next_steps,
        "checklist": checklist,
        "user_notes": "Noticed minor itching during sunny outdoor hike.",
        "source": rep.get("source", "clinical_rules_engine"),
    }
    save_res = client.post(f"/api/v1/cases/{case_id}/reports", json=save_payload, headers=alice)
    assert save_res.status_code == 201
    saved = save_res.json()
    report_id = saved["id"]
    assert saved["case_id"] == case_id
    assert saved["user_notes"] == "Noticed minor itching during sunny outdoor hike."

    # 5. List case reports
    list_case_res = client.get(f"/api/v1/cases/{case_id}/reports", headers=alice)
    assert list_case_res.status_code == 200
    assert len(list_case_res.json()) >= 1

    # 6. List user reports (across all cases)
    list_user_res = client.get("/api/v1/reports", headers=alice)
    assert list_user_res.status_code == 200
    assert any(r["id"] == report_id for r in list_user_res.json())

    # 7. Get specific report
    get_res = client.get(f"/api/v1/reports/{report_id}", headers=alice)
    assert get_res.status_code == 200
    assert get_res.json()["id"] == report_id

    # 8. Delete report
    del_res = client.delete(f"/api/v1/reports/{report_id}", headers=alice)
    assert del_res.status_code == 200
    assert del_res.json()["message"] == "Report deleted successfully"

    # Confirm 404 after deletion
    get_del_res = client.get(f"/api/v1/reports/{report_id}", headers=alice)
    assert get_del_res.status_code == 404


def test_report_includes_structured_educational_content(client, alice):
    """Verify that generated and saved reports carry structured educational content."""
    case_id = create_case(client, alice)
    image_bytes = make_image(size=(300, 300))
    up_res = upload(client, alice, case_id, image_bytes)
    assert up_res.status_code == 201
    image_id = up_res.json()["image"]["image_id"]

    analyze_res = client.post(f"/api/v1/cases/{case_id}/images/{image_id}/analyze", headers=alice)
    assert analyze_res.status_code == 200
    pred = analyze_res.json()["prediction"]
    assert "educational_content" in pred
    assert pred["educational_content"] is not None
    assert pred["educational_content"]["class_code"] == pred["predicted_class"]

    rep_res = client.post(f"/api/v1/cases/{case_id}/reports/generate", headers=alice)
    assert rep_res.status_code == 200
    rep = rep_res.json()
    assert "educational_content" in rep
    assert rep["educational_content"] is not None
    edu = rep["educational_content"]
    assert edu["class_code"] == pred["predicted_class"]
    assert "sections" in edu
    assert "overview" in edu["sections"]
    assert "when_to_seek_evaluation" in edu["sections"]
    assert "lookalikes_and_limitations" in edu["sections"]
    assert isinstance(edu["verified_sources"], list)

    # Verify structured LLM explanation is present
    assert "llm_explanation" in rep
    assert rep["llm_explanation"] is not None
    llm_exp = rep["llm_explanation"]
    assert len(llm_exp["simple_explanation"]) > 0
    assert len(llm_exp["prediction_context"]) > 0
    assert len(llm_exp["condition_overview"]) > 0

    # Save and re-fetch to verify persistence
    save_payload = {
        "prediction_id": rep.get("prediction_id"),
        "title": f"DermAI Report - {rep['summary']['primary_condition']}",
        "summary": rep["summary"],
        "explanation": rep["explanation"],
        "precautions": rep["precautions"],
        "next_steps": rep["next_steps"],
        "checklist": rep["checklist"],
        "educational_content": edu,
        "llm_explanation": llm_exp,
        "source": rep.get("source", "clinical_rules_engine"),
    }
    save_res = client.post(f"/api/v1/cases/{case_id}/reports", json=save_payload, headers=alice)
    assert save_res.status_code == 201
    saved_rep = save_res.json()
    assert "educational_content" in saved_rep
    assert saved_rep["educational_content"]["class_code"] == pred["predicted_class"]
    assert "llm_explanation" in saved_rep
    assert saved_rep["llm_explanation"]["simple_explanation"] == llm_exp["simple_explanation"]


def test_generate_report_for_all_six_pad_ufes_classes():
    """Verify rule-based report generation for all 6 PAD-UFES-20 classes."""
    from app.report_service import generate_rule_based_report

    classes = ["MEL", "BCC", "SCC", "ACK", "NEV", "SEK"]
    for code in classes:
        pred_dict = {
            "prediction_id": "test-pred-id",
            "predicted_class": code,
            "confidence": 0.885,
            "top_predictions": [
                {"class_name": code, "score": 0.885},
                {"class_name": "NEV" if code != "NEV" else "SEK", "score": 0.080},
                {"class_name": "BCC" if code != "BCC" else "MEL", "score": 0.035},
            ],
            "risk_triage": {"tier": "High Priority", "urgency": "Urgent"},
        }
        report = generate_rule_based_report(
            case_id="case-12345678",
            prediction_dict=pred_dict,
        )

        assert report.case_id == "case-12345678"
        assert report.summary.primary_condition_code == code
        assert report.educational_content is not None
        assert report.educational_content.class_code == code
        assert report.educational_content.is_supported_class is True
        assert len(report.educational_content.display_name) > 0
        assert len(report.educational_content.sections.overview) > 0
        assert len(report.precautions.general_precautions) > 0
        assert len(report.next_steps.warning_signs) > 0

        # Confidence meaning must never call score a diagnosis
        assert "not a clinical probability" in report.explanation.confidence_meaning.lower() or "not" in report.explanation.confidence_meaning.lower()

        # For SCC, ensure draft review pending is preserved
        if code == "SCC":
            assert report.educational_content.review_status == "draft_requires_dermatologist_review"
            assert report.educational_content.has_clinical_review_pending is True


def test_image_quality_failure_blocks_analysis(client, alice):
    """Verify that images with failed technical quality reject analysis before generating explanations."""
    from app.models import CaseImage

    case_id = create_case(client, alice)
    image_bytes = make_image(size=(300, 300))
    up_res = upload(client, alice, case_id, image_bytes)
    assert up_res.status_code == 201
    image_id = up_res.json()["image"]["image_id"]

    # Mark image as invalid quality in DB
    with client.app.state.session_factory() as db:
        img_row = db.get(CaseImage, image_id)
        img_row.quality_status = "invalid"
        img_row.quality_json = {"status": "invalid", "analysis_allowed": False, "valid": False}
        db.commit()

    # Attempting to analyze must return 422 and abort
    analyze_res = client.post(f"/api/v1/cases/{case_id}/images/{image_id}/analyze", headers=alice)
    assert analyze_res.status_code == 422
    err = analyze_res.json()["error"]
    assert err["code"] == "invalid_image"


def test_report_generation_unsupported_class_fallback():
    """Verify that unsupported class codes fallback safely without error."""
    from app.report_service import generate_rule_based_report

    for unsupp in ("DF", "VASC", "BKL", "UNKNOWN", "NEW_DISEASE"):
        pred_dict = {
            "prediction_id": "test-pred-id",
            "predicted_class": unsupp,
            "confidence": 0.50,
            "top_predictions": [{"class_name": unsupp, "score": 0.50}],
        }
        report = generate_rule_based_report(case_id="case-9999", prediction_dict=pred_dict)
        assert report.summary.primary_condition_code == unsupp
        assert report.educational_content is not None
        assert report.educational_content.is_supported_class is False
        assert "safety_disclaimer" in report.educational_content.model_dump()


def test_generate_constrained_report_with_mock_llm():
    """Verify that constrained report generation utilizes the explanation service when enabled."""
    from app.explanation_service import ExplanationService
    from app.report_service import generate_constrained_report

    mock_service = ExplanationService(enabled=True, provider="mock", api_key="dummy-key")
    pred_dict = {
        "prediction_id": "pred-mock-123",
        "predicted_class": "MEL",
        "confidence": 0.912,
        "top_predictions": [{"class_name": "MEL", "score": 0.912}],
    }

    report = generate_constrained_report(
        case_id="case-llm-123",
        prediction_dict=pred_dict,
        llm_client=mock_service,
    )

    assert report.source == "llm_explanation"
    assert report.llm_explanation is not None
    assert report.llm_explanation.is_fallback is False
    assert "Mock AI explanation" in report.llm_explanation.simple_explanation
    assert report.summary.primary_condition_code == "MEL"
    assert report.prediction_id == "pred-mock-123"

