# EfficientNet-B0 and MobileNetV3-Large comparison

Both models use the same patient-disjoint PAD-UFES-20 split. The held-out test split is evaluated after model selection and validation-only temperature fitting.

| Model | Accuracy | Balanced accuracy | Macro F1 | Weighted F1 | Test records | MEL support |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| EfficientNet-B0 | 0.486 | 0.498 | 0.445 | 0.496 | 346 | 5 |
| MobileNetV3-Large | 0.549 | 0.478 | 0.463 | 0.554 | 346 | 5 |

![Requested architecture comparison](../../reports/model_comparison/requested_architectures.png)

The test split contains only five MEL images. These scores are specific to this split and short training configuration; they do not establish clinical accuracy or generalization.

Per-model JSON metrics, class-wise reports, test predictions, confusion matrices, and training curves are in `../../reports/model_comparison/efficientnetb0/` and `../../reports/model_comparison/mobilenetv3large/`.
