"""LLM-Powered Explanation Service for DermAI.

Converts structured PAD-UFES-20 knowledge-base content into simple, understandable,
patient-friendly educational explanations while adhering strictly to medical safety:

1. The CNN is the ONLY prediction engine. The LLM never predicts or re-classifies lesions.
2. The LLM never modifies the CNN class, probabilities, or confidence score.
3. The LLM never generates a definitive clinical diagnosis.
4. The LLM never recommends medications, dosages, or unverified treatments.
5. Sourced educational claims are strictly bounded by the supplied knowledge base.
6. Clinical draft review status (such as for SCC) is explicitly preserved.
7. Technical errors, timeouts, or malformed responses gracefully fall back to the
   deterministic knowledge base without interrupting user workflow.
"""
from __future__ import annotations

import json
import logging
from typing import Any, Dict, List, Optional
import httpx
from pydantic import ValidationError

from .config import Settings
from .schemas import LLMExplanationOut

log = logging.getLogger("dermai.explanation")

SYSTEM_SAFETY_INSTRUCTIONS = (
    "You are an empathetic, clinical-grade patient educator for DermAI, a dermatology screening assistance application.\n"
    "Your objective is to convert verified, structured clinical knowledge into simple, accessible, supportive "
    "patient explanations.\n\n"
    "CRITICAL MEDICAL SAFETY RULES:\n"
    "1. You are NOT an autonomous doctor and must NEVER provide a definitive diagnosis or medical prognosis.\n"
    "2. You must NEVER recommend, prescribe, or suggest medications, dosages, chemical treatments, or home removal techniques.\n"
    "3. You must NEVER alter, contest, or override the CNN model's predicted class or confidence score.\n"
    "4. Clearly explain that the CNN confidence score is a statistical feature-similarity score with PAD-UFES-20 training data, "
    "NOT a clinical probability of malignancy.\n"
    "5. Include a clear caution that benign classifications do NOT guarantee absolute safety and warrant in-person review if changing.\n"
    "6. Only explain facts and guidance supported by the provided knowledge base context. Never fabricate medical statistics or URLs.\n"
    "7. If the condition is marked with draft or pending review status (e.g. Squamous Cell Carcinoma), preserve this notice clearly.\n"
    "8. Format your entire output as a valid JSON object matching the requested schema.\n"
)


class ExplanationService:
    """Manages LLM prompt generation, API calls, response parsing, and deterministic fallback."""

    def __init__(
        self,
        enabled: bool = False,
        provider: str = "gemini",
        api_key: str = "",
        model: str = "gemini-flash-lite-latest",
        api_base: str = "",
        timeout: float = 12.0,
        http_client: Optional[httpx.Client] = None,
    ) -> None:
        self.enabled = enabled
        self.provider = provider.lower().strip()
        self.api_key = api_key.strip()
        self.model = model.strip()
        self.api_base = api_base.strip()
        self.timeout = max(1.0, float(timeout))
        self._client = http_client
        self._cache: Dict[tuple, LLMExplanationOut] = {}

    @classmethod
    def from_settings(cls, settings: Settings) -> ExplanationService:
        return cls(
            enabled=settings.llm_enabled,
            provider=settings.llm_provider,
            api_key=settings.llm_api_key,
            model=settings.llm_model,
            api_base=settings.llm_api_base,
            timeout=settings.llm_timeout,
        )

    def generate_explanation(
        self,
        predicted_class: str,
        confidence: float,
        disease_knowledge: Dict[str, Any],
    ) -> LLMExplanationOut:
        """Generate a validated patient-friendly explanation, with deterministic fallback on failure.

        Args:
            predicted_class: PAD-UFES-20 label code (e.g. 'MEL', 'BCC', 'SCC', 'ACK', 'NEV', 'SEK')
            confidence: CNN prediction confidence (0.0 to 1.0)
            disease_knowledge: Structured educational content dictionary from knowledge_service

        Returns:
            Validated LLMExplanationOut schema.
        """
        code = str(predicted_class or "UNKNOWN").strip().upper()
        conf = float(confidence or 0.0)

        cache_key = (code, round(conf, 2))
        if cache_key in self._cache:
            log.debug("Returning cached explanation for %s (conf: %.2f)", code, conf)
            return self._cache[cache_key]

        # If LLM is not enabled or credentials are missing (and not in mock provider mode)
        if not self.enabled or (not self.api_key and self.provider not in ("mock", "test")):
            fallback = self.build_fallback_explanation(code, conf, disease_knowledge)
            self._cache[cache_key] = fallback
            return fallback

        try:
            prompt_payload = self._build_prompt_payload(code, conf, disease_knowledge)
            raw_json_str = self._call_provider_api(prompt_payload)
            explanation = self._parse_and_validate(raw_json_str, code, conf, disease_knowledge)
            self._cache[cache_key] = explanation
            return explanation
        except Exception as exc:
            log.warning(
                "LLM explanation failed for %s (%s). Using deterministic rules fallback: %s",
                code,
                self.provider,
                exc,
            )
            # Do not cache transient failures so subsequent attempts can succeed when the upstream API recovers
            return self.build_fallback_explanation(code, conf, disease_knowledge)

    def _build_prompt_payload(
        self,
        code: str,
        conf: float,
        disease_knowledge: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Construct the prompt instructions and ground knowledge for the LLM."""
        sections = disease_knowledge.get("sections", {})
        verified_sources = disease_knowledge.get("verified_sources", [])
        ref_titles = [f"{s.get('title')} ({s.get('organization')})" for s in verified_sources]

        # Extract text from sections
        def _get_texts(sec_name: str) -> List[str]:
            items = sections.get(sec_name, [])
            return [it.get("text", "") for it in items if isinstance(it, dict) and it.get("text")]

        context_data = {
            "predicted_class_code": code,
            "display_name": disease_knowledge.get("display_name", code),
            "clinical_category": disease_knowledge.get("clinical_category", "Dermatological finding"),
            "triage_priority": disease_knowledge.get("triage_priority", "Moderate Priority"),
            "model_confidence_percentage": f"{round(conf * 100, 1)}%",
            "nature_summary": disease_knowledge.get("nature", ""),
            "review_status": disease_knowledge.get("review_status", "draft_requires_dermatologist_review"),
            "has_clinical_review_pending": disease_knowledge.get("has_clinical_review_pending", False),
            "overview_claims": _get_texts("overview"),
            "appearance_characteristics": _get_texts("appearance"),
            "warning_signs": _get_texts("warning_signs"),
            "when_to_seek_evaluation": _get_texts("when_to_seek_evaluation"),
            "general_precautions": _get_texts("general_precautions"),
            "sun_protection_guidelines": _get_texts("sun_protection"),
            "lookalikes_and_limitations": _get_texts("lookalikes_and_limitations"),
            "verified_references": ref_titles,
        }

        user_prompt = (
            f"Here is the verified medical and model context for a dermatological screening analysis:\n\n"
            f"{json.dumps(context_data, indent=2)}\n\n"
            "Generate a structured patient educational summary adhering to the following JSON schema:\n"
            "{\n"
            '  "simple_explanation": "A friendly 2-3 sentence overview of the finding in accessible language.",\n'
            '  "prediction_context": "Explanation that the model calculated a statistical similarity score and why this does not equal clinical diagnosis.",\n'
            '  "condition_overview": "Educational description grounded in the provided overview claims.",\n'
            '  "warning_signs": ["List of red-flag symptoms from the provided context."],\n'
            '  "general_precautions": ["List of safe everyday habits (do not scratch, keep clean, etc.)."],\n'
            '  "sun_protection": "Specific sun and UV guidance based on the context.",\n'
            '  "when_to_seek_medical_help": "Recommended timing and action for seeing a dermatologist.",\n'
            '  "ai_limitations": "Description of look-alike conditions and reminder that AI cannot replace a biopsy.",\n'
            '  "references": ["List of referenced sources from verified_references."]\n'
            "}\n"
        )

        return {
            "system_prompt": SYSTEM_SAFETY_INSTRUCTIONS,
            "user_prompt": user_prompt,
        }

    def _call_provider_api(self, payload: Dict[str, Any]) -> str:
        """Dispatch HTTP request to the configured LLM provider."""
        if self.provider == "mock":
            return self._mock_response()

        if self.provider == "gemini":
            return self._call_gemini(payload)

        # Default to OpenAI-compatible endpoint
        return self._call_openai(payload)

    def _call_gemini(self, payload: Dict[str, Any]) -> str:
        """Call Google Gemini generateContent API via REST."""
        base = self.api_base or "https://generativelanguage.googleapis.com/v1beta"
        url = f"{base}/models/{self.model}:generateContent?key={self.api_key}"

        body = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": f"{payload['system_prompt']}\n\n{payload['user_prompt']}"}
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
            },
        }

        client = self._client or httpx.Client(timeout=self.timeout)
        try:
            resp = client.post(url, json=body, headers={"Content-Type": "application/json"})
            resp.raise_for_status()
            res_data = resp.json()
            candidates = res_data.get("candidates", [])
            if not candidates:
                raise ValueError("Gemini returned empty candidates")
            parts = candidates[0].get("content", {}).get("parts", [])
            if not parts:
                raise ValueError("Gemini candidate has no parts")
            return parts[0].get("text", "")
        finally:
            if client is not self._client:
                client.close()

    def _call_openai(self, payload: Dict[str, Any]) -> str:
        """Call OpenAI-compatible Chat Completions API via REST."""
        base = self.api_base or "https://api.openai.com/v1"
        url = f"{base}/chat/completions"

        body = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": payload["system_prompt"]},
                {"role": "user", "content": payload["user_prompt"]},
            ],
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
        }

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        client = self._client or httpx.Client(timeout=self.timeout)
        try:
            resp = client.post(url, json=body, headers=headers)
            resp.raise_for_status()
            res_data = resp.json()
            choices = res_data.get("choices", [])
            if not choices:
                raise ValueError("OpenAI returned empty choices")
            return choices[0].get("message", {}).get("content", "")
        finally:
            if client is not self._client:
                client.close()

    def _mock_response(self) -> str:
        """Deterministic mock response for automated testing."""
        return json.dumps({
            "simple_explanation": "Mock AI explanation: The image displays patterns resembling this condition.",
            "prediction_context": "The model calculated a statistical similarity score based on PAD-UFES-20 training images.",
            "condition_overview": "Mock educational overview of skin findings.",
            "warning_signs": ["Mock sign: changes in size or color."],
            "general_precautions": ["Mock precaution: protect from UV and avoid picking."],
            "sun_protection": "Mock sun protection: apply broad spectrum SPF 30+ daily.",
            "when_to_seek_medical_help": "Mock advice: consult a dermatologist for an in-person exam.",
            "ai_limitations": "Mock limitation: image analysis cannot replace a tissue biopsy.",
            "references": ["PAD-UFES-20 Dataset Baseline", "NHS Clinical Reference"],
        })

    def _parse_and_validate(
        self,
        raw_json_str: str,
        code: str,
        conf: float,
        disease_knowledge: Dict[str, Any],
    ) -> LLMExplanationOut:
        """Parse JSON and validate against the Pydantic schema."""
        clean_text = raw_json_str.strip()
        # Handle markdown fences if present
        if clean_text.startswith("```json"):
            clean_text = clean_text[7:]
        if clean_text.startswith("```"):
            clean_text = clean_text[3:]
        if clean_text.endswith("```"):
            clean_text = clean_text[:-3]
        clean_text = clean_text.strip()

        data = json.loads(clean_text)

        # Enforce required fields
        parsed = LLMExplanationOut(
            simple_explanation=str(data.get("simple_explanation", "")),
            prediction_context=str(data.get("prediction_context", "")),
            condition_overview=str(data.get("condition_overview", "")),
            warning_signs=[str(s) for s in data.get("warning_signs", []) if s],
            general_precautions=[str(s) for s in data.get("general_precautions", []) if s],
            sun_protection=str(data.get("sun_protection", "")),
            when_to_seek_medical_help=str(data.get("when_to_seek_medical_help", "")),
            ai_limitations=str(data.get("ai_limitations", "")),
            references=[str(s) for s in data.get("references", []) if s],
            generated_by=f"llm:{self.provider}:{self.model}",
            is_fallback=False,
        )

        # If SCC has pending clinical review, guarantee the warning is carried
        if disease_knowledge.get("has_clinical_review_pending"):
            notice = "[Clinical Notice: Dedicated guidelines for this condition are awaiting final dermatologist validation] "
            if notice not in parsed.condition_overview:
                parsed.condition_overview = f"{notice}{parsed.condition_overview}"

        return parsed

    @staticmethod
    def build_fallback_explanation(
        predicted_class: str,
        confidence: float,
        disease_knowledge: Dict[str, Any],
    ) -> LLMExplanationOut:
        """Generate a structured, safe educational explanation using the deterministic knowledge base."""
        code = str(predicted_class or "UNKNOWN").strip().upper()
        display_name = disease_knowledge.get("display_name", f"Finding ({code})")
        nature = disease_knowledge.get("nature", "Dermatological lesion observed.")
        sections = disease_knowledge.get("sections", {})

        def _get_texts(sec_name: str) -> List[str]:
            items = sections.get(sec_name, [])
            return [it.get("text", "") for it in items if isinstance(it, dict) and it.get("text")]

        overview_texts = _get_texts("overview")
        warning_signs = _get_texts("warning_signs")
        precautions = _get_texts("general_precautions")
        sun_texts = _get_texts("sun_protection")
        eval_texts = _get_texts("when_to_seek_evaluation")
        limits_texts = _get_texts("lookalikes_and_limitations")

        conf_pct = round(confidence * 100, 1)
        pred_ctx = (
            f"The deep learning model calculated a {conf_pct}% statistical confidence for {display_name}. "
            "This percentage reflects mathematical similarity with patterns in the PAD-UFES-20 training dataset—"
            "it is NOT a clinical probability of cancer or an autonomous diagnosis."
        )

        simple_exp = (
            f"The screening model observed visual characteristics most consistent with {display_name}. {nature} "
            "Because surface photos cannot reveal cellular pathology, an in-person dermatoscopic examination is necessary."
        )

        overview_desc = " ".join(overview_texts) if overview_texts else nature
        if disease_knowledge.get("has_clinical_review_pending"):
            overview_desc = (
                "[Clinical Review Notice: Dedicated patient-education statements for this condition are currently in draft "
                "status and awaiting clinical dermatologist validation.] " + overview_desc
            )

        sun_prot = (
            " ".join(sun_texts)
            if sun_texts
            else "Ultraviolet (UV) radiation is the primary environmental cause of skin cellular changes. "
            "Apply broad-spectrum SPF 30+ daily and avoid peak midday sun exposure."
        )

        seek_help = (
            " ".join(eval_texts)
            if eval_texts
            else "Consult a board-certified dermatologist for a comprehensive in-person evaluation."
        )

        limits = (
            " ".join(limits_texts)
            if limits_texts
            else "Surface photo analysis has inherent limitations. Benign and malignant lesions can share visual "
            "features, and no AI algorithm can replace a clinical biopsy."
        )

        ref_list: List[str] = []
        for s in disease_knowledge.get("verified_sources", []):
            if isinstance(s, dict) and "title" in s:
                ref_list.append(f"{s['title']} ({s.get('organization', 'Medical Source')})")
        if not ref_list:
            ref_list = ["PAD-UFES-20 Baseline Dataset Citation (ISIC / Mendeley)"]

        return LLMExplanationOut(
            simple_explanation=simple_exp,
            prediction_context=pred_ctx,
            condition_overview=overview_desc,
            warning_signs=warning_signs if warning_signs else [
                "Rapid change in lesion diameter, outline, or elevation.",
                "Spontaneous bleeding, oozing, or non-healing sores.",
                "The Ugly Duckling sign: A spot that looks distinctly different from all your other moles.",
            ],
            general_precautions=precautions if precautions else [
                "Protect from daily UV exposure using broad-spectrum SPF 30+ sunscreen.",
                "Do not scratch, pick, or attempt self-treatment on the spot.",
                "Conduct regular skin self-examinations under good lighting.",
            ],
            sun_protection=sun_prot,
            when_to_seek_medical_help=seek_help,
            ai_limitations=limits,
            references=ref_list,
            generated_by="deterministic_fallback",
            is_fallback=True,
        )
