import { useEffect, useRef, useState } from "react";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

function validateFile(file) {
  if (file.size === 0) return "This file is empty. Choose a readable image.";
  if (file.size > MAX_FILE_SIZE) return "The maximum image size is 10 MB.";
  if (file.type && !ALLOWED_TYPES.has(file.type)) {
    return "Unsupported format. Choose a JPEG, PNG, or WebP image.";
  }
  if (!file.type && !ALLOWED_EXTENSIONS.test(file.name)) {
    return "Unsupported format. Choose a JPEG, PNG, or WebP image.";
  }
  return null;
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 31V9m0 0-8 8m8-8 8 8" />
      <path d="M10 28v8a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3v-8" />
    </svg>
  );
}

function FileGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Z" />
      <path d="M13 3v7h7M8 15h8M8 18h5" />
    </svg>
  );
}

export default function UploadPanel({ onSubmit, isUploading, notice, onNoticeClear }) {
  const inputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function chooseFile(nextFile) {
    if (!nextFile || isUploading) return;
    const validationMessage = validateFile(nextFile);
    if (validationMessage) {
      onNoticeClear({ type: "error", message: validationMessage });
      if (inputRef.current) inputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
      return;
    }
    setFile(nextFile);
    onNoticeClear({
      type: "info",
      message: "Image ready. Select Upload image to validate and save it.",
    });
    if (inputRef.current) inputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  function handleChange(event) {
    chooseFile(event.target.files?.[0]);
  }

  function removeFile() {
    if (isUploading) return;
    setFile(null);
    onNoticeClear({ type: "info", message: "Choose an image to begin." });
    if (inputRef.current) inputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files?.[0]);
  }

  return (
    <section className="panel upload-panel" aria-labelledby="upload-heading">
      <div className="panel-heading">
        <div>
          <div className="section-kicker"><span>01</span> IMAGE INPUT</div>
          <h2 id="upload-heading">Upload skin image</h2>
          <p>Choose a clear image for validation and analysis.</p>
        </div>
        <span className="step-badge">STEP 01</span>
      </div>

      <label
        className={`drop-zone ${dragging ? "dragging" : ""} ${file ? "has-file" : ""}`}
        htmlFor="image-input"
        onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          id="image-input"
          className="visually-hidden"
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleChange}
          disabled={isUploading}
          aria-label="Choose a JPEG, PNG, or WebP image"
        />
        <input
          ref={cameraInputRef}
          className="visually-hidden"
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={handleChange}
          disabled={isUploading}
          aria-label="Take a JPEG, PNG, or WebP photo with the camera"
        />

        {file && previewUrl ? (
          <div className="preview-wrap">
            <img className="image-preview" src={previewUrl} alt={`Preview of ${file.name}`} />
            <span className="preview-chip"><span className="preview-chip-dot" /> Local preview</span>
            <span className="preview-overlay" />
            <span className="preview-name">{file.name}</span>
          </div>
        ) : (
          <div className="upload-prompt">
            <span className="upload-icon"><UploadIcon /></span>
            <strong>Drop your image here</strong>
            <span className="browse-line">or <span>browse files or use your camera on mobile</span></span>
            <small>JPEG, PNG, or WebP <i /> Up to 10 MB</small>
          </div>
        )}
      </label>

      {file && (
        <div className="selected-file">
          <span className="file-icon"><FileGlyph /></span>
          <span className="file-meta">
            <strong title={file.name}>{file.name}</strong>
            <small>{formatBytes(file.size)} <i /> {file.type.replace("image/", "").toUpperCase()}</small>
          </span>
          <button className="text-button" type="button" onClick={() => inputRef.current?.click()} disabled={isUploading}>
            Replace
          </button>
          <button className="icon-button" type="button" aria-label="Remove selected image" onClick={removeFile} disabled={isUploading}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}

      <div className={`feedback ${notice?.type || ""}`} role="status" aria-live="polite">
        <span className="feedback-icon" aria-hidden="true">
          {notice?.type === "error" ? "!" : notice?.type === "success" ? "✓" : "i"}
        </span>
        <span>{notice?.message || "Choose an image to begin."}</span>
      </div>

      <div className="upload-actions">
        <button
          className="secondary-button camera-button"
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={isUploading}
        >
          Take photo
        </button>
        {file && (
          <button className="secondary-button" type="button" onClick={removeFile} disabled={isUploading}>
            Remove image
          </button>
        )}
        <button
          className="primary-button upload-button"
          type="button"
          onClick={() => onSubmit(file)}
          disabled={!file || isUploading}
        >
          {isUploading ? <><span className="spinner" /> Processing…</> : <>Predict <span className="button-arrow">→</span></>}
        </button>
      </div>

      <div className="guideline">
        <span className="guideline-mark">✦</span>
        <p>Use a well-lit, in-focus image. Avoid faces or other identifying details where possible.</p>
      </div>
    </section>
  );
}
