# Submission notes

## Dataset and split

The project folder now contains the prepared PAD-UFES-20 images and metadata needed to run the supplied training workflow. The packaged split is patient-disjoint: 1,582 train, 370 validation, and 346 test images (961, 206, and 206 patients respectively). The six labels are ACK, BCC, MEL, NEV, SCC, and SEK. Only the validation split is used to select a checkpoint and fit temperature scaling; the test split is evaluated after those choices.

## Reconcile the supplied slide deck

The supplied `DERM AI PPT.pdf` was used as a project-specification/reference document. Its evaluation counts are inconsistent with the split bundled here: the deck refers to 1,640/329/329 split counts, and its results slide mentions 460 evaluation samples while the displayed confusion matrix is labeled N=329. The reproducible split manifests in this project contain 1,582/370/346 images. The deck's chart values therefore should not be presented as results from the checkpoints included in this folder. Use the generated model report JSON and charts for this project run.

## Interpretation limits

The test partition contains only five MEL images. A few predictions can change the class-specific metrics substantially; this dataset does not support a clinical claim about melanoma detection. Patient-level separation reduces one source of leakage, but it is not external validation. All model output and Grad-CAM images are experimental research artifacts, not a diagnosis.
