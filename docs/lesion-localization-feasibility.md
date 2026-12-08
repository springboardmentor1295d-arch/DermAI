# DermAI lesion-localization feasibility

## Decision

**Status: a small supervised segmentation prototype is implemented and evaluated on an alternate public dataset; localization on DermAI's target dataset remains unverified.** The local project contains no `Dataset1/` or `Dataset2/` directory, images, downloaded target-dataset archive, or annotation files. The project code points to `Dataset1/preprocessed_224/{train,validation,test}_labeled.csv` and expects `patient_id`, `diagnostic`, `label_id`, and `preprocessed_path`, but those manifests are also absent. Therefore, target-domain image-to-annotation pairing and the presence of masks or boxes cannot be verified.

The class names and preparation code suggest PAD-UFES-20 as the likely `Dataset1`, but that is an **inference from the code**, not a confirmed local dataset selection. The six class codes are consistent with PAD-UFES-20.

## What the likely source documents

The PAD-UFES-20 publication describes 2,298 smartphone clinical images in PNG plus a CSV metadata file. Its listed metadata includes diagnostic class, patient/lesion/image identifiers, biopsy indicator, clinical features, and lesion diameters. It says images may have different sizes and lighting, and that the collection app lets users crop to a region of interest. The paper does not describe pixel masks, polygon contours, or box-coordinate annotations; the public Mendeley record lists an `images` folder and `metadata.csv`, not localization-label files. A crop made during image capture and two lesion diameter values are **not** a pixel-level mask or a localized rectangle.

This supports classification as the plausible task for the likely dataset. It does not prove the exact files in the user's unprovided download contain no extra annotations; that requires auditing the actual files.

## Annotation audit utility

Run the local audit after placing the dataset at the expected path:

```powershell
python backend\scripts\audit_localization_annotations.py Dataset1 --output docs\reports\localization-annotation-audit.json
```

The script inventories image extensions/counts, tabular columns, and candidate mask/polygon/box assets. A candidate is not accepted as ground truth until its encoding, coordinate conventions, pairing, and sample images have been manually checked. Its current audit result is in [localization-annotation-audit.json](reports/localization-annotation-audit.json).

## Justified alternative

To exercise the segmentation pipeline, a deterministic 20-pair sample from the official ISIC 2016 Task 1 image/mask training data was used. A compact U-Net was trained, tested on 3 held-out images, and run on a held-out image through the saved checkpoint. Mean test Dice was 0.586 (standard deviation 0.380) and mean IoU 0.510 (standard deviation 0.358). This tiny test set is unstable and the overlays show substantial errors; these results validate execution only. ISIC dermoscopy is not the same domain as PAD-UFES smartphone clinical photos.

For DermAI's likely target domain, keep localization out of the product prediction workflow until spatial annotations are verified or collected. Do not train or evaluate a detector/segmenter from diagnostic labels or lesion diameters.

The bundled classifier now produces a Grad-CAM **exploratory saliency visualization** to show image regions that influenced its score. It is not a lesion detector, segmentation mask, or validated explanation, and it must not be presented as a lesion boundary. Its clinical usefulness has not been validated.

For a true localization prototype, choose one of these paths after dataset confirmation:

1. Use a dataset with verified lesion masks and train/evaluate segmentation; or
2. obtain dermatologist-annotated masks/boxes for a representative subset of the target images, with an annotation protocol and independent quality review.

For masks, compare against held-out reference masks with Dice and intersection-over-union (IoU), plus visual overlays. For boxes, use a defined IoU threshold and average precision/mAP. Split at patient/lesion level where identifiers allow, and never use test annotations to tune thresholds.

## Workflow integration

The diagram below shows a future design boundary, not the currently implemented path.

```mermaid
flowchart LR
    A[User image] --> B[Upload API and validation]
    B --> C[Preserve original and record case/image IDs]
    C --> D[Versioned preprocessing]
    D --> E[Image classifier]
    D -. only with mask/box supervision .-> F[Optional localization model]
    E --> G[Prediction record: class and model version]
    F --> H[Localization artifact: mask/box and model version]
    G --> I[Case retrieval API and UI]
    H --> I
```

The current API persists a resized canonical JPEG and case/image metadata; it does not currently preserve the original upload, store predictions, or expose an analysis endpoint. Before localization integration, update the image asset design to retain an immutable original plus a processed derivative, record the transform needed to map output coordinates back to the original, and store localization output separately from the classification record. The UI should label any future localization as experimental and should not silently block or replace clinician review.

## Implemented versus designed

- **Implemented and run:** repeatable local annotation-candidate audit script; small ISIC 2016 data fetcher; U-Net segmentation prototype; held-out evaluation; visual overlay and saved-checkpoint inference. See [the executed prototype report](reports/lesion-localization-isic2016-tiny.md).
- **Documented only:** target-domain localization feasibility, API/case workflow integration, and appropriate future dataset/annotation requirements.
- **Not established:** patient-independent performance, meaningful benchmark performance, or localization on DermAI's likely PAD-UFES smartphone-photo target domain.

## Sources

- [PAD-UFES-20 dataset paper (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7479321/) — dataset composition, PNG/CSV format, identifiers, clinical metadata, image capture/cropping, and diagnostic labels.
- [PAD-UFES-20 original Mendeley Data record](https://data.mendeley.com/datasets/zr7vgbcyr2/1) — published file inventory (`images` and `csv/metadata.csv`) and dataset description.

## Assumptions and limitations

- PAD-UFES-20 is treated as the likely dataset because the existing preparation script labels `Dataset1` as PAD-UFES-20 and the model code uses the six matching diagnostic codes. This remains unconfirmed.
- The dataset paper and public record establish what the published package describes; they do not replace inspection of the exact local archive/version.
- Automated filename/header scans can miss unusual annotation encodings and can produce false candidates. Manual verification remains required.
