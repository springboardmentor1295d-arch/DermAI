import { useEffect, useRef, useState } from "react";
import { validateLocalFile } from "../api/cases.js";

export default function ImageUploader({ file, onFileChange, disabled }) {
  const [previewUrl, setPreviewUrl] = useState(null);
  const [localError, setLocalError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [cameraState, setCameraState] = useState("idle");
  const inputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraState]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    []
  );

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraState("idle");
  }

  async function startCamera() {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Live camera access is unavailable in this browser. Use the device camera button or choose an image."
      );
      return;
    }

    setCameraState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      streamRef.current = stream;
      setCameraState("active");
    } catch (error) {
      setCameraState("idle");
      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        setCameraError("Camera permission was denied. Allow camera access or choose an image.");
      } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        setCameraError("No camera was found. Connect a camera or choose an image.");
      } else {
        setCameraError("Could not start the camera. Check browser permissions or choose an image.");
      }
    }
  }

  function acceptFile(next) {
    const message = next ? validateLocalFile(next) : "";
    setLocalError(message || "");
    if (message) {
      onFileChange(null);
      return false;
    }
    onFileChange(next);
    return true;
  }

  function handleSelect(event) {
    const next = event.target.files?.[0] ?? null;
    const accepted = acceptFile(next);
    if (next) {
      setCameraError("");
      stopCamera();
    }
    if (!accepted) event.target.value = "";
  }

  async function handleCapture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("The camera is still starting. Wait a moment and try again.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError("Could not capture the photo. Please try again.");
          return;
        }
        const photo = new File([blob], `dermai-camera-${Date.now()}.jpg`, {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
        const message = validateLocalFile(photo);
        if (message) {
          setLocalError(message);
          return;
        }
        setLocalError("");
        setCameraError("");
        onFileChange(photo);
        stopCamera();
      },
      "image/jpeg",
      0.92
    );
  }

  function handleRemove() {
    setLocalError("");
    setCameraError("");
    onFileChange(null);
    if (inputRef.current) inputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  return (
    <div className="uploader">
      {!file && cameraState !== "active" ? (
        <div className="camera-actions">
          <button type="button" onClick={startCamera} disabled={disabled || cameraState === "starting"}>
            {cameraState === "starting" ? "Starting camera…" : "Open camera"}
          </button>
          <label className="file-btn">
            Take photo with device camera
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              onChange={handleSelect}
              disabled={disabled}
            />
          </label>
          <label className="file-btn">
            {file ? "Replace image" : "Choose existing image"}
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              onChange={handleSelect}
              disabled={disabled}
            />
          </label>
        </div>
      ) : null}
      {cameraState === "active" ? (
        <div className="camera-preview">
          <video ref={videoRef} autoPlay muted playsInline aria-label="Live camera preview" />
          <div className="camera-actions">
            <button type="button" onClick={handleCapture} disabled={disabled}>
              Capture photo
            </button>
            <button type="button" className="secondary" onClick={stopCamera} disabled={disabled}>
              Cancel camera
            </button>
          </div>
        </div>
      ) : null}
      {file ? (
        <div className="camera-actions">
          <label className="file-btn">
            Replace image
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              onChange={handleSelect}
              disabled={disabled}
            />
          </label>
          <button type="button" className="secondary" onClick={handleRemove} disabled={disabled}>
            Remove
          </button>
        </div>
      ) : null}
      {cameraError ? <p className="error" role="alert">{cameraError}</p> : null}
      {localError ? <p className="error">{localError}</p> : null}
      {previewUrl ? (
        <figure className="preview">
          <img src={previewUrl} alt="Selected lesion preview" />
          <figcaption>
            {file.name} · {(file.size / 1024).toFixed(1)} KB
          </figcaption>
        </figure>
      ) : (
        <p className="muted">
          No photo captured. Allow camera access, or choose a JPEG/PNG. Maximum size 10 MB.
        </p>
      )}
    </div>
  );
}
