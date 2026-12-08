"""DermAI Live Demonstration Script.

Runs end-to-end evaluation on unseen test images and quality-failure test cases.
Demonstrates:
  1. Technical image quality assessment (pass vs. fail-closed rejection).
  2. MobileNetV3-Large deep learning inference and Top-3 probabilities.
  3. Clinical risk triage categorization (High, Moderate, Low).
  4. Grad-CAM visual explainability heatmap generation.
  5. Structured clinical and educational report generation.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

# Add backend and ml to Python path
sys.path.insert(0, os.path.abspath("backend"))
sys.path.insert(0, os.path.abspath("ml"))

from app.config import get_settings
from app.image_quality import assess_image_quality
from app.inference_service import InferenceService
from app.report_service import generate_constrained_report


def print_banner(text: str) -> None:
    line = "=" * 78
    print(f"\n{line}\n{text.center(78)}\n{line}")


def run_demo() -> None:
    settings = get_settings()
    demo_dir = Path("demo_samples")

    if not demo_dir.is_dir():
        print(f"Error: Demo directory '{demo_dir}' not found.")
        sys.exit(1)

    print_banner("DermAI: Deep Learning & Explainable AI Live Demonstration")
    print(f"Model checkpoint: {settings.checkpoint_path}")
    print(f"Device:           CPU (standard mobile/server inference)")
    print(f"Image directory:  {demo_dir.resolve()}\n")

    inference_svc = InferenceService(settings.checkpoint_path)

    # List of demo files to demonstrate in logical order
    demo_files = [
        ("01_demo_MEL_melanoma.png", "Melanoma (MEL)", "Malignant Skin Cancer"),
        ("02_demo_BCC_basal_cell_carcinoma.png", "Basal Cell Carcinoma (BCC)", "Malignant Skin Cancer"),
        ("03_demo_SCC_squamous_cell_carcinoma.png", "Squamous Cell Carcinoma (SCC)", "Malignant Skin Cancer"),
        ("04_demo_ACK_actinic_keratosis.png", "Actinic Keratosis (ACK)", "Pre-Cancerous Lesion"),
        ("05_demo_NV_melanocytic_nevus.png", "Melanocytic Nevus (NV)", "Benign Mole"),
        ("06_demo_SEK_seborrheic_keratosis.png", "Seborrheic Keratosis (SEK)", "Benign Epidermal Growth"),
        ("07_demo_QUALITY_FAIL_blurry.png", "Deliberate Blur Test", "Image Quality Edge Case"),
        ("08_demo_QUALITY_FAIL_too_dark.png", "Deliberate Dark Exposure Test", "Image Quality Edge Case"),
    ]

    output_heatmaps_dir = demo_dir / "heatmaps_output"
    output_heatmaps_dir.mkdir(exist_ok=True)

    results = []

    for idx, (filename, label, category) in enumerate(demo_files, 1):
        filepath = demo_dir / filename
        if not filepath.exists():
            continue

        print(f"\n--- [Case {idx}/8] {filename} ---")
        print(f"Clinical Category: {category} | Ground Truth: {label}")

        image_bytes = filepath.read_bytes()

        # Phase 1: Technical Image Quality Assessment
        quality = assess_image_quality(image_bytes, settings.effective_quality())
        print(f"1. Quality Assessment: Status = {quality.status.upper()}")
        print(f"   Measurements:       Blur Variance = {quality.measurements.get('blur_laplacian_variance', 0):.1f} | Brightness = {quality.measurements.get('brightness_mean', 0):.1f}")

        if quality.status == "poor_quality" and settings.quality_policy == "reject_poor":
            print(f"   FAIL-CLOSED ACTION: Image rejected before inference!")
            print(f"   User Guidance:      \"{quality.message}\"")
            results.append({
                "file": filename,
                "label": label,
                "status": "REJECTED (Quality)",
                "prediction": "N/A (Gated)",
                "conf": "N/A",
                "triage": "Recapture Advised",
            })
            continue

        # Phase 2: CNN Inference & Grad-CAM Explainability
        pred, heatmap_bytes = inference_svc.analyze(image_bytes, top_n=3)
        predicted_class = pred["predicted_class"]
        confidence = pred["confidence"]
        triage = pred["risk_triage"]
        top_3 = pred["top_predictions"]

        # Save generated Grad-CAM heatmap
        heatmap_file = output_heatmaps_dir / f"gradcam_{filename}"
        if heatmap_bytes:
            heatmap_file.write_bytes(heatmap_bytes)

        print(f"2. CNN Classification: Predicted = {predicted_class} (Confidence: {confidence * 100:.2f}%)")
        print(f"   Top-3 Differential: " + " | ".join(f"{t['class_name']}: {t['score'] * 100:.1f}%" for t in top_3))
        print(f"   Risk Triage:        {triage['tier']} ({triage['urgency'].upper()})")
        print(f"   Clinical Action:    {triage['recommended_action']}")
        print(f"3. Explainability:     Grad-CAM heatmap generated -> {heatmap_file.name}")

        # Phase 3: Clinical Report Generation
        report = generate_constrained_report(
            case_id=f"demo-case-{idx:02d}",
            prediction_dict=pred,
            scan_date_str="Demo Session • Live Inspection",
            llm_client=None,  # Uses deterministic verified knowledge base
        )
        print(f"4. Educational Report: Condition = \"{report.summary.primary_condition}\" ({report.summary.risk_level})")
        print(f"   Plain Explanation:  {report.explanation.plain_language_summary[:85]}...")

        results.append({
            "file": filename,
            "label": label,
            "status": "ANALYZED",
            "prediction": predicted_class,
            "conf": f"{confidence * 100:.1f}%",
            "triage": triage["tier"],
        })

    # Summary Table
    print_banner("Demonstration Summary Table")
    print(f"{'Filename':<35} | {'Ground Truth':<22} | {'Prediction':<10} | {'Conf':<7} | {'Risk Triage'}")
    print("-" * 95)
    for r in results:
        print(f"{r['file']:<35} | {r['label']:<22} | {r['prediction']:<10} | {r['conf']:<7} | {r['triage']}")
    print("-" * 95)
    print(f"\nGenerated Grad-CAM overlays saved to: {output_heatmaps_dir.resolve()}\n")


if __name__ == "__main__":
    run_demo()
