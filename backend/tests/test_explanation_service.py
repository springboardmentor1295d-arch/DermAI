"""Unit and integration tests for the LLM-Powered Explanation Service."""
from __future__ import annotations

import copy
import json
import pytest
import httpx

from app.explanation_service import ExplanationService
from app.knowledge_service import get_disease_educational_content
from app.schemas import LLMExplanationOut


@pytest.fixture
def mock_disease_knowledge():
    return get_disease_educational_content("MEL")


@pytest.fixture
def scc_disease_knowledge():
    return get_disease_educational_content("SCC")


def test_fallback_explanation_structure_and_completeness(mock_disease_knowledge):
    """Verify that deterministic fallback explanation generates all required schema fields."""
    conf = 0.942
    fallback = ExplanationService.build_fallback_explanation("MEL", conf, mock_disease_knowledge)

    assert isinstance(fallback, LLMExplanationOut)
    assert fallback.is_fallback is True
    assert fallback.generated_by == "deterministic_fallback"

    # Verify all 9 required fields
    assert "Melanoma" in fallback.simple_explanation
    assert "94.2%" in fallback.prediction_context
    assert "clinical probability" in fallback.prediction_context.lower() or "not" in fallback.prediction_context.lower()
    assert len(fallback.condition_overview) > 0
    assert len(fallback.warning_signs) > 0
    assert len(fallback.general_precautions) > 0
    assert len(fallback.sun_protection) > 0
    assert len(fallback.when_to_seek_medical_help) > 0
    assert len(fallback.ai_limitations) > 0
    assert len(fallback.references) > 0


def test_scc_pending_medical_review_warning_preserved(scc_disease_knowledge):
    """CRITICAL: For SCC, pending medical review notice must be preserved."""
    fallback = ExplanationService.build_fallback_explanation("SCC", 0.85, scc_disease_knowledge)

    assert fallback.is_fallback is True
    assert "Clinical Review Notice" in fallback.condition_overview
    assert "awaiting clinical dermatologist validation" in fallback.condition_overview.lower()


def test_prediction_and_confidence_immutability(mock_disease_knowledge):
    """CRITICAL SAFETY: Explanation generation must NEVER alter prediction or confidence."""
    raw_pred = {
        "predicted_class": "MEL",
        "confidence": 0.9412,
        "probabilities": {"MEL": 0.9412, "BCC": 0.03},
    }
    pred_copy = copy.deepcopy(raw_pred)

    service = ExplanationService(enabled=False)
    exp = service.generate_explanation(raw_pred["predicted_class"], raw_pred["confidence"], mock_disease_knowledge)

    # Input dict must remain bit-for-bit unchanged
    assert raw_pred == pred_copy
    assert raw_pred["confidence"] == 0.9412
    assert raw_pred["predicted_class"] == "MEL"
    assert exp is not None


def test_successful_mock_llm_response(mock_disease_knowledge):
    """Test successful LLM response using mock provider."""
    service = ExplanationService(enabled=True, provider="mock", api_key="test-key")
    exp = service.generate_explanation("MEL", 0.92, mock_disease_knowledge)

    assert isinstance(exp, LLMExplanationOut)
    assert exp.is_fallback is False
    assert "llm:mock:" in exp.generated_by
    assert "Mock AI explanation" in exp.simple_explanation
    assert len(exp.warning_signs) > 0


def test_llm_invalid_json_falls_back_gracefully(mock_disease_knowledge):
    """When LLM returns non-JSON text or broken payload, service falls back safely without crashing."""
    # Create custom transport that returns invalid JSON
    class BrokenJsonTransport(httpx.BaseTransport):
        def handle_request(self, request):
            return httpx.Response(200, text="Sorry, I cannot format this into JSON.")

    client = httpx.Client(transport=BrokenJsonTransport())
    service = ExplanationService(
        enabled=True,
        provider="gemini",
        api_key="valid-dummy-key",
        http_client=client,
    )

    exp = service.generate_explanation("MEL", 0.88, mock_disease_knowledge)
    assert isinstance(exp, LLMExplanationOut)
    assert exp.is_fallback is True
    assert exp.generated_by == "deterministic_fallback"
    assert "Melanoma" in exp.simple_explanation


def test_llm_api_http_error_falls_back_gracefully(mock_disease_knowledge):
    """When LLM provider returns 401/429/500 HTTP error, service falls back safely without crashing."""
    class ErrorTransport(httpx.BaseTransport):
        def handle_request(self, request):
            return httpx.Response(500, text="Internal Server Error from upstream provider")

    client = httpx.Client(transport=ErrorTransport())
    service = ExplanationService(
        enabled=True,
        provider="gemini",
        api_key="dummy-key",
        http_client=client,
    )

    exp = service.generate_explanation("MEL", 0.88, mock_disease_knowledge)
    assert isinstance(exp, LLMExplanationOut)
    assert exp.is_fallback is True
    assert exp.generated_by == "deterministic_fallback"


def test_llm_api_timeout_falls_back_gracefully(mock_disease_knowledge):
    """When LLM provider times out, service falls back safely without blocking."""
    class TimeoutTransport(httpx.BaseTransport):
        def handle_request(self, request):
            raise httpx.ReadTimeout("Timed out waiting for LLM response")

    client = httpx.Client(transport=TimeoutTransport())
    service = ExplanationService(
        enabled=True,
        provider="gemini",
        api_key="dummy-key",
        timeout=1.0,
        http_client=client,
    )

    exp = service.generate_explanation("MEL", 0.88, mock_disease_knowledge)
    assert isinstance(exp, LLMExplanationOut)
    assert exp.is_fallback is True
    assert exp.generated_by == "deterministic_fallback"


def test_unsupported_class_codes_safe_handling():
    """Verify safe fallback for unsupported classes (DF, VASC, UNKNOWN)."""
    service = ExplanationService(enabled=False)

    for code in ("DF", "VASC", "BKL", "UNKNOWN", "XYZ_UNRECOGNIZED"):
        edu = get_disease_educational_content(code)
        exp = service.generate_explanation(code, 0.50, edu)
        assert isinstance(exp, LLMExplanationOut)
        assert exp.is_fallback is True
        assert len(exp.simple_explanation) > 0
        assert len(exp.when_to_seek_medical_help) > 0


def test_openai_provider_dispatch(mock_disease_knowledge):
    """Verify OpenAI-compatible provider payload formatting and response parsing."""
    class OpenAITransport(httpx.BaseTransport):
        def handle_request(self, request):
            assert "api.openai.com" in str(request.url)
            assert "Bearer test-key" in request.headers.get("Authorization", "")
            mock_body = {
                "choices": [
                    {
                        "message": {
                            "content": json.dumps({
                                "simple_explanation": "OpenAI patient explanation for Melanoma.",
                                "prediction_context": "Confidence indicates feature match, not diagnosis.",
                                "condition_overview": "Overview from knowledge base.",
                                "warning_signs": ["Asymmetry", "Evolution"],
                                "general_precautions": ["Protect from sunlight"],
                                "sun_protection": "Wear SPF 50+",
                                "when_to_seek_medical_help": "Consult dermatologist urgently.",
                                "ai_limitations": "Biopsy is strictly required.",
                                "references": ["PAD-UFES-20 Dataset"],
                            })
                        }
                    }
                ]
            }
            return httpx.Response(200, json=mock_body)

    client = httpx.Client(transport=OpenAITransport())
    service = ExplanationService(
        enabled=True,
        provider="openai",
        api_key="test-key",
        model="gpt-4o-mini",
        http_client=client,
    )

    exp = service.generate_explanation("MEL", 0.95, mock_disease_knowledge)
    assert exp.is_fallback is False
    assert "OpenAI patient explanation" in exp.simple_explanation
    assert exp.generated_by == "llm:openai:gpt-4o-mini"


def test_gemini_api_key_env_var_pickup(monkeypatch):
    """Verify that GEMINI_API_KEY environment variable is automatically detected by get_settings()."""
    from app.config import get_settings

    monkeypatch.delenv("DERMAI_LLM_API_KEY", raising=False)
    monkeypatch.delenv("DERMAI_LLM_ENABLED", raising=False)
    monkeypatch.delenv("DERMAI_LLM_MODEL", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaSyFakeTestKey123456789")

    settings = get_settings()
    assert settings.llm_api_key == "AIzaSyFakeTestKey123456789"
    assert settings.llm_enabled is True
    assert settings.llm_provider == "gemini"
    assert settings.llm_model == "gemini-flash-lite-latest"

