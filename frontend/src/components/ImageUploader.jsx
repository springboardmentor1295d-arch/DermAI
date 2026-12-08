import { useEffect, useRef, useState } from "react";
import { MAX_UPLOAD_MB, validateImageFile } from "../utils/imageValidation.js";
import { formatBytes } from "../utils/format.js";

// Select -> preview -> replace / remove. Reports only VALID files upward through onChange.
// An invalid pick shows a message and leaves the current image (if any) untouched.
export default function ImageUploader({ file, onChange, disabled = false }) {
  const inputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [message, setMessage] = useState("");

  // The preview is built from the file the user actually picked, and released when it changes.
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function handleSelect(event) {
    const picked = event.target.files && event.target.files[0];
    event.target.value = ""; // allows choosing the same file again later
    if (!picked) return;
    const result = validateImageFile(picked);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setMessage("");
    onChange(picked);
  }

  function handleRemove() {
    setMessage("");
    onChange(null);
  }

  function handleBrokenImage() {
    // The browser could not decode the file, so it is probably corrupted. The server checks again on upload.
    setMessage("This file could not be displayed as an image. It may be corrupted.");
    onChange(null);
  }

  return (
    <div className="uploader">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        onChange={handleSelect}
        disabled={disabled}
        hidden
      />
      {!file && (
        <button type="button" className="dropzone" onClick={() => inputRef.current.click()} disabled={disabled}>
          <span>Choose a JPEG or PNG image</span>
          <small>Up to {MAX_UPLOAD_MB} MB</small>
        </button>
      )}
      {file && (
        <div className="preview">
          {previewUrl && <img src={previewUrl} alt="Preview of the selected image" onError={handleBrokenImage} />}
          <div className="preview-info">
            <strong className="filename">{file.name}</strong>
            <span className="muted">
              {file.type} - {formatBytes(file.size)}
            </span>
            <div className="row">
              <button type="button" className="btn btn-secondary" onClick={() => inputRef.current.click()} disabled={disabled}>
                Replace
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleRemove} disabled={disabled}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
      <p className="field-error" role="alert">
        {message}
      </p>
    </div>
  );
}
