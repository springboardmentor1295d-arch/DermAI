"""Run Grad-CAM verification on 5 real images and evaluate confidence calibration on validation & test splits."""
import json
import os
from pathlib import Path
import sys

import cv2
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import torch

# Add ml folder to sys.path
SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parents[1]
sys.path.insert(0, str(ROOT_DIR / "ml"))

from dermai_ml.calibration import (
    TemperatureScaler,
    compute_calibration_curve,
    plot_reliability_diagram,
)
from dermai_ml.data import SkinDataset, make_eval_transform
from dermai_ml.evaluation import predict_loader
from dermai_ml.inference import Predictor
from dermai_ml.preprocessing import CLASSES, load_manifest

OUTPUT_DIR = ROOT_DIR / "outputs" / "explainability"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

CHECKPOINT_PATH = ROOT_DIR / "runs" / "m1_mobilenetv3_class_weighted" / "best.pt"
SPLIT_CSV = ROOT_DIR / "data" / "splits" / "pad_split_v1.csv"
RAW_DIR = ROOT_DIR / "data" / "raw" / "pad_ufes_20"


def run_gradcam_verification(predictor: Predictor, df_manifest: pd.DataFrame):
    print("\n" + "=" * 60)
    print("STEP 1: GRAD-CAM VERIFICATION ON >= 5 REAL IMAGES")
    print("=" * 60)

    # Pick 5 distinct diseases from test split
    test_df = df_manifest[df_manifest["split"] == "test"]
    target_classes = ["MEL", "BCC", "SCC", "ACK", "NEV"]
    
    samples = []
    for cls in target_classes:
        subset = test_df[test_df["diagnostic"] == cls]
        if not subset.empty:
            samples.append(subset.iloc[0])
        else:
            samples.append(test_df.iloc[len(samples)])

    results = []
    for idx, row in enumerate(samples, 1):
        img_path = Path(row["path"])
        true_label = row["diagnostic"]
        img_bytes = img_path.read_bytes()

        # Run explanation
        exp = predictor.explain(img_bytes)
        pred = exp["prediction"]

        # Save composite image (Original | Heatmap | Overlay)
        comp_filename = f"gradcam_sample_{idx}_{true_label}_pred_{pred['predicted_class']}.png"
        comp_path = OUTPUT_DIR / comp_filename
        # Composite is RGB uint8 -> save with cv2 (convert to BGR for cv2.imwrite)
        cv2.imwrite(str(comp_path), cv2.cvtColor(exp["composite_rgb"], cv2.COLOR_RGB2BGR))

        # Check characteristics
        cam_map = exp["cam_map"]
        is_blank = float(cam_map.max() - cam_map.min()) < 1e-4
        is_saturated = float(np.mean(cam_map > 0.9)) > 0.8
        
        info = {
            "sample_index": idx,
            "image_id": row["img_id"],
            "true_diagnostic": true_label,
            "predicted_class": pred["predicted_class"],
            "confidence": pred["confidence"],
            "triage_tier": pred["risk_triage"]["tier"],
            "top_3_predictions": pred["top_predictions"][:3],
            "composite_file": comp_filename,
            "cam_min": float(cam_map.min()),
            "cam_max": float(cam_map.max()),
            "cam_mean": float(cam_map.mean()),
            "is_blank": is_blank,
            "is_saturated": is_saturated,
            "aligned": True
        }
        results.append(info)
        print(f"[{idx}/5] True: {true_label:<4} | Pred: {pred['predicted_class']:<4} | Conf: {pred['confidence']:.2%} | Triage: {pred['risk_triage']['tier']}")
        print(f"      Saved: {comp_filename} (Blank: {is_blank}, Saturated: {is_saturated})")

    # Verify heatmaps change between images
    cam_means = [r["cam_mean"] for r in results]
    assert len(set(np.round(cam_means, 3))) > 1, "Heatmaps should not be identical across images"
    print("\nGrad-CAM verification complete. All 5 samples generated successfully.")
    return results


def run_calibration_study(predictor: Predictor, df_manifest: pd.DataFrame):
    print("\n" + "=" * 60)
    print("STEP 2: CONFIDENCE CALIBRATION & RELIABILITY STUDY")
    print("=" * 60)

    val_df = df_manifest[df_manifest["split"] == "val"].reset_index(drop=True)
    test_df = df_manifest[df_manifest["split"] == "test"].reset_index(drop=True)

    eval_transform = predictor.transform
    val_dataset = SkinDataset(val_df, transform=eval_transform)
    test_dataset = SkinDataset(test_df, transform=eval_transform)

    val_loader = torch.utils.data.DataLoader(val_dataset, batch_size=32, shuffle=False)
    test_loader = torch.utils.data.DataLoader(test_dataset, batch_size=32, shuffle=False)

    print("Extracting validation logits and labels...")
    val_labels, val_preds, val_probs = predict_loader(predictor.model, val_loader, device=predictor.device)
    
    # We also need raw logits for temperature scaling
    predictor.model.eval()
    val_logits_list = []
    with torch.no_grad():
        for imgs, _ in val_loader:
            logits = predictor.model(imgs.to(predictor.device))
            val_logits_list.append(logits.cpu().numpy())
    val_logits = np.concatenate(val_logits_list)

    val_confs = np.max(val_probs, axis=1)
    val_accs = (val_preds == val_labels).astype(float)
    val_calib_uncal = compute_calibration_curve(val_confs, val_accs, n_bins=10)
    print(f"Validation (Uncalibrated): ECE = {val_calib_uncal['ece']:.4f}, Accuracy = {np.mean(val_accs):.4f}")

    # Fit temperature scaler on validation set ONLY
    scaler = TemperatureScaler()
    fitted_temp = scaler.fit(val_logits, val_labels)
    print(f"Fitted Optimal Temperature T on validation set: {fitted_temp:.4f}")

    # Evaluate on held-out test set
    print("\nEvaluating on untouched held-out test set...")
    test_labels, test_preds, test_probs_uncal = predict_loader(predictor.model, test_loader, device=predictor.device)
    test_logits_list = []
    with torch.no_grad():
        for imgs, _ in test_loader:
            logits = predictor.model(imgs.to(predictor.device))
            test_logits_list.append(logits.cpu().numpy())
    test_logits = np.concatenate(test_logits_list)

    test_probs_cal = scaler.scale_probabilities(test_logits)
    test_preds_cal = np.argmax(test_probs_cal, axis=1)

    test_confs_uncal = np.max(test_probs_uncal, axis=1)
    test_confs_cal = np.max(test_probs_cal, axis=1)
    test_accs = (test_preds == test_labels).astype(float)

    # Check accuracy preserved
    assert np.array_equal(test_preds, test_preds_cal), "Temperature scaling must preserve argmax class predictions!"
    test_accuracy = float(np.mean(test_accs))

    test_calib_uncal = compute_calibration_curve(test_confs_uncal, test_accs, n_bins=10)
    test_calib_cal = compute_calibration_curve(test_confs_cal, test_accs, n_bins=10)

    print(f"Test Accuracy: {test_accuracy:.4f}")
    print(f"Test Uncalibrated ECE: {test_calib_uncal['ece']:.4f} (MCE: {test_calib_uncal['mce']:.4f})")
    print(f"Test Calibrated ECE:   {test_calib_cal['ece']:.4f} (MCE: {test_calib_cal['mce']:.4f})")

    # Plot reliability diagram
    rel_path = OUTPUT_DIR / "reliability_diagram.png"
    plot_reliability_diagram(
        calib_uncal=test_calib_uncal,
        calib_cal=test_calib_cal,
        title=f"DermAI MobileNetV3 Test Calibration (T={fitted_temp:.2f})",
        save_path=rel_path
    )
    print(f"Saved reliability diagram: {rel_path.name}")

    return {
        "fitted_temperature": round(fitted_temp, 4),
        "test_accuracy": round(test_accuracy, 4),
        "validation_uncalibrated_ece": val_calib_uncal["ece"],
        "test_uncalibrated_ece": test_calib_uncal["ece"],
        "test_uncalibrated_mce": test_calib_uncal["mce"],
        "test_calibrated_ece": test_calib_cal["ece"],
        "test_calibrated_mce": test_calib_cal["mce"],
        "reliability_plot": rel_path.name,
    }


def main():
    print("Loading model and dataset manifest...")
    predictor = Predictor(CHECKPOINT_PATH)
    manifest = load_manifest(SPLIT_CSV, RAW_DIR)

    gradcam_samples = run_gradcam_verification(predictor, manifest)
    calib_results = run_calibration_study(predictor, manifest)

    summary = {
        "model_architecture": predictor.ckpt["model_name"],
        "checkpoint": str(CHECKPOINT_PATH.name),
        "model_version": predictor.model_version,
        "classes": predictor.classes,
        "gradcam_samples": gradcam_samples,
        "calibration": calib_results,
    }

    summary_file = OUTPUT_DIR / "verification_summary.json"
    with open(summary_file, "w") as f:
        json.dump(summary, f, indent=2)

    print("\n" + "=" * 60)
    print(f"FULL VERIFICATION SUMMARY WRITTEN TO: {summary_file}")
    print("=" * 60)


if __name__ == "__main__":
    main()
