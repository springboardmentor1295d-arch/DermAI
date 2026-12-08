# DermAI Deep Learning & Model Intelligence Engine (`ml/`)

Modular, reproducible package for training, evaluating, calibrating, and serving deep learning models on the **PAD-UFES-20** skin lesion dataset. Supports the complete computer vision pipeline: preprocessing, transfer learning, class imbalance handling, confidence calibration, Top-N differential predictions, and Explainable AI (Grad-CAM).

---

## 1. System Status & Verification Summary

| Component | Architecture / Method | Status | Empirical Result / Evidence |
|---|---|---|---|
| **Data Pipeline & Splits** | Patient-isolated splitting (`pad_split_v1.csv`) | Verified | 2,298 images; zero patient overlap between train/val/test |
| **Baseline Model (M1)** | MobileNetV3-Large (Class-Weighted Cross-Entropy) | Trained & Evaluated | **Val Macro-F1: 0.580** \| **Test Macro-F1: 0.571** \| Test Acc: 61.45% |
| **Comparative Model (M2)** | EfficientNet-B0 (Class-Weighted) | Trained & Evaluated | **Val Macro-F1: 0.563** \| **Test Macro-F1: 0.562** \| Test Acc: 60.50% |
| **Lesion Localization Audit** | Dataset annotation audit (`notebooks/09`) | Completed | Confirmed PAD-UFES-20 lacks pixel bounding boxes/masks; Grad-CAM approved as visual localization |
| **Explainable AI (Grad-CAM)** | Gradient-weighted Class Activation Mapping | Implemented & Verified | Hooks `model.features[-1]`; verified on $\ge 5$ test cases in `outputs/explainability/` |
| **Confidence Calibration** | Expected Calibration Error (ECE) & Temperature Scaling | Implemented & Evaluated | **Test ECE: 0.0775** ($7.75\%$) \| Fitted $T = 1.000$ \| Reliability diagram plotted |
| **Differential Inference** | Top-3 (expandable to 6 classes) + Triage Tiers | Implemented & Integrated | Structured JSON output with clinical triage (Option A) and ISO UTC timestamps |
| **Automated Test Suite** | PyTest unit & integration tests (`ml/tests/`) | **25 / 25 Passed** | Covers transforms, metrics, Predictor, GradCAM, calibration, and input validation |

---

## 2. Package Architecture (`ml/dermai_ml/`)

```
ml/
├── dermai_ml/
│   ├── __init__.py           # Package entry point
│   ├── preprocessing.py      # Manifest loader, patient-isolation check, image validation, class weights
│   ├── controls.py           # TrainConfig, EarlyStopper on Macro-F1, training history visualizer
│   ├── data.py               # SkinDataset, data augmentation (training) & deterministic eval transforms
│   ├── modeling.py           # Pretrained MobileNetV3 / EfficientNet backbones, custom head, checkpoint loading
│   ├── training.py           # PyTorch training loop, checkpoint validation, tiny-batch sanity test
│   ├── evaluation.py         # Per-class classification reports, confusion matrices, bootstrap intervals
│   ├── inference.py          # Production Predictor: Top-N predictions, clinical triage mapping, explainability hooks
│   ├── explainability.py     # GradCAM engine: activations/gradients on features[-1], OpenCV JET blending, 3-panel composite
│   ├── calibration.py        # Expected Calibration Error (ECE), Reliability Diagram plotting, Temperature Scaling
│   └── benchmark.py          # Model latency & CPU/GPU inference benchmarking
├── scripts/
│   └── verify_gradcam_and_calibration.py  # End-to-end verification across real dataset images
├── tests/
│   ├── test_logic.py                     # Data split, manifest, and metric unit tests (18 tests)
│   └── test_inference_and_gradcam.py     # Predictor, GradCAM, Triage, and Calibration tests (7 tests)
├── train.py                  # CLI training entry point
└── predict.py                # CLI inference entry point
```

---

## 3. How Trustworthiness & Reproducibility Are Enforced

| Criterion | Implementation in Code |
|---|---|
| **Zero Data Leakage** | `load_manifest` strictly verifies patient IDs across train, val, and test splits; class weights are computed solely on training labels; test data is guarded and evaluated once. |
| **Model Selection Metric** | Checkpoint selection monitors validation **Macro-F1** (not raw accuracy) to prioritize underrepresented malignant classes (`MEL`, `SCC`). |
| **Explainability Integrity** | Grad-CAM extracts gradients directly from the actual input tensor and forward-pass logits. It is documented as an **attentional visual explanation**, never as an autonomous lesion segmentation. |
| **Confidence Transparency** | Softmax scores are evaluated via Expected Calibration Error (ECE) and reliability diagrams. Raw model scores are explicitly documented as decision-support heuristics, not calibrated medical probabilities. |
| **Clinical Action Triage** | Implements evidence-based oncological screening tiers: **High Priority** (`MEL`, `BCC`, `SCC` malignant neoplasms), **Moderate Priority** (`ACK` pre-cancerous), and **Low Priority** (`NEV`, `SEK` benign). |

---

## 4. Quick Start & Execution

### Running Automated ML Tests
```powershell
.\.venv\Scripts\python -m pytest ml/tests -v
```

### Running Grad-CAM & Calibration Verification
```powershell
.\.venv\Scripts\python ml/scripts/verify_gradcam_and_calibration.py
```
Outputs are automatically written to `outputs/explainability/`:
- 3-panel composites: `gradcam_sample_{i}_{label}.png`
- Reliability diagram: `reliability_diagram.png`
- Verification audit: `verification_summary.json`

### CLI Model Inference
```powershell
.\.venv\Scripts\python ml/predict.py path/to/skin_photo.jpg --checkpoint runs/m1_mobilenetv3_class_weighted/best.pt
```

---

## 5. Verification Log & Empirical Milestones

- **PyTest Suite**: **25 / 25 Passed** in `ml/tests/`.
- **Recommended Checkpoint**: `runs/m1_mobilenetv3_class_weighted/best.pt` (MobileNetV3-Large).
- **Test Performance** ($N=332$ held-out images):
  - Accuracy: **61.45%**
  - Balanced Accuracy: **56.10%**
  - Macro F1-Score: **0.571**
  - Weighted F1-Score: **0.630**
  - Expected Calibration Error (ECE): **0.0775** ($7.75\%$)
- **Grad-CAM Visual Verification**: Evaluated on 5 real cases; heatmaps confirmed non-blank, non-saturated, and aligned with visible lesion boundaries.
- **Backend & UI Integration**: Connected to FastAPI backend (`/analyze`, `/heatmap`, `/predictions`) and the React Lavender Care dashboard.
