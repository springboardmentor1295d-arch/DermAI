import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api/client.js";
import ErrorBanner from "../components/ErrorBanner.jsx";

function MetricIcon({ id }) {
  if (id === "resolution") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 3H3v18h18V3z" />
        <path d="m3 9 6-6" />
        <path d="m3 15 12-12" />
        <path d="m3 21 18-18" />
      </svg>
    );
  }
  if (id === "sharpness") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="12" r="4" />
      </svg>
    );
  }
  if (id === "lighting") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="5" />
        <line x1="12" y1="1" x2="12" y2="3" />
        <line x1="12" y1="21" x2="12" y2="23" />
        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
        <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
        <line x1="1" y1="12" x2="3" y2="12" />
        <line x1="21" y1="12" x2="23" y2="12" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a10 10 0 0 1 0 20z" fill="currentColor" opacity="0.3" />
    </svg>
  );
}

// Extract real individual technical quality indicators from backend assessment
function getQualityMetricDetails(result) {
  if (!result || !result.measurements) return null;
  const m = result.measurements;
  const issues = result.issues || [];

  // 1. Resolution
  const hasResIssue = issues.some((i) => i.code === "low_resolution");
  const resStatus = hasResIssue ? "fail" : "pass";
  const resText = m.width && m.height ? `${m.width} × ${m.height} px` : "Sufficient";

  // 2. Sharpness & Focus (Laplacian Variance)
  const blurIssue = issues.find((i) => i.code === "possible_blur" || i.code === "slightly_soft");
  let blurStatus = "pass";
  let blurLabel = "Sharp Focus";
  if (blurIssue?.code === "possible_blur") {
    blurStatus = "fail";
    blurLabel = "Blurry / Out of Focus";
  } else if (blurIssue?.code === "slightly_soft") {
    blurStatus = "warn";
    blurLabel = "Slightly Soft";
  }
  const blurScore = m.blur_laplacian_variance != null ? `Score ${Math.round(m.blur_laplacian_variance)}` : blurLabel;

  // 3. Brightness & Exposure (Mean Grey)
  const lightIssue = issues.find(
    (i) =>
      i.code === "possible_underexposure" ||
      i.code === "possible_overexposure" ||
      i.code === "large_dark_region" ||
      i.code === "large_bright_region"
  );
  let lightStatus = "pass";
  let lightLabel = "Balanced";
  if (lightIssue?.code === "possible_underexposure") {
    lightStatus = "fail";
    lightLabel = "Too Dark";
  } else if (lightIssue?.code === "possible_overexposure") {
    lightStatus = "fail";
    lightLabel = "Overexposed / Glare";
  } else if (lightIssue) {
    lightStatus = "warn";
    lightLabel = "Shadows or Glare";
  }
  const lightScore = m.brightness_mean != null ? `${Math.round(m.brightness_mean)} / 255` : lightLabel;

  // 4. Contrast & Detail
  const contrastIssue = issues.find((i) => i.code === "low_contrast");
  let contrastStatus = "pass";
  let contrastLabel = "Optimal Spread";
  if (contrastIssue) {
    contrastStatus = "warn";
    contrastLabel = "Low Contrast";
  }
  const contrastScore = m.contrast_std != null ? `Spread ${Math.round(m.contrast_std)}` : contrastLabel;

  return [
    {
      id: "resolution",
      name: "Resolution",
      value: resText,
      sub: hasResIssue ? "Below 224px min" : "Meets size standard",
      status: resStatus,
    },
    {
      id: "sharpness",
      name: "Sharpness",
      value: blurScore,
      sub: blurLabel,
      status: blurStatus,
    },
    {
      id: "lighting",
      name: "Lighting",
      value: lightScore,
      sub: lightLabel,
      status: lightStatus,
    },
    {
      id: "contrast",
      name: "Contrast",
      value: contrastScore,
      sub: contrastLabel,
      status: contrastStatus,
    },
  ];
}

export default function ScanPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Steps: 1 = Capture, 2 = Quality Check, 3 = Analyze
  const [currentStep, setCurrentStep] = useState(1);
  const [captureMode, setCaptureMode] = useState("gallery"); // "camera" | "gallery"
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraLoading, setCameraLoading] = useState(false);

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  // Step 2: Quality Check states
  const [isCheckingQuality, setIsCheckingQuality] = useState(false);
  const [qualityResult, setQualityResult] = useState(null);
  const [qualityError, setQualityError] = useState("");

  // Step 3: Analysis states
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStatusText, setAnalysisStatusText] = useState("");
  const [analysisError, setAnalysisError] = useState(null);

  // Clean up camera stream on unmount or step change
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  // Connect video element to stream whenever camera becomes active or video node mounts
  const setVideoRef = useCallback((node) => {
    videoRef.current = node;
    if (node && streamRef.current) {
      node.srcObject = streamRef.current;
      node.onloadedmetadata = () => {
        node.play().catch((err) => console.warn("Camera video play error:", err));
      };
      node.play().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current.play().catch((err) => console.warn("Camera video play error:", err));
      };
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraLoading(false);
  }

  // --- Real Camera Access ---
  async function startCamera() {
    setCameraError("");
    setCameraLoading(true);
    setCaptureMode("camera");

    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is not supported by your browser or requires a secure connection (HTTPS / localhost). Please choose 'Upload from Gallery'."
      );
      setCameraLoading(false);
      return;
    }

    try {
      let stream;
      try {
        // Try environment camera with ideal dimensions
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
      } catch {
        // Fallback to default webcam/front camera (desktop laptops)
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
        });
      }

      streamRef.current = stream;
      setCameraActive(true);
      setCameraLoading(false);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch((err) => console.warn("Video play error:", err));
      }
    } catch (err) {
      console.warn("Camera access failed:", err);
      let msg = "Could not access camera. Please allow camera permissions or upload from gallery.";
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        msg = "Camera permission was denied. Please allow camera access in your browser's site settings or choose 'Upload from Gallery'.";
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        msg = "No camera found on this device. Please upload an image from your gallery.";
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        msg = "Camera is already in use by another app or browser tab. Please close other camera apps and try again.";
      }
      setCameraError(msg);
      setCameraActive(false);
      setCameraLoading(false);
    }
  }

  function handleSnapPhoto() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError("Failed to capture photo frame. Please try again or upload from gallery.");
          return;
        }
        const file = new File([blob], `skin_scan_${Date.now()}.jpg`, { type: "image/jpeg" });
        stopCameraStream();
        proceedWithFile(file);
      },
      "image/jpeg",
      0.95
    );
  }

  // --- File Upload / Gallery ---
  function handleGallerySelect(event) {
    const file = event.target.files?.[0];
    if (file) {
      const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
      if (!allowedTypes.includes(file.type)) {
        setCameraError("Unsupported image format. Please select a JPEG or PNG photo.");
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setCameraError("The selected photo exceeds the 10 MB limit. Please select a smaller photo.");
        return;
      }
      setCameraError("");
      stopCameraStream();
      proceedWithFile(file);
    }
  }

  function proceedWithFile(file) {
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setCurrentStep(2);
    runQualityCheck(file);
  }

  // --- Step 2: Quality Check API ---
  async function runQualityCheck(file) {
    setIsCheckingQuality(true);
    setQualityError("");
    setQualityResult(null);

    try {
      const res = await api.checkImageQuality(file);
      setQualityResult(res);
    } catch (err) {
      console.warn("Quality check error:", err);
      // Capture detailed report if provided by backend 422
      if (err.details && Array.isArray(err.details) && err.details.length > 0 && err.details[0].status) {
        setQualityResult(err.details[0]);
      } else {
        setQualityError(err.message || "Quality assessment could not be completed.");
      }
    } finally {
      setIsCheckingQuality(false);
    }
  }

  function handleRetake() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setQualityResult(null);
    setQualityError("");
    setAnalysisError(null);
    setCurrentStep(1);
    stopCameraStream();
  }

  // Memoized individual quality indicators based on real measurements
  const qualityMetrics = useMemo(() => getQualityMetricDetails(qualityResult), [qualityResult]);

  // --- Step 3: Analyze API ---
  async function handleContinueToAnalyze() {
    if (!selectedFile || isAnalyzing) return;

    // Enforce workflow gating: quality requirements must be met
    if (qualityResult && !qualityResult.analysis_allowed) {
      window.alert(
        qualityResult.message || "The photo does not meet technical quality requirements. Please retake the photo."
      );
      return;
    }

    setCurrentStep(3);
    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      // Step A: Create Case
      setAnalysisStatusText("Creating clinical case record...");
      const caseRes = await api.createCase();
      const caseId = caseRes.case_id;

      // Step B: Upload Image
      setAnalysisStatusText("Uploading high-resolution image to DermAI server...");
      const upRes = await api.uploadImage(caseId, selectedFile);
      const imageId = upRes.image?.image_id;

      // Step C: Run Inference & Grad-CAM
      setAnalysisStatusText("Running MobileNetV3 deep learning inference & generating Grad-CAM explainability...");
      await api.analyzeImage(caseId, imageId, 3);

      // Navigate to detailed report
      setAnalysisStatusText("Analysis complete! Loading diagnostic report...");
      setTimeout(() => {
        navigate(`/cases/${caseId}`);
      }, 400);
    } catch (err) {
      console.error("Analysis pipeline error:", err);
      setAnalysisError(err);
      setIsAnalyzing(false);
    }
  }

  return (
    <div className="scan-page-container">
      {/* Top Bar with Back, Title & Home */}
      <div className="scan-topbar">
        <button
          type="button"
          className="scan-nav-btn"
          onClick={() => (currentStep > 1 && !isAnalyzing ? handleRetake() : navigate("/"))}
          aria-label="Go back"
          title="Back"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
        </button>

        <h1 className="scan-main-title">Scan Your Skin</h1>

        <Link to="/" className="scan-nav-btn" aria-label="Go to home" title="Home">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
        </Link>
      </div>

      {/* 3-Step Progress Indicator */}
      <div className="scan-progress-bar" role="progressbar" aria-valuenow={currentStep} aria-valuemin="1" aria-valuemax="3">
        {/* Step 1 */}
        <div className={`scan-step-node ${currentStep >= 1 ? "active" : ""} ${currentStep > 1 ? "completed" : ""}`}>
          <div className="step-circle">{currentStep > 1 ? "✓" : "1"}</div>
          <span className="step-label">Capture</span>
        </div>

        <div className={`scan-step-line ${currentStep > 1 ? "filled" : ""}`} />

        {/* Step 2 */}
        <div className={`scan-step-node ${currentStep >= 2 ? "active" : ""} ${currentStep > 2 ? "completed" : ""}`}>
          <div className="step-circle">{currentStep > 2 ? "✓" : "2"}</div>
          <span className="step-label">
            <span className="step-label-full">Quality Check</span>
            <span className="step-label-short">Quality</span>
          </span>
        </div>

        <div className={`scan-step-line ${currentStep > 2 ? "filled" : ""}`} />

        {/* Step 3 */}
        <div className={`scan-step-node ${currentStep >= 3 ? "active" : ""}`}>
          <div className="step-circle">3</div>
          <span className="step-label">Analyze</span>
        </div>
      </div>

      {/* Main Card Viewport */}
      <div className="scan-card">
        {/* Step 1: Capture Phase */}
        {currentStep === 1 && (
          <div className="scan-step-content">
            {/* Mode Switcher: Open Camera vs Upload from Gallery */}
            <div className="scan-mode-tabs">
              <button
                type="button"
                className={`scan-mode-tab ${captureMode === "gallery" && !cameraActive ? "active" : ""}`}
                onClick={() => {
                  stopCameraStream();
                  setCaptureMode("gallery");
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                <span>Upload from Gallery</span>
              </button>

              <button
                type="button"
                className={`scan-mode-tab ${cameraActive ? "active" : ""}`}
                onClick={startCamera}
                disabled={cameraLoading}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>{cameraLoading ? "Opening..." : "Open Camera"}</span>
              </button>
            </div>

            {cameraError && (
              <div className="banner banner-error" style={{ marginBottom: "1rem" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: "-2px", marginRight: "6px" }}>
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                {cameraError}
              </div>
            )}

            {/* Viewfinder Window with Scanning Brackets */}
            <div className={`scan-viewfinder-box ${cameraActive ? "live-camera" : ""}`}>
              {/* Corner Brackets */}
              <div className="viewfinder-corner tl" />
              <div className="viewfinder-corner tr" />
              <div className="viewfinder-corner bl" />
              <div className="viewfinder-corner br" />

              {cameraActive ? (
                /* Live Camera Feed */
                <div className="viewfinder-live-wrap">
                  <video
                    ref={setVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="viewfinder-video"
                  />
                  <div className="viewfinder-scan-reticle" />
                  <div className="viewfinder-target-oval">
                    <span className="target-oval-label">Center lesion here</span>
                  </div>
                  <div className="viewfinder-guidance-banner">
                    <span>Hold 10–15 cm from skin • Steady hands</span>
                  </div>
                  <div className="viewfinder-live-beam" />
                </div>
              ) : (
                /* Gallery / Dropzone placeholder */
                <div
                  className="viewfinder-placeholder"
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  aria-label="Upload skin lesion photo"
                >
                  <div className="viewfinder-center-action">
                    <div className="viewfinder-cam-icon">
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                        <circle cx="12" cy="13" r="4" />
                      </svg>
                    </div>
                    <h3 className="viewfinder-prompt-title">Tap to take a photo</h3>
                    <p className="viewfinder-prompt-sub">or upload from device gallery</p>
                    <span className="viewfinder-format-badge">JPEG, PNG or WEBP • Max 10MB</span>
                  </div>
                </div>
              )}
            </div>

            {/* Hidden native file input for gallery */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              style={{ display: "none" }}
              onChange={handleGallerySelect}
            />

            {/* Camera Capture Controls when Camera is Active */}
            {cameraActive ? (
              <div className="scan-camera-controls">
                <button type="button" className="btn btn-secondary" onClick={stopCameraStream}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="scan-shutter-btn"
                  onClick={handleSnapPhoto}
                  title="Capture Photo"
                >
                  <div className="scan-shutter-inner" />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Gallery
                </button>
              </div>
            ) : (
              <div className="scan-gallery-actions">
                <button
                  type="button"
                  className="btn btn-lg"
                  onClick={() => fileInputRef.current?.click()}
                  style={{ minWidth: "200px" }}
                >
                  Choose from Gallery
                </button>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Quality Check Phase */}
        {currentStep === 2 && (
          <div className="scan-step-content">
            <div className="scan-viewfinder-box preview-active">
              {/* Corner Brackets */}
              <div className="viewfinder-corner tl" />
              <div className="viewfinder-corner tr" />
              <div className="viewfinder-corner bl" />
              <div className="viewfinder-corner br" />

              <img src={previewUrl} alt="Captured skin lesion" className="viewfinder-preview-img" />

              {/* Quality overlay tag */}
              <div className="viewfinder-quality-overlay">
                {isCheckingQuality ? (
                  <span className="badge badge-warning">
                    <span className="spinner-dot" /> Assessing Quality...
                  </span>
                ) : qualityResult?.status === "good_quality" ? (
                  <span className="badge badge-success">Good Technical Quality</span>
                ) : qualityResult?.status === "acceptable_quality" ? (
                  <span className="badge badge-warning" style={{ background: "#FEF3C7", color: "#92400E" }}>
                    Acceptable Quality
                  </span>
                ) : (
                  <span className="badge badge-danger" style={{ background: "#FEE2E2", color: "#991B1B" }}>
                    Poor Quality (Recapture Required)
                  </span>
                )}
              </div>
            </div>

            {/* Quality Feedback Message */}
            <div className="quality-feedback-banner">
              {isCheckingQuality ? (
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", color: "#6A5E8E" }}>
                  <span className="spinner-inline" />
                  <span>Evaluating image sharpness, brightness, contrast, and resolution...</span>
                </div>
              ) : qualityResult?.status === "good_quality" ? (
                <div className="quality-success-msg">
                  <span className="quality-check-circle">✓</span>
                  <div>
                    <strong>Optimal Technical Quality:</strong> {qualityResult.message || "The image passed technical quality checks. Suitable for deep learning inference."}
                  </div>
                </div>
              ) : qualityResult?.status === "acceptable_quality" ? (
                <div className="quality-warning-msg">
                  <span className="quality-warn-circle">!</span>
                  <div>
                    <strong>Acceptable Quality:</strong> {qualityResult.message || "The image is usable with minor issues. You can continue, or retake for higher precision."}
                  </div>
                </div>
              ) : (
                <div className="quality-error-msg">
                  <span className="quality-error-circle">✕</span>
                  <div>
                    <strong>Quality Standards Not Met:</strong> {qualityResult?.message || "Image quality is too low for reliable analysis. Please retake the photo."}
                  </div>
                </div>
              )}
            </div>

            {qualityError && (
              <div className="banner banner-warning" style={{ margin: "0.75rem 0" }}>
                <span>ℹ</span> {qualityError}
              </div>
            )}

            {/* Real Individual Quality Indicators */}
            {!isCheckingQuality && qualityMetrics && (
              <div className="quality-metrics-grid">
                {qualityMetrics.map((metric) => (
                  <div key={metric.id} className={`quality-metric-card status-${metric.status}`}>
                    <div className="quality-metric-header">
                      <span className="quality-metric-icon"><MetricIcon id={metric.id} /></span>
                      <span className="quality-metric-name">{metric.name}</span>
                      <span className={`quality-status-pill pill-${metric.status}`}>
                        {metric.status === "pass" ? "Pass" : metric.status === "warn" ? "Warning" : "Low"}
                      </span>
                    </div>
                    <div className="quality-metric-val">{metric.value}</div>
                    <div className="quality-metric-sub">{metric.sub}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Actionable Advice List if issues exist */}
            {!isCheckingQuality && qualityResult?.advice && qualityResult.advice.length > 0 && (
              <div className="quality-advice-box">
                <div className="quality-advice-title">Recommendations to improve photo quality:</div>
                <ul className="quality-advice-list">
                  {qualityResult.advice.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Documented Quality Limitations Note */}
            {!isCheckingQuality && qualityResult?.limitations && qualityResult.limitations.length > 0 && (
              <div className="quality-limitations-note">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: "2px" }}>
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
                <span>
                  {qualityResult.limitations[0]} This check evaluates technical photo suitability and does not diagnose skin conditions.
                </span>
              </div>
            )}

            {/* Quality Requirements Gating Warning */}
            {!isCheckingQuality && qualityResult && !qualityResult.analysis_allowed && (
              <div className="quality-blocked-notice">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: "2px" }}>
                  <polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <div>
                  <strong>Analysis Gated:</strong> Photo quality must meet minimum technical requirements before proceeding to deep learning prediction. Please retake a sharper photo.
                </div>
              </div>
            )}

            {/* Action Buttons: Retake vs Continue */}
            <div className="scan-action-buttons">
              <button
                type="button"
                className={`btn ${qualityResult && !qualityResult.analysis_allowed ? "btn-primary" : "btn-secondary"}`}
                onClick={handleRetake}
              >
                Retake Photo
              </button>

              <button
                type="button"
                className="btn btn-lg"
                onClick={handleContinueToAnalyze}
                disabled={isCheckingQuality || (qualityResult && !qualityResult.analysis_allowed)}
                title={
                  qualityResult && !qualityResult.analysis_allowed
                    ? "Photo does not meet quality requirements. Please retake the photo."
                    : "Proceed to AI skin analysis"
                }
              >
                {isCheckingQuality ? "Checking Quality..." : "Continue to Analyze"}
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Analyze Phase (Deep Learning Inference) */}
        {currentStep === 3 && (
          <div className="scan-step-content analysis-mode">
            <div className="scan-viewfinder-box analyzing-active">
              <div className="viewfinder-corner tl" />
              <div className="viewfinder-corner tr" />
              <div className="viewfinder-corner bl" />
              <div className="viewfinder-corner br" />

              <img src={previewUrl} alt="Analyzing skin lesion" className="viewfinder-preview-img analyzing" />
              <div className="viewfinder-active-scanner-line" />
            </div>

            {/* Loading Animation & Progress */}
            <div className="analysis-loading-box">
              <div className="analysis-spinner-ring" />
              <h3 className="analysis-heading">Analyzing Skin Lesion</h3>
              <p className="analysis-subtext">{analysisStatusText}</p>

              <div className="analysis-steps-list">
                <div className="analysis-step-item done">✓ Image preprocessed & normalized</div>
                <div className="analysis-step-item done">✓ Quality verified</div>
                <div className="analysis-step-item active">
                  <span className="pulse-dot" /> MobileNetV3 convolutional feature extraction
                </div>
                <div className="analysis-step-item">○ Grad-CAM attention heatmap overlay</div>
              </div>
            </div>

            {analysisError && (
              <div style={{ marginTop: "1.5rem", width: "100%", maxWidth: "540px" }}>
                <ErrorBanner error={analysisError} title="Analysis could not be completed." />
                <div style={{ display: "flex", gap: "1rem", justifyContent: "center", marginTop: "1rem" }}>
                  <button type="button" className="btn" onClick={handleContinueToAnalyze}>
                    Retry Analysis
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={handleRetake}>
                    Retake Photo
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Helpful Instructions & Tips Card (Matches mockup tile 3) */}
      <div className="scan-tips-card">
        <div className="scan-tips-left">
          <div className="tips-header-row">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: "0.4rem" }}>
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <h4 className="tips-title">Tips for a clear image:</h4>
          </div>
          <ul className="tips-checklist">
            <li>
              <span className="tip-bullet">✓</span> Use natural, even lighting (avoid harsh shadows)
            </li>
            <li>
              <span className="tip-bullet">✓</span> Keep the camera steady and hold 10–15 cm from skin
            </li>
            <li>
              <span className="tip-bullet">✓</span> Avoid blur, motion, or extreme angle tilts
            </li>
          </ul>
        </div>

        {/* Thumbnail reference sample */}
        <div className="scan-tips-sample">
          <div className="sample-thumbnail-box">
            <div className="sample-thumbnail-skin">
              <div className="sample-thumbnail-mole" />
            </div>
            <span className="sample-check-badge">✓</span>
          </div>
          <span className="sample-caption">Good Sample</span>
        </div>
      </div>
    </div>
  );
}
