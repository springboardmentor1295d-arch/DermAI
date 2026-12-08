# DermAI milestone review

## Implemented

- FastAPI account registration/login with password hashes, signed expiring bearer tokens, patient default role, admin-only role assignment and case ownership checks.
- Authenticated upload, image/case retrieval, owner-scoped case history, persisted image-quality measurements, analysis endpoint and model-versioned result storage.
- React sign-in/registration, image upload/preview validation, progress and errors, analysis report, segmentation mask view, and private case history.
- Image decode/type/size validation, EXIF handling, RGB/224×224 preprocessing, model-specific tensor scales, and image-quality measurements.
- Reusable dataset quality/label/duplicate audit; patient-grouped split preparation, diagnostic class chart/gallery generation and MobileNetV2 training/evaluation scripts.
- PAD-UFES-20 source was located in the sibling `Dataset1` folder. Verified inventory, six-class distribution, image matching/quality artifacts, and patient-disjoint split manifests are included under `reports/dataset/pad_ufes20/`.
- The submission folder includes 2,298 prepared PAD-UFES-20 PNGs at 224×224, source metadata, attribution, and patient-disjoint 1,582/370/346 train/validation/test manifests. The original multi-gigabyte image archives are not included.
- PAD-UFES-20 baseline MobileNetV2 checkpoint and class map are bundled; the checkpoint has recorded held-out metrics and the API uses it when TensorFlow is installed.
- EfficientNet-B0 and MobileNetV3-Large ImageNet backbone files, locally reproducible training, trained checkpoints, and held-out reports are included. See `reports/cnn-architecture-comparison.md` and each architecture folder under `reports/model_comparison/`.
- Validation-only temperature scaling and a Grad-CAM sensitivity overlay are integrated. Analysis responses include ranked Top-3 and Top-5 experimental class scores. A protected case-history view includes class/status filters, two-case comparison, and PDF report download.
- Optional saved ISIC U-Net integration: authenticated analysis produces a real mask, stores it with model digest and returns it to the owner.

## Remaining limitations and research work

- The original PAD-UFES-20 image archives are not included, but the project now contains the prepared 224×224 images and required metadata. Retain the [official Mendeley Data record](https://data.mendeley.com/datasets/zr7vgbcyr2/1) attribution/license when redistributing them.
- The bundled baseline is weak: 47.69% accuracy and 0.3933 macro F1 on 346 patient-disjoint test images; it classified 0 of 5 melanoma test images correctly. Predictions are experimental research outputs, not a diagnosis or reliable screening result.
- The EfficientNet-B0 and MobileNetV3-Large handoff checkpoints use a short training run; reports describe their exact held-out results and class support. Only five MEL images are in the test set. Temperature scaling was fitted on validation data only; out-of-sample calibration and Grad-CAM usefulness remain unvalidated. Independent/clinical validation and production security/privacy controls (HTTPS, hardened secrets, encryption, retention/deletion and audit operations) require separate work. The current app is a local research prototype.
- The integrated segmentation checkpoint is a tiny dermoscopy model with a three-image held-out test set (Dice 0.586 ± 0.380). It is opt-in, unreliable and not a disease diagnosis.

## Verification

- Python compile and backend import passed.
- Vite production build passed.
- Synthetic dataset split test passed with no patient overlap and generated manifests/chart/gallery.
- Direct API-handler checks passed for auth, role grant, private case listing/retrieval/image, quality metrics, corrupt/unsupported/oversized upload handling and successful-case persistence.
- Optional U-Net inference returned a real PNG mask and persisted its model digest/mask key.
- The local sandbox blocks loopback sockets. Separately, the user demonstrated the app locally: sign-in/out, API connection, image upload, classifier results, Top-5 scores, completed case status, and a generated PDF report. The PDF was rendered and visually reviewed; its case values matched the app.
- Saved case history returned only the signed-in account's own three cases. The newer case shown in the user's other browser belonged to a different account, consistent with owner-scoped listing.
- The frontend production build passed after adding accessible labels to the responsive icon-only navigation. The user verified sign-in/out, upload/prediction, case history/comparison, and PDF download in Chrome Pixel device emulation at 412px; a physical-phone check remains open.
- Dockerfiles, Compose orchestration, an Nginx API proxy, and a persistent local volume have been added. Docker build and startup are not verified because Docker Desktop/the Docker CLI is unavailable in this workspace.
- A project snapshot at `output/Dermi_AI_project_backup_2026-12-08.zip` includes 2,524 files and passed a ZIP CRC check. Extraction/restore has not been verified. GitHub branch integration remains unverified; this workspace has no `.git` directory.
- No automated test files are currently present under `tests/`; earlier API-handler checks are recorded in `implementation-status.md`.
