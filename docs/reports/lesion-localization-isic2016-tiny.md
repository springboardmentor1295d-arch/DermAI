# DermAI lesion-localization prototype (ISIC 2016 tiny sample)

**Status:** Implemented and executed as a technical segmentation prototype. It is not integrated into DermAI's upload/API workflow and is not a clinical model.

## Dataset and annotation audit

The project workspace did not contain the likely PAD-UFES-20 target dataset. To exercise localization using verified spatial labels, this prototype uses a deterministic 20-pair sample from the official ISIC 2016 Task 1 training archive. ISIC describes 900 dermoscopic JPG images paired with 900 grayscale PNG lesion masks, and lists the dataset as CC0. The challenge describes clinician-created masks. The source task is lesion segmentation, so a compact U-Net is appropriate; image-level diagnoses alone would not support supervised mask training. ([ISIC 2016 Task 1](https://challenge.isic-archive.com/landing/2016/37/), [ISIC data and license](https://challenge.isic-archive.com/data/))

The sample was selected without replacement using seed `2026` from paired images whose JPEG compressed size is at most 0.25 MB. The local audit verified all 20 image/mask pairs decode and have matching dimensions. The sample contains 14 train, 3 validation, and 3 test images. Image sizes range across five dimensions, with 16 of 20 at 1024×768. No masks are empty. Source masks are binarized at grayscale value >=128 during preprocessing. Patient IDs are not provided in this challenge download, so the split is image-level and may not be patient-independent.

Detailed inventory: [ISIC sample source metadata](../../data/localization/isic2016_tiny/dataset-source.json), [pair and mask audit](isic2016_tiny_audit.json), and [split manifest](../../data/localization/isic2016_tiny/manifest.csv).

## Prototype and measured result

Implemented a compact U-Net with 224×224 RGB input scaled to [0,1] and nearest-neighbor binary mask resizing. Training-only augmentation uses flips and 90-degree rotations. The model was trained with binary cross-entropy plus soft Dice loss, Adam at 0.001, batch size 2, seed 2026, and a maximum of 8 epochs. It stopped after epoch 6; the checkpoint from epoch 2 was preserved by maximum validation thresholded Dice (0.5), with early stopping patience 4.

Held-out test results on **3 images**:

| Metric | Mean | Standard deviation |
|---|---:|---:|
| Dice | 0.586 | 0.380 |
| IoU | 0.510 | 0.358 |

Per-image results are in [test_metrics.json](../../reports/localization/isic2016_tiny/test_metrics.json) and [test_per_image.csv](../../reports/localization/isic2016_tiny/test_per_image.csv). The small test set has substantial variation: Dice scores are 0.757, 0.059, and 0.942. The near-zero case and visible background false positives in the gallery show that the model is not reliable. Validation itself contains only three images, so checkpoint selection is unstable. These numbers are pipeline-debug evidence only, not a fair benchmark or clinical-performance estimate.

![Held-out ISIC sample: red overlay is the predicted region; green outline is the reference mask](../../reports/localization/isic2016_tiny/test_overlays.png)

Training history: [loss and Dice plot](../../reports/localization/isic2016_tiny/training_history.png), [training configuration](../../reports/localization/isic2016_tiny/training_config.json).

Actual saved-checkpoint inference was run on held-out image `ISIC_0000002.jpg`. It returned an output mask at original size 1022×767, with threshold 0.5 and predicted foreground fraction 0.215: [predicted mask](../../reports/localization/isic2016_tiny/inference-mask.png). This output represents a segmentation prototype, not a diagnosis.

## Reproduce

From the repository root in PowerShell, install the ML dependencies if needed and run:

```powershell
python -m pip install -r backend/requirements-ml.txt
$env:PYTHONPATH = 'backend'
python backend/scripts/fetch_isic2016_sample.py --output data/localization/isic2016_tiny --samples 20 --max-image-mb 0.25 --seed 2026
python backend/scripts/train_localization_prototype.py --data-dir data/localization/isic2016_tiny --output-dir reports/localization/isic2016_tiny --model-path backend/models/localization/isic2016_tiny_unet.keras --epochs 8 --batch-size 2 --seed 2026
python backend/scripts/predict_lesion_mask.py data/localization/isic2016_tiny/images/ISIC_0000002.jpg --model backend/models/localization/isic2016_tiny_unet.keras --output reports/localization/isic2016_tiny/inference-mask.png
```

Training, evaluation, and inference were executed in this workspace. The current measured metrics and images above are already generated; rerunning replaces the trained artifacts. The fetcher uses official ISIC archive byte-range requests and resumes completed pairs.

## Workflow connection and limitations

The reusable module and inference script can load an image and produce a mask. Connecting this result to DermAI still requires an API endpoint, persistent localization artifact metadata, a model-version record, and a frontend display. The existing case/upload flow does not currently persist or retrieve segmentation results. The sample is dermoscopic, while the likely DermAI target PAD-UFES-20 contains smartphone clinical images; performance cannot be transferred between these domains. The PAD-UFES-20 publication describes clinical images and diagnostic metadata, not segmentation masks, and the project’s exact local copy remains absent/unverified. ([PAD-UFES-20 paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC7479321/))

For a defensible result, use the full official training set with a patient-aware split if identifiers can be obtained, or obtain patient/lesion-linked annotations for the target smartphone-photo domain; then tune only on validation data and evaluate once on a sufficiently large untouched test set. Keep localization clearly labeled as experimental and independent of diagnosis.

## Implemented versus designed

- **Implemented and run:** official sample fetcher, deterministic image-level manifest, image/mask preprocessing, compact U-Net training, best-validation-Dice checkpointing, early stopping, held-out Dice/IoU evaluation, visual overlay gallery, and saved-checkpoint inference.
- **Designed/documented only:** connection to DermAI case storage, API, and frontend; patient-level splitting; evaluation on the project's target smartphone-photo domain.
- **Not established:** reliable localization quality, generalization, clinical utility, or patient-independent evaluation.
