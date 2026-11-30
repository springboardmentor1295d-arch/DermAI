import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  FileImage,
  Layers,
  RefreshCw,
  Smartphone,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
} from "lucide-react";
import { analyzeCase, getCuratedSamples, uploadCase, validateLocalFile } from "../api/cases.js";
import { useAuth } from "../auth.jsx";
import CameraCapture from "../components/CameraCapture.jsx";

export default function UploadPage() {
  const navigate = useNavigate();
  const { isDoctor } = useAuth();
  const fileInputRef = useRef(null);
  const mobileCameraInputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [imageMeta, setImageMeta] = useState(null);
  const [modelChoice, setModelChoice] = useState("efficientnet");
  const [clientError, setClientError] = useState(null);
  const [samples, setSamples] = useState([]);
  const [loadingSamples, setLoadingSamples] = useState(false);

  const [showCameraModal, setShowCameraModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState("");
  const [submitError, setSubmitError] = useState(null);

  // Load curated dataset samples
  useEffect(() => {
    async function fetchSamples() {
      try {
        setLoadingSamples(true);
        const data = await getCuratedSamples();
        setSamples(data || []);
      } catch (err) {
        console.warn("Could not load samples:", err);
      } finally {
        setLoadingSamples(false);
      }
    }
    fetchSamples();
  }, []);

  // Clean up object URLs
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleFileSelection(selectedFile) {
    setClientError(null);
    setSubmitError(null);

    const validation = validateLocalFile(selectedFile);
    if (validation) {
      setClientError(validation);
      return;
    }

    setFile(selectedFile);
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);

    // Read image dimensions
    const img = new Image();
    img.onload = () => {
      setImageMeta({
        width: img.naturalWidth,
        height: img.naturalHeight,
        sizeMb: (selectedFile.size / (1024 * 1024)).toFixed(2),
      });
    };
    img.src = url;
  }

  function handleDrop(e) {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  }

  async function loadSampleImage(sample) {
    try {
      setClientError(null);
      const res = await fetch(sample.preview_url);
      const blob = await res.blob();
      const sampleFile = new File([blob], sample.img_id, { type: "image/png" });
      handleFileSelection(sampleFile);
    } catch (err) {
      setClientError(`Failed to load sample image: ${err.message}`);
    }
  }

  function removeFile() {
    setFile(null);
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setImageMeta(null);
    setClientError(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) {
      setClientError("Please select or capture a skin lesion image.");
      return;
    }

    try {
      setSubmitting(true);
      setSubmitError(null);

      setSubmitStep("Uploading image & executing technical quality checks...");
      const res = await uploadCase(file, modelChoice);

      setSubmitStep("Running deep learning inference & computing Grad-CAM...");
      try {
        await analyzeCase(res.case_id, modelChoice);
      } catch (infErr) {
        console.warn("Analysis follow-up:", infErr);
      }

      // Navigate straight to the diagnostic case station
      navigate(`/cases/${res.case_id}`);
    } catch (err) {
      setSubmitError(err.message || "Failed to upload and analyze image.");
      setSubmitting(false);
    }
  }

  // Clinicians only review & approve/reject cases from the queue — upload is patient-only
  if (isDoctor) {
    return (
      <div style={{ maxWidth: "600px", margin: "2.5rem auto", textAlign: "center" }}>
        <div className="card" style={{ padding: "2.5rem 1.5rem", border: "1px solid var(--accent-purple)" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              background: "rgba(139, 92, 246, 0.15)",
              color: "var(--accent-purple)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1.25rem",
            }}
          >
            <Stethoscope size={30} />
          </div>
          <h2 style={{ fontSize: "1.4rem", fontWeight: 700, marginBottom: "0.5rem" }}>
            Clinician Review & Approval Station
          </h2>
          <p style={{ color: "var(--text-muted)", fontSize: "0.925rem", lineHeight: "1.6", marginBottom: "1.5rem" }}>
            Image uploads are reserved for patient lesion intake. As an attending clinician, your role is to review, evaluate, and approve or overrule patient submissions waiting in the clinic queue.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            <Link
              to="/cases"
              className="btn btn-primary"
              style={{ background: "var(--accent-amber)", color: "#000", fontWeight: 700 }}
            >
              <Clock size={16} />
              <span>Open Approval Queue</span>
            </Link>
            <Link to="/dashboard" className="btn btn-secondary">
              <Activity size={16} />
              <span>Doctor Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "860px", margin: "0 auto" }}>
      {/* CAMERA MODAL */}
      {showCameraModal && (
        <CameraCapture
          onCapture={(capturedFile) => handleFileSelection(capturedFile)}
          onClose={() => setShowCameraModal(false)}
        />
      )}

      <div style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.02em" }}>
          {isDoctor ? "Clinical Ingest & Lesion Analysis" : "Scan Skin Lesion"}
        </h1>
        <p style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>
          {isDoctor
            ? "Submit a clinical photograph to run quality validation, CNN classification, and Grad-CAM explainability."
            : "Upload or photograph a mole/lesion. The AI will analyze the image and submit it to the clinician for official approval."}
        </p>
      </div>

      {/* SAMPLE QUICK PICKER */}
      {samples.length > 0 && !file && (
        <div className="card" style={{ marginBottom: "1.5rem", background: "rgba(6, 182, 212, 0.04)", borderColor: "rgba(6, 182, 212, 0.25)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "0.5rem" }}>
            <Sparkles size={16} color="var(--accent-cyan)" />
            <strong style={{ fontSize: "0.9rem", color: "var(--accent-cyan)" }}>
              1-Click Dataset Test: Choose a Real Patient Sample (PAD-UFES-20)
            </strong>
          </div>
          <p style={{ fontSize: "0.825rem", color: "var(--text-muted)" }}>
            Click any verified patient lesion below to instantly load it:
          </p>
          <div className="sample-chips">
            {samples.map((s) => (
              <button
                key={s.id}
                type="button"
                className="sample-chip"
                onClick={() => loadSampleImage(s)}
              >
                <FileImage size={14} color="var(--accent-cyan)" />
                <span>
                  <strong>{s.ground_truth}</strong> — {s.ground_truth_name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MAIN UPLOAD / CAPTURE CARD */}
      <div className="card">
        {/* MODEL SELECTION BAR */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "0.75rem", paddingBottom: "1rem", borderBottom: "1px solid var(--border-color)" }}>
          <div>
            <label className="form-label" style={{ marginBottom: "0.2rem" }}>Target Deep Learning CNN</label>
            <span style={{ fontSize: "0.75rem", color: "var(--text-dim)" }}>Architecture to compute predictions & Grad-CAM</span>
          </div>

          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="button"
              className={`btn ${modelChoice === "mobilenet" ? "btn-primary" : "btn-secondary"}`}
              style={{ fontSize: "0.825rem", padding: "0.4rem 0.85rem" }}
              onClick={() => setModelChoice("mobilenet")}
            >
              <Activity size={14} />
              <span>MobileNetV3-Large (Baseline)</span>
            </button>
            <button
              type="button"
              className={`btn ${modelChoice === "efficientnet" ? "btn-primary" : "btn-secondary"}`}
              style={{ fontSize: "0.825rem", padding: "0.4rem 0.85rem" }}
              onClick={() => setModelChoice("efficientnet")}
            >
              <Activity size={14} />
              <span>EfficientNet-B0</span>
            </button>
          </div>
        </div>

        {/* ERROR BANNERS */}
        {clientError && (
          <div style={{ padding: "0.75rem 1rem", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.3)", borderRadius: "var(--radius-sm)", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "8px", color: "var(--accent-rose)", fontSize: "0.875rem" }}>
            <AlertCircle size={16} />
            <span>{clientError}</span>
          </div>
        )}

        {submitError && (
          <div style={{ padding: "0.75rem 1rem", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.3)", borderRadius: "var(--radius-sm)", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "8px", color: "var(--accent-rose)", fontSize: "0.875rem" }}>
            <AlertCircle size={16} />
            <span>{submitError}</span>
          </div>
        )}

        {/* IMAGE PREVIEW MODE */}
        {file && previewUrl && (
          <div style={{ marginBottom: "1.5rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <strong style={{ fontSize: "0.95rem" }}>Selected Image Preview</strong>
              <button
                type="button"
                className="btn btn-danger"
                style={{ padding: "0.3rem 0.75rem", fontSize: "0.8rem" }}
                onClick={removeFile}
              >
                <Trash2 size={14} />
                <span>Remove</span>
              </button>
            </div>

            <div className="image-viewer">
              <img src={previewUrl} alt="Lesion Preview" />
            </div>

            {/* PRE-UPLOAD TECHNICAL CHECKS */}
            {imageMeta && (
              <div className="quality-grid">
                <div className="quality-box">
                  <div className="quality-metric-title">Resolution</div>
                  <div className="quality-metric-val">
                    {imageMeta.width} × {imageMeta.height}
                  </div>
                </div>
                <div className="quality-box">
                  <div className="quality-metric-title">File Size</div>
                  <div className="quality-metric-val">{imageMeta.sizeMb} MB</div>
                </div>
                <div className="quality-box">
                  <div className="quality-metric-title">Dimension Gate</div>
                  <div className="quality-metric-val" style={{ color: imageMeta.width >= 224 && imageMeta.height >= 224 ? "var(--accent-emerald)" : "var(--accent-rose)" }}>
                    {imageMeta.width >= 224 && imageMeta.height >= 224 ? "Pass (≥224px)" : "Warning (<224px)"}
                  </div>
                </div>
                <div className="quality-box">
                  <div className="quality-metric-title">Color Space</div>
                  <div className="quality-metric-val" style={{ color: "var(--accent-cyan)" }}>
                    RGB Target
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* DROPZONE / SELECTION CONTROLS */}
        {!file && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: "2px dashed var(--border-color)",
              borderRadius: "var(--radius-lg)",
              padding: "3.5rem 2rem",
              textAlign: "center",
              cursor: "pointer",
              background: "var(--bg-card-subtle)",
              transition: "all 0.2s ease",
            }}
          >
            {/* Standard file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg"
              style={{ display: "none" }}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleFileSelection(e.target.files[0]);
                }
              }}
            />

            {/* Native device camera input (mobile direct camera) */}
            <input
              ref={mobileCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: "none" }}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleFileSelection(e.target.files[0]);
                }
              }}
            />

            <div style={{ width: "64px", height: "64px", background: "rgba(6, 182, 212, 0.1)", color: "var(--accent-cyan)", borderRadius: "16px", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1.25rem" }}>
              <Upload size={30} />
            </div>

            <h3 style={{ fontSize: "1.15rem", fontWeight: 600, marginBottom: "0.4rem" }}>
              Drag & drop lesion image or use your camera
            </h3>
            <p style={{ color: "var(--text-muted)", fontSize: "0.875rem", marginBottom: "1.5rem" }}>
              Supports high-resolution PNG or JPEG formats up to 10 MB.
            </p>

            <div style={{ display: "flex", justifyContent: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                <FileImage size={16} />
                <span>Upload From File</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowCameraModal(true);
                }}
              >
                <Camera size={16} color="var(--accent-cyan)" />
                <span>Live Camera Viewfinder</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={(e) => {
                  e.stopPropagation();
                  mobileCameraInputRef.current?.click();
                }}
              >
                <Smartphone size={16} />
                <span>Device Camera App</span>
              </button>
            </div>
          </div>
        )}

        {/* SUBMIT BUTTON */}
        {file && (
          <div style={{ marginTop: "1.5rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              {submitting && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--accent-cyan)", fontSize: "0.85rem" }}>
                  <RefreshCw size={14} className="spin" />
                  <span>{submitStep}</span>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: "0.75rem" }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={removeFile}
                disabled={submitting}
              >
                Choose Different Image
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: "0.7rem 1.75rem", fontSize: "0.95rem" }}
                onClick={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <RefreshCw size={16} className="spin" />
                    <span>Analyzing Lesion...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>Scan & Submit For Review</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
