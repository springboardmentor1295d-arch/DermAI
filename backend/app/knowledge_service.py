"""Knowledge Base Service for DermAI.

Provides structured educational information for the 6 PAD-UFES-20 disease classes
by loading verified JSON files from the knowledge_base directory.

Requirements & Guarantees:
1. Strict 6-class PAD-UFES-20 mapping (MEL, BCC, SCC, ACK, NEV, SEK).
2. Strictly excludes HAM10000, Dermatofibroma (DF), and Vascular Lesion (VASC).
3. Safely handles unknown or unsupported class codes with deterministic fallback.
4. Pure lookup service: never modifies CNN predictions or confidence scores.
5. No vector database, embeddings, LangChain, or RAG.
"""
from __future__ import annotations

import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

log = logging.getLogger("dermai.knowledge")

# The exactly 6 supported PAD-UFES-20 classes and their corresponding JSON files
CLASS_TO_DISEASE_MAP: Dict[str, str] = {
    "MEL": "melanoma.json",
    "BCC": "basal_cell_carcinoma.json",
    "SCC": "squamous_cell_carcinoma.json",
    "ACK": "actinic_keratosis.json",
    "NEV": "melanocytic_nevus.json",
    "SEK": "seborrheic_keratosis.json",
}

COMMON_TOPICS: Dict[str, str] = {
    "abcde_guide": "abcde_guide.json",
    "sun_protection": "sun_protection.json",
    "warning_signs": "warning_signs.json",
    "doctor_checklist": "doctor_checklist.json",
}

SUPPORTED_CLASSES: List[str] = list(CLASS_TO_DISEASE_MAP.keys())


def get_knowledge_base_dir() -> Path:
    """Locate the knowledge_base directory reliably across backend and root environments."""
    # 1. From backend/app/knowledge_service.py -> ../../knowledge_base
    candidate_1 = Path(__file__).resolve().parents[2] / "knowledge_base"
    if candidate_1.exists() and candidate_1.is_dir():
        return candidate_1

    # 2. From current working directory -> ./knowledge_base
    candidate_2 = Path.cwd() / "knowledge_base"
    if candidate_2.exists() and candidate_2.is_dir():
        return candidate_2

    # 3. Fallback to candidate_1
    return candidate_1


@lru_cache(maxsize=16)
def _load_json_cached(file_path_str: str) -> Dict[str, Any]:
    """Cached loader for JSON knowledge files."""
    path = Path(file_path_str)
    if not path.exists():
        raise FileNotFoundError(f"Knowledge file not found at: {path}")
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def get_disease_knowledge(class_code: Optional[str]) -> Dict[str, Any]:
    """Retrieve structured disease knowledge for a PAD-UFES-20 class code.

    Args:
        class_code: PAD-UFES-20 class label code (e.g. 'MEL', 'BCC', 'SCC', 'ACK', 'NEV', 'SEK')

    Returns:
        Structured disease dictionary. If code is unknown or unsupported, returns a
        safe fallback response without raising exceptions.
    """
    if not class_code:
        return _fallback_unknown_class("NONE")

    norm_code = str(class_code).strip().upper()
    filename = CLASS_TO_DISEASE_MAP.get(norm_code)

    if not filename:
        log.warning(
            "Unsupported or unrecognized class code requested: '%s'. Supported: %s",
            class_code,
            SUPPORTED_CLASSES
        )
        return _fallback_unknown_class(norm_code)

    kb_dir = get_knowledge_base_dir()
    file_path = kb_dir / "diseases" / filename

    try:
        data = _load_json_cached(str(file_path))
        return data
    except Exception as exc:
        log.error("Failed to load disease knowledge file %s: %s", file_path, exc)
        return _fallback_unknown_class(norm_code)


def get_common_topic(topic_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve structured common topic knowledge (abcde_guide, sun_protection, etc.)."""
    norm_id = str(topic_id).strip().lower()
    filename = COMMON_TOPICS.get(norm_id)
    if not filename:
        return None

    kb_dir = get_knowledge_base_dir()
    file_path = kb_dir / "common" / filename

    try:
        return _load_json_cached(str(file_path))
    except Exception as exc:
        log.error("Failed to load common topic file %s: %s", file_path, exc)
        return None


def get_source_registry() -> Dict[str, Any]:
    """Retrieve the source registry metadata."""
    kb_dir = get_knowledge_base_dir()
    file_path = kb_dir / "metadata" / "source_registry.json"
    try:
        return _load_json_cached(str(file_path))
    except Exception as exc:
        log.error("Failed to load source registry file %s: %s", file_path, exc)
        return {"sources": {}}


def format_explanation_context(prediction: Dict[str, Any]) -> Dict[str, Any]:
    """Format structured educational context for the explanation/report service.

    CRITICAL SAFETY REQUIREMENT:
    This function accepts CNN prediction results but DOES NOT modify the
    predicted_class, probabilities, or confidence score.

    Args:
        prediction: Dict containing at least 'predicted_class' or 'class_name'

    Returns:
        Educational context dictionary suitable for report rendering.
    """
    code = prediction.get("predicted_class") or prediction.get("class_name") or "UNKNOWN"
    return get_disease_educational_content(code)


def get_disease_educational_content(class_code: Optional[str]) -> Dict[str, Any]:
    """Retrieve structured educational content and verified source citations.

    Guarantees:
    1. Returns structured educational sections for PAD-UFES-20 disease classes.
    2. Only verified source URLs are included in verified_sources. Pending URLs are never presented as verified citations.
    3. Preserves review_status (e.g. SCC and draft reviews remain explicitly flagged).
    4. Deterministic and immutable: never alters predictions or confidence.
    """
    code = str(class_code or "UNKNOWN").strip().upper()
    disease_info = get_disease_knowledge(code)

    raw_sections = disease_info.get("sections", {})
    sec_overview = raw_sections.get("overview", [])
    sec_appearance = raw_sections.get("appearance", [])
    sec_warning = raw_sections.get("warning_signs", [])
    sec_eval = raw_sections.get("when_to_seek_evaluation", [])
    sec_precautions = raw_sections.get("general_precautions", [])
    sec_sun = raw_sections.get("sun_protection", [])
    sec_limits = raw_sections.get("lookalikes_and_limits", []) or raw_sections.get("lookalikes_and_limitations", [])

    # Collect source IDs from all sections, nature, and dataset refs
    referenced_ids: set[str] = set()
    for sec_list in [sec_overview, sec_appearance, sec_warning, sec_eval, sec_precautions, sec_sun, sec_limits]:
        for claim in sec_list:
            if isinstance(claim, dict):
                for sid in claim.get("source_ids", []):
                    referenced_ids.add(str(sid))
    for sid in disease_info.get("nature_refs", []):
        referenced_ids.add(str(sid))
    for sid in disease_info.get("dataset", {}).get("refs", []):
        referenced_ids.add(str(sid))

    # Resolve citations against source registry - strictly include only verified references
    source_registry = get_source_registry().get("sources", {})
    verified_sources: List[Dict[str, Any]] = []
    pending_sources_count = 0

    for sid in sorted(referenced_ids):
        s_meta = source_registry.get(sid)
        if not s_meta:
            continue
        v_status = s_meta.get("verification_status")
        exact_url = s_meta.get("exact_url")
        if v_status in ("verified_in_project", "verified_canonical") and exact_url:
            verified_sources.append({
                "id": sid,
                "title": s_meta.get("title", sid),
                "organization": s_meta.get("organization", "Medical Organization"),
                "url": exact_url,
                "access_date": s_meta.get("access_date"),
                "verified": True,
            })
        else:
            pending_sources_count += 1

    review_status = disease_info.get("review_status", "draft_requires_dermatologist_review")
    is_pending_review = review_status == "draft_requires_dermatologist_review"

    # Extract gaps
    gaps_list: List[str] = []
    for g in disease_info.get("gaps", []):
        if isinstance(g, dict) and "text" in g:
            gaps_list.append(g["text"])
        elif isinstance(g, str):
            gaps_list.append(g)

    return {
        "class_code": code,
        "is_supported_class": code in CLASS_TO_DISEASE_MAP,
        "display_name": disease_info.get("display_name", f"Finding ({code})"),
        "clinical_category": disease_info.get("clinical_category", "Dermatological Finding"),
        "triage_priority": disease_info.get("triage_priority", "Moderate Priority"),
        "nature": disease_info.get("nature", "Dermatological lesion observed."),
        "review_status": review_status,
        "has_clinical_review_pending": is_pending_review,
        "safety_disclaimer": disease_info.get("safety_disclaimer", ""),
        "educational_sections": raw_sections,
        "sections": {
            "overview": sec_overview,
            "appearance": sec_appearance,
            "warning_signs": sec_warning,
            "when_to_seek_evaluation": sec_eval,
            "general_precautions": sec_precautions,
            "sun_protection": sec_sun,
            "lookalikes_and_limitations": sec_limits,
        },
        "verified_sources": verified_sources,
        "pending_sources_count": pending_sources_count,
        "gaps": gaps_list,
    }


def _fallback_unknown_class(norm_code: str) -> Dict[str, Any]:
    """Safe deterministic fallback for unsupported (DF, VASC, HAM10000) or unrecognized classes."""
    is_excluded_ham_or_old = norm_code in ("DF", "VASC", "BKL", "AKIEC", "NV")
    message = (
        f"The label '{norm_code}' is not supported by DermAI. "
        "DermAI is trained strictly on PAD-UFES-20 which recognizes exactly 6 disease classes: "
        f"{', '.join(SUPPORTED_CLASSES)}. "
        + ("Note: Dermatofibroma and Vascular Lesions are excluded from PAD-UFES-20." if is_excluded_ham_or_old else "")
    )

    return {
        "schema_version": "1.0.0",
        "disease_id": "unsupported_class",
        "display_name": f"Unclassified or Unsupported Finding ({norm_code})",
        "dataset": {
            "name": "PAD-UFES-20",
            "label_code": norm_code,
            "in_dataset": False,
            "label_summary": message,
            "broad_category": False,
            "refs": ["PAD_MENDELEY"]
        },
        "clinical_category": "Unclassified Lesion",
        "triage_priority": "Moderate Priority",
        "synonyms": [],
        "nature": "The model input or predicted label is outside the 6 supported PAD-UFES-20 classes.",
        "nature_refs": [],
        "content_version": "2026-11-22",
        "review_status": "draft_requires_dermatologist_review",
        "last_modified": "2026-11-22",
        "safety_disclaimer": (
            "This lesion could not be categorized within the six supported PAD-UFES-20 disease classes. "
            "Please consult a board-certified dermatologist for clinical evaluation."
        ),
        "sections": {
            "overview": [
                {
                    "text": message,
                    "source_ids": [],
                    "claim_type": "app_policy"
                }
            ],
            "when_to_seek_evaluation": [
                {
                    "text": "Any new, changing, bleeding, or concerning skin spot should be examined by a dermatologist in person.",
                    "source_ids": ["AAD_MEL_SYMPTOMS"],
                    "claim_type": "sourced_guidance"
                }
            ]
        },
        "gaps": [
            {
                "type": "unsupported_class",
                "text": f"Class '{norm_code}' is outside PAD-UFES-20 scope.",
                "action": "Ensure caller requests one of the 6 supported classes: MEL, BCC, SCC, ACK, NEV, SEK."
            }
        ],
        "review_items": []
    }


def validate_knowledge_base() -> Dict[str, Any]:
    """Audit and validate all generated knowledge base JSON files.

    Returns:
        Audit report dict containing validation results, counts, and checks.
    """
    kb_dir = get_knowledge_base_dir()
    diseases_dir = kb_dir / "diseases"
    common_dir = kb_dir / "common"
    metadata_dir = kb_dir / "metadata"

    results = {
        "status": "pass",
        "diseases_found": [],
        "common_topics_found": [],
        "source_registry_found": False,
        "supported_classes_mapped": {},
        "ham10000_references_found": [],
        "unsupported_classes_found": [],
        "total_sources_registered": 0,
        "errors": [],
    }

    # 1. Validate disease files
    expected_disease_files = {
        "MEL": "melanoma.json",
        "BCC": "basal_cell_carcinoma.json",
        "SCC": "squamous_cell_carcinoma.json",
        "ACK": "actinic_keratosis.json",
        "NEV": "melanocytic_nevus.json",
        "SEK": "seborrheic_keratosis.json",
    }

    actual_disease_files = [f.name for f in diseases_dir.glob("*.json")]
    results["diseases_found"] = actual_disease_files

    if len(actual_disease_files) != 6:
        results["errors"].append(f"Expected exactly 6 disease files, found {len(actual_disease_files)}: {actual_disease_files}")
        results["status"] = "fail"

    # Check for excluded classes
    for excluded in ["dermatofibroma.json", "vascular_lesion.json", "benign_keratosis.json"]:
        if excluded in actual_disease_files:
            results["unsupported_classes_found"].append(excluded)
            results["errors"].append(f"Excluded file '{excluded}' found in diseases directory!")
            results["status"] = "fail"

    for code, fname in expected_disease_files.items():
        fpath = diseases_dir / fname
        if not fpath.exists():
            results["errors"].append(f"Missing expected disease file: {fname}")
            results["status"] = "fail"
            continue

        try:
            with open(fpath, "r", encoding="utf-8") as fh:
                d = json.load(fh)
            
            # Check PAD-UFES-20 code
            ds_code = d.get("dataset", {}).get("label_code")
            results["supported_classes_mapped"][code] = {
                "file": fname,
                "label_code": ds_code,
                "valid": ds_code == code
            }
            if ds_code != code:
                results["errors"].append(f"File {fname} has dataset code '{ds_code}', expected '{code}'")
                results["status"] = "fail"

            # Check for HAM10000 references in text or keys
            content_str = json.dumps(d)
            if "HAM10000" in content_str:
                results["ham10000_references_found"].append(f"{fname}: contains 'HAM10000'")
                results["errors"].append(f"HAM10000 reference found in {fname}")
                results["status"] = "fail"

        except Exception as exc:
            results["errors"].append(f"Failed to read/parse {fname}: {exc}")
            results["status"] = "fail"

    # 2. Validate common topic files
    expected_common_files = ["abcde_guide.json", "sun_protection.json", "warning_signs.json", "doctor_checklist.json"]
    for cname in expected_common_files:
        cpath = common_dir / cname
        if cpath.exists():
            results["common_topics_found"].append(cname)
            try:
                with open(cpath, "r", encoding="utf-8") as fh:
                    json.load(fh)
            except Exception as exc:
                results["errors"].append(f"Invalid JSON in common file {cname}: {exc}")
                results["status"] = "fail"
        else:
            results["errors"].append(f"Missing common topic file: {cname}")
            results["status"] = "fail"

    # 3. Validate source registry
    reg_path = metadata_dir / "source_registry.json"
    if reg_path.exists():
        results["source_registry_found"] = True
        try:
            with open(reg_path, "r", encoding="utf-8") as fh:
                reg_data = json.load(fh)
            results["total_sources_registered"] = len(reg_data.get("sources", {}))
        except Exception as exc:
            results["errors"].append(f"Invalid JSON in source_registry.json: {exc}")
            results["status"] = "fail"
    else:
        results["errors"].append("Missing metadata/source_registry.json")
        results["status"] = "fail"

    return results
