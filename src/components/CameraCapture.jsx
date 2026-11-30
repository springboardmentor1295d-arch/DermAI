import { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, Check, RefreshCw, X } from "lucide-react";

export default function CameraCapture({ onCapture, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [error, setError] = useState(null);
  const [streaming, setStreaming] = useState(false);
  const [facingMode, setFacingMode] = useState("environment"); // or "user"

  useEffect(() => {
    let active = true;

    async function initCamera() {
      try {
        setError(null);
        setStreaming(false);

        // Stop existing tracks if switching camera
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
        }

        const constraints = {
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = async () => {
            try {
              await videoRef.current.play();
              setStreaming(true);
            } catch (playErr) {
              console.warn("Autoplay was prevented:", playErr);
              setStreaming(true);
            }
          };
        }
      } catch (err) {
        console.error("Camera access error:", err);
        setError(
          err.name === "NotAllowedError"
            ? "Camera permission was denied. Please allow camera permissions in your browser bar."
            : "No camera detected or camera is currently in use by another app. You can also upload a photo."
        );
      }
    }

    initCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode]);

  function takeSnapshot() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    // Draw the current video frame onto canvas
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Failed to create snapshot from video stream.");
          return;
        }
        const file = new File([blob], `lesion_capture_${Date.now()}.png`, {
          type: "image/png",
        });
        onCapture(file);
        onClose();
      },
      "image/png",
      0.95
    );
  }

  function toggleCamera() {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(0, 0, 0, 0.85)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
      }}
    >
      <div
        className="card"
        style={{
          maxWidth: "560px",
          width: "100%",
          padding: "1.5rem",
          background: "var(--bg-card)",
          position: "relative",
          borderRadius: "var(--radius-lg)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Camera size={20} color="var(--accent-cyan)" />
            <h3 style={{ fontSize: "1.15rem", fontWeight: 700 }}>Live Lesion Camera Capture</h3>
          </div>
          <button
            type="button"
            className="btn-logout"
            onClick={onClose}
            style={{ padding: "4px" }}
          >
            <X size={20} />
          </button>
        </div>

        {error ? (
          <div style={{ textAlign: "center", padding: "2rem 1rem" }}>
            <AlertCircle size={36} color="var(--accent-rose)" style={{ marginBottom: "0.75rem" }} />
            <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: "1.25rem" }}>
              {error}
            </p>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close & Upload File Instead
            </button>
          </div>
        ) : (
          <div>
            <div
              style={{
                position: "relative",
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
                background: "#000",
                minHeight: "320px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: "100%",
                  maxHeight: "380px",
                  objectFit: "cover",
                  display: streaming ? "block" : "none",
                }}
              />

              {!streaming && (
                <div style={{ textAlign: "center", color: "var(--text-dim)" }}>
                  <RefreshCw size={28} className="spin" color="var(--accent-cyan)" style={{ marginBottom: "0.5rem" }} />
                  <p style={{ fontSize: "0.85rem" }}>Initializing camera stream...</p>
                </div>
              )}

              {/* Viewfinder Target Guide */}
              {streaming && (
                <div
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    transform: "translate(-50%, -50%)",
                    width: "220px",
                    height: "220px",
                    border: "2px dashed rgba(6, 182, 212, 0.75)",
                    borderRadius: "16px",
                    boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.35)",
                    pointerEvents: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <span style={{ fontSize: "0.75rem", color: "rgba(255, 255, 255, 0.8)", background: "rgba(0,0,0,0.5)", padding: "2px 8px", borderRadius: "4px" }}>
                    Center lesion here
                  </span>
                </div>
              )}

              {streaming && (
                <div style={{ position: "absolute", top: "12px", left: "12px", background: "rgba(0,0,0,0.6)", color: "var(--accent-emerald)", padding: "3px 8px", borderRadius: "9999px", fontSize: "0.75rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "5px" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "var(--accent-emerald)", display: "inline-block" }} />
                  <span>LIVE FEED</span>
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1.25rem" }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={toggleCamera}
                title="Switch front/back camera"
                style={{ fontSize: "0.85rem" }}
              >
                <RefreshCw size={14} />
                <span>Switch Camera</span>
              </button>

              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: "0.7rem 1.5rem", fontSize: "0.95rem" }}
                onClick={takeSnapshot}
                disabled={!streaming}
              >
                <Camera size={18} />
                <span>Capture Photo</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
