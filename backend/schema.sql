PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    created_at TEXT NOT NULL,
    disabled_at TEXT
);

CREATE TABLE IF NOT EXISTS roles (
    role_id TEXT PRIMARY KEY,
    role_name TEXT NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    role_id TEXT NOT NULL REFERENCES roles(role_id) ON DELETE RESTRICT,
    granted_at TEXT NOT NULL,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS cases (
    case_id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    status TEXT NOT NULL CHECK (status IN (
        'uploaded', 'validated', 'processing', 'completed', 'failed'
    )),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    failure_code TEXT
);

CREATE TABLE IF NOT EXISTS image_assets (
    image_id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL UNIQUE REFERENCES cases(case_id) ON DELETE CASCADE,
    storage_key TEXT NOT NULL UNIQUE,
    sha256 TEXT NOT NULL,
    source_format TEXT NOT NULL,
    source_width INTEGER NOT NULL CHECK (source_width > 0),
    source_height INTEGER NOT NULL CHECK (source_height > 0),
    processed_width INTEGER NOT NULL,
    processed_height INTEGER NOT NULL,
    byte_size INTEGER NOT NULL CHECK (byte_size > 0),
    preprocessing_version TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS predictions (
    prediction_id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
    predicted_class TEXT NOT NULL,
    model_score REAL,
    model_version TEXT NOT NULL,
    preprocessing_version TEXT NOT NULL,
    confidence_calibrated INTEGER NOT NULL DEFAULT 0 CHECK (confidence_calibrated IN (0, 1)),
    experimental_only INTEGER NOT NULL DEFAULT 1 CHECK (experimental_only IN (0, 1)),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS prediction_scores (
    prediction_id TEXT NOT NULL REFERENCES predictions(prediction_id) ON DELETE CASCADE,
    class_code TEXT NOT NULL,
    score REAL NOT NULL,
    raw_score REAL,
    PRIMARY KEY (prediction_id, class_code)
);

CREATE TABLE IF NOT EXISTS prediction_explanations (
    explanation_id TEXT PRIMARY KEY,
    prediction_id TEXT NOT NULL REFERENCES predictions(prediction_id) ON DELETE CASCADE,
    storage_key TEXT NOT NULL UNIQUE,
    explanation_type TEXT NOT NULL DEFAULT 'gradcam',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quality_checks (
    quality_id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
    source_width INTEGER NOT NULL,
    source_height INTEGER NOT NULL,
    exif_orientation INTEGER,
    brightness_mean REAL NOT NULL,
    contrast_stddev REAL NOT NULL,
    sharpness_laplacian_variance REAL NOT NULL,
    flags_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS localization_results (
    localization_id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
    model_version TEXT NOT NULL,
    mask_storage_key TEXT NOT NULL,
    threshold REAL NOT NULL,
    lesion_fraction REAL NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cases_user_created
    ON cases(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cases_status
    ON cases(status);
CREATE INDEX IF NOT EXISTS idx_predictions_case_created
    ON predictions(case_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quality_case_created
    ON quality_checks(case_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_localization_case_created
    ON localization_results(case_id, created_at DESC);
