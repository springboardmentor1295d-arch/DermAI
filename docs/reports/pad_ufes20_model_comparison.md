# DermAI — Baseline vs V2 Model Evaluation

## 1. Objective
Compare the baseline MobileNetV2 model with the experimental V2 model
using the same PAD-UFES-20 test split.

## 2. Dataset and evaluation
- Dataset: PAD-UFES-20
- Test images: 346
- Successfully evaluated: 346 for each model
- Image-processing failures: 0
- Classes: ACK, BCC, MEL, NEV, SCC, SEK

## 3. Results

| Metric | Baseline | V2 |
|---|---:|---:|
| Accuracy | 47.69% | 47.98% |
| Macro F1 | 0.3933 | 0.3876 |
| Weighted F1 | 0.4848 | 0.4876 |
| Misclassified images | 181 | 180 |

## 4. Observations
- V2 accuracy increased by approximately 0.29 percentage points.
- V2 weighted F1 increased slightly.
- V2 macro F1 decreased slightly, so overall class-balanced performance
  did not improve.
- Neither model correctly classified any of the five MEL test images.
- SCC performance remains weak and requires further investigation.

## 5. Limitations
- Only five MEL images occur in this test split, so performance for this
  class cannot be estimated reliably.
- Results apply to this test split and do not establish generalization
  to other datasets or real-world mobile images.
- These results are experimental and are not evidence of clinical safety
  or diagnostic accuracy.

## 6. Conclusion
V2 is not a clear overall improvement over the baseline. Keep both
versions for research comparison and investigate class imbalance,
data quality, and independent validation before selecting a final model.

DermAI is a research prototype. Its predictions are not medical diagnoses.

## 7. Artifacts
- Baseline metrics: outputs/evaluation_metrics.json
- V2 metrics: outputs_v2/evaluation_metrics.json
- Comparison table: outputs_v2/model_comparison.csv
- Comparison chart: outputs_v2/model_comparison.png
- V2 classification report: outputs_v2/classification_report.csv
- V2 confusion matrix: outputs_v2/confusion_matrix.csv
