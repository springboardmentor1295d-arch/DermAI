# DermAI architecture

```mermaid
flowchart LR
    U[Patient / reviewer] --> FE[React + Vite frontend]
    FE -->|register / login| AUTH[FastAPI auth]
    AUTH --> DB[(SQLite users, roles)]
    FE -->|Bearer token + multipart image| API[FastAPI case API]
    API --> ACL[Owner and role authorization]
    ACL --> V[Decode, validate, orient, resize]
    V --> Q[Brightness, contrast, sharpness analysis]
    V --> FS[(Local canonical image storage)]
    Q --> DB
    ACL --> DB
    API -->|case ID, status| FE
    FE -->|POST /cases/id/analyze| API
    API --> CLS[Optional six-class classifier]
    API --> SEG[Optional tiny ISIC U-Net]
    CLS --> DB
    SEG -->|mask file + model digest| FS
    SEG --> DB
    FE -->|GET /cases /cases/id| API
    API --> DB
    API --> FE
```

## Upload-to-case flow

1. A user registers or signs in. Passwords are PBKDF2-HMAC-SHA256 hashes. The API issues a 12-hour signed bearer token; public registration always creates the `patient` role.
2. The frontend sends the selected image as the `image` multipart field with the bearer token. The backend independently validates content, format, size and dimensions.
3. The backend applies EXIF orientation, RGB conversion, and 224×224 resize. It provides the model-specific tensor scale selected by the checkpoint manifest and calculates descriptive brightness, contrast and sharpness measurements.
4. The canonical JPEG and case/image/quality records are committed to local storage/SQLite with the authenticated owner ID. Original filenames are discarded.
5. Case list, details, image retrieval and analysis verify ownership. Clinician/admin review is allowed only with those database roles; registration cannot self-assign a role. A local bootstrap script creates the first administrator.
6. Analysis returns recorded image-quality measurements. If configured, the classifier stores actual class scores and model digest. The optional ISIC U-Net returns and stores an actual lesion mask and digest. Both outputs remain explicitly experimental.

## Model boundary

The workspace contains a U-Net trained on a tiny 20-image ISIC 2016 dermoscopy sample. Its held-out test set has three images and measured Dice of 0.586 ± 0.380; it is unreliable and disabled by default. It can be enabled only as a localization demo. It does not classify disease.

The project includes the 2,298 prepared PAD-UFES-20 images, metadata, and patient-disjoint train/validation/test manifests. The requested EfficientNet-B0 and MobileNetV3-Large training workflows, checkpoints, validation-fitted temperature calibration, per-class test reports, and Grad-CAM sensitivity overlay are included. The test split contains five melanoma images, so its class metrics are highly uncertain. These models are experimental and this prototype is not a diagnostic tool.

## Implemented versus open

- **Implemented:** React sign-in/registration, protected case upload/list/retrieval, owner enforcement, admin-only role grants, image quality measurements, preprocessing, SQLite history, optional model adapters, and experimental segmentation persistence/display.
- **Open:** improve class-wise performance, independently evaluate calibration/explainability, and complete production identity/deployment hardening, encryption/retention/deletion and clinical validation.

SQLite and local disk are development storage. Keep the API bound to localhost and do not store real patient images. See the [API guide](W2.3-api.md), [data audit/training guide](W2.1-dataset-audit.md), and [implementation status](implementation-status.md).
