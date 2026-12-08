"""Tests for the PAD-UFES-20 Knowledge Base Service."""
from __future__ import annotations

import copy
import pytest
from app.knowledge_service import (
    CLASS_TO_DISEASE_MAP,
    SUPPORTED_CLASSES,
    format_explanation_context,
    get_common_topic,
    get_disease_knowledge,
    get_source_registry,
    validate_knowledge_base,
)


def test_validate_knowledge_base():
    """Ensure the entire knowledge base passes all structural and integrity checks."""
    audit = validate_knowledge_base()
    assert audit["status"] == "pass", f"Knowledge base validation failed: {audit['errors']}"
    assert len(audit["diseases_found"]) == 6
    assert len(audit["common_topics_found"]) == 4
    assert audit["source_registry_found"] is True
    assert len(audit["ham10000_references_found"]) == 0
    assert len(audit["unsupported_classes_found"]) == 0
    assert audit["total_sources_registered"] == 48


@pytest.mark.parametrize("class_code", ["MEL", "BCC", "SCC", "ACK", "NEV", "SEK"])
def test_all_six_pad_ufes_classes_retrieve_valid_content(class_code: str):
    """Confirm every supported PAD-UFES-20 class maps to valid structured content."""
    # Test uppercase and lowercase lookup
    for code in (class_code, class_code.lower()):
        data = get_disease_knowledge(code)
        assert data is not None
        assert data.get("schema_version") == "1.0.0"
        assert data.get("dataset", {}).get("name") == "PAD-UFES-20"
        assert data.get("dataset", {}).get("label_code") == class_code
        assert data.get("dataset", {}).get("in_dataset") is True
        assert data.get("triage_priority") in ("High Priority", "Moderate Priority", "Low Priority")
        assert "safety_disclaimer" in data
        assert len(data.get("safety_disclaimer", "")) > 20

        # All 9 clinical sections must exist
        sections = data.get("sections", {})
        expected_sections = [
            "overview",
            "appearance",
            "risk_factors",
            "warning_signs",
            "when_to_seek_evaluation",
            "general_precautions",
            "sun_protection",
            "patient_education",
            "lookalikes_and_limits",
        ]
        for sec in expected_sections:
            assert sec in sections, f"Missing section '{sec}' in {class_code}"
            assert isinstance(sections[sec], list)
            # Ensure claims have valid structure
            for claim in sections[sec]:
                assert "text" in claim and len(claim["text"]) > 0
                assert "source_ids" in claim and isinstance(claim["source_ids"], list)
                assert claim["claim_type"] in ("sourced_fact", "sourced_guidance", "app_policy")


@pytest.mark.parametrize("unsupported_code", ["DF", "VASC", "BKL", "AKIEC", "NV", "UNKNOWN", "XYZ", "", None])
def test_unsupported_classes_return_safe_fallback(unsupported_code):
    """Unsupported or unknown class codes must return safe fallback without crashing."""
    data = get_disease_knowledge(unsupported_code)
    assert data is not None
    assert data.get("dataset", {}).get("in_dataset") is False
    assert "safety_disclaimer" in data
    assert "sections" in data
    assert "when_to_seek_evaluation" in data["sections"]


def test_cnn_prediction_and_confidence_immutability():
    """CRITICAL SAFETY: Verify knowledge formatting never alters CNN prediction or confidence."""
    raw_prediction = {
        "predicted_class": "MEL",
        "confidence": 0.9412,
        "probabilities": {
            "MEL": 0.9412,
            "BCC": 0.0310,
            "SCC": 0.0150,
            "ACK": 0.0080,
            "NEV": 0.0035,
            "SEK": 0.0013,
        },
    }
    original_copy = copy.deepcopy(raw_prediction)

    context = format_explanation_context(raw_prediction)

    # Prediction must be bit-for-bit unchanged
    assert raw_prediction == original_copy
    assert raw_prediction["predicted_class"] == "MEL"
    assert raw_prediction["confidence"] == 0.9412
    assert raw_prediction["probabilities"]["MEL"] == 0.9412

    # Context must have valid educational content
    assert context["class_code"] == "MEL"
    assert context["is_supported_class"] is True
    assert context["display_name"] == "Melanoma"
    assert context["triage_priority"] == "High Priority"
    assert "educational_sections" in context


def test_common_topics():
    """Verify common topic files load properly."""
    expected_topics = ["abcde_guide", "sun_protection", "warning_signs", "doctor_checklist"]
    for topic in expected_topics:
        data = get_common_topic(topic)
        assert data is not None, f"Failed to retrieve common topic '{topic}'"
        assert data.get("topic_id") == topic
        assert "title" in data
        assert "safety_disclaimer" in data

    assert get_common_topic("nonexistent_topic") is None


def test_source_registry():
    """Verify source registry structure and integrity."""
    registry = get_source_registry()
    assert "sources" in registry
    assert registry.get("total_sources") == 48
    sources = registry["sources"]
    assert "NHS_MOLES" in sources
    assert sources["NHS_MOLES"]["exact_url"] == "https://www.nhs.uk/conditions/moles/"
    assert "PAD_MENDELEY" in sources
    assert sources["PAD_MENDELEY"]["exact_url"] == "https://data.mendeley.com/datasets/7wfp6tzsng/1"

    # Verify no fabricated URLs
    for sid, entry in sources.items():
        assert "organization" in entry and len(entry["organization"]) > 0
        assert "verification_status" in entry
        if entry["verification_status"] == "pending_url_verification":
            assert entry["exact_url"] is None


def test_get_disease_educational_content_all_six_classes():
    """Verify get_disease_educational_content returns structured content for all 6 classes."""
    from app.knowledge_service import get_disease_educational_content

    for code in ("MEL", "BCC", "SCC", "ACK", "NEV", "SEK"):
        edu = get_disease_educational_content(code)
        assert edu["class_code"] == code
        assert edu["is_supported_class"] is True
        assert len(edu["display_name"]) > 0
        assert len(edu["nature"]) > 0
        assert "sections" in edu
        assert "overview" in edu["sections"]
        assert "when_to_seek_evaluation" in edu["sections"]
        assert "general_precautions" in edu["sections"]
        assert "sun_protection" in edu["sections"]
        assert "lookalikes_and_limitations" in edu["sections"]
        assert isinstance(edu["verified_sources"], list)

        # Verified sources check: only verified URLs with actual URLs are returned
        for src in edu["verified_sources"]:
            assert src["verified"] is True
            assert src["url"] is not None
            assert src["url"].startswith("http")


def test_scc_draft_review_status_preservation():
    """Verify that SCC preserves draft clinical review status and flags review pending."""
    from app.knowledge_service import get_disease_educational_content

    edu = get_disease_educational_content("SCC")
    assert edu["class_code"] == "SCC"
    assert edu["review_status"] == "draft_requires_dermatologist_review"
    assert edu["has_clinical_review_pending"] is True
    assert len(edu["gaps"]) > 0


def test_get_disease_educational_content_unsupported_classes():
    """Verify unsupported class codes return safe fallback without crashing."""
    from app.knowledge_service import get_disease_educational_content

    for code in ("DF", "VASC", "BKL", "UNKNOWN", "INVALID_XYZ"):
        edu = get_disease_educational_content(code)
        assert edu["is_supported_class"] is False
        assert "Unclassified or Unsupported Finding" in edu["display_name"]
        assert len(edu["safety_disclaimer"]) > 0
        assert len(edu["sections"]["overview"]) > 0
        assert "when_to_seek_evaluation" in edu["sections"]
