# PAD-UFES-20 suitability for DermAI

## Summary

PAD-UFES-20 is suitable for **exploratory research on six-class classification from clinical smartphone images**. It is not sufficient by itself to establish a safe screening or diagnostic product. This project uses a patient-disjoint 1,582/370/346 train/validation/test split and records its limitations below.

| Checklist item | Evidence in this project | Assessment |
| --- | --- | --- |
| Public source and privacy | The source dataset is publicly released. The metadata includes patient and lesion IDs plus clinical/demographic attributes; the distributed file has no names. | Treat as pseudonymized sensitive health data, not anonymous data. Keep local access controlled and avoid sharing user-uploaded images. |
| Clinical/mobile images | The source paper describes clinical lesion images captured with different smartphone devices, with variation in image size, resolution, and lighting. | Relevant to mobile-image research; source images and device conditions still differ from future deployment populations. |
| Number of images | 2,298 records/images. | Adequate for a prototype, small for robust clinical generalization. |
| Patients and lesions | 1,373 unique patients and 1,641 unique lesions. There are 407 repeated patient/lesion pairs, so multiple images may represent one lesion. | Group evaluation by patient; the included manifests have no patient overlap across splits. |
| Diagnosis classes and balance | ACK 730 (31.77%); BCC 845 (36.77%); MEL 52 (2.26%); NEV 244 (10.62%); SCC 192 (8.36%); SEK 235 (10.23%). | Strong imbalance, especially MEL. The held-out split has only five MEL images. |
| Ground-truth quality | The source paper reports 58.4% biopsy-proven overall and all cancer cases biopsy-proven. In the local metadata, `biopsed=True` for 1,342/2,298 rows: ACK 178/730 (24.4%), BCC 845/845, MEL 52/52, NEV 60/244 (24.6%), SCC 192/192, SEK 15/235 (6.4%). | Confirmation strength differs by class. The non-biopsied benign labels should not be treated as equivalent to histopathology. |
| Segmentation annotations | PAD-UFES-20 has no pixel-level lesion masks in this project. A separate 20-image ISIC 2016 sample has masks, split 14/3/3, with no patient IDs. | The PAD data cannot train supervised lesion segmentation. The tiny ISIC model is a demonstration only. |
| Skin-tone information | Source metadata field is spelled `fitspatrick`. 804/2,298 (35.0%) values are missing. Values: I 153, II 876, III 392, IV 62, V 10, VI 1. | Coverage is incomplete and types IV–VI total only 73 records (3.2%). No fairness or subgroup-performance claim is supported. |
| Image-quality variation | Source paper reports varied phone devices, dimensions, and lighting. Project audit outputs include image matching/quality CSVs and distribution plots; prepared model inputs are 224×224. | Preprocessing is implementable, but recorded brightness/contrast/sharpness values are descriptive and not clinical quality thresholds. |
| Metadata | 26 fields include diagnostic label, patient/lesion/image IDs, biopsy flag, age, gender, Fitzpatrick field, lesion region/diameters, history and symptom fields. `metadata_coverage.json` records per-field missingness. | Useful for exploratory multimodal research. Missingness and potential demographic bias need careful handling. |
| Suitable for preprocessing | Decode/format checks, EXIF orientation, RGB conversion, 224×224 resizing, and model-specific normalization are implemented. | Yes, for the included model experiments. |
| Suitable for classification | Six verified label codes and patient-disjoint manifests are available. | Exploratory classification only; weak held-out results and small subgroup support prevent clinical claims. |
| Suitable for XAI | Grad-CAM can be generated for model sensitivity. | There are no reference explanations or validated lesion boundaries for the classifier; XAI usefulness remains unvalidated. |
| Suitable for risk/severity | No risk, urgency, severity, or treatment-outcome target is defined for this workflow. | Not suitable for a risk/severity milestone without a separately specified outcome and validated labels. |
| License and access | Local attribution records the Mendeley Data Version 1 DOI and CC BY 4.0. Prepared images and metadata are included; original multi-gigabyte archives are not. | Retain attribution and license when redistributing. |

## Overall suitability for DermAI

**Suitable for a reproducible academic prototype using clinical smartphone images, image preprocessing experiments, and patient-level six-class model comparisons. Not suitable as evidence of diagnostic safety, melanoma screening performance, fairness across skin tones, validated explanations, lesion segmentation on PAD-UFES-20, or risk/severity assessment.**

Important model context: the held-out split contains five MEL images, and the bundled MobileNetV2 baseline correctly classified 0 of those 5. Independent external and clinical validation is still required. Do not use the model for clinical decisions.

## Reproducible metadata coverage artifacts

Run `python backend/scripts/audit_metadata_coverage.py` from the project root. It writes:

- `reports/dataset/pad_ufes20/metadata_coverage.json` — missingness counts and percentages for all 26 columns, plus `fitspatrick` value counts.
- `reports/dataset/pad_ufes20/fitspatrick_by_diagnostic.csv` — skin-tone-field coverage by diagnostic class.

The script reports the supplied field values as-is. It does not validate the measurement method or estimate model fairness.

## Sources

- Pacheco et al. (2020), [PAD-UFES-20: a skin lesion dataset composed of patient data and clinical images collected from smartphones](https://pmc.ncbi.nlm.nih.gov/articles/PMC7479321/).
- [PAD-UFES-20, Mendeley Data Version 1](https://data.mendeley.com/datasets/zr7vgbcyr2/1). Preserve the dataset attribution and CC BY 4.0 terms when redistributing.
