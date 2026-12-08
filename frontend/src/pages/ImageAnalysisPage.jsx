import { useCallback, useState } from "react";
import CaseReport from "../components/CaseReport.jsx";
import UploadPanel from "../components/UploadPanel.jsx";
import { analyzeCase, downloadCaseReport, uploadImage } from "../services/api.js";

function Metrics({ apiStatus }) {
  const status = apiStatus.status || apiStatus;
  const classifierLoaded = Boolean(apiStatus.classifier_loaded);
  const segmentationLoaded = Boolean(apiStatus.segmentation_loaded);
  return (
    <section className="metrics-grid" aria-label="Workspace status">
      <article className="metric-card">
        <div className="metric-label">API service <span className="metric-icon">⌁</span></div>
        <div className="metric-value"><span className={`metric-dot ${status}`} />{status === "checking" ? "Checking" : status === "online" ? "Online" : "Offline"}</div>
        <p>{status === "online" ? "Ready to receive an image" : "Cannot reach the backend API"}</p>
      </article>
      <article className="metric-card">
        <div className="metric-label">Image validation <span className="metric-icon">◇</span></div>
        <div className="metric-value">Enabled</div>
        <p>JPEG · PNG · WebP · up to 10 MB</p>
      </article>
      <article className="metric-card">
        <div className="metric-label">AI inference <span className="metric-icon">✳</span></div>
        <div className="metric-value">{classifierLoaded ? "Experimental" : segmentationLoaded ? "Segmentation only" : "Unavailable"}</div>
        <p>{classifierLoaded ? `MobileNetV2 ${apiStatus.confidence_calibrated ? "· temperature-scaled scores" : "· raw model scores"}` : segmentationLoaded ? "Tiny ISIC mask prototype" : "Classifier not loaded by the API"}</p>
      </article>
    </section>
  );
}

export default function ImageAnalysisPage({ apiStatus }) {
  const [notice, setNotice] = useState({ type: "info", message: "Choose an image to begin." });
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [uploadError, setUploadError] = useState("");

  async function handleDownloadReport(caseId) {
    try {
      const blob = await downloadCaseReport(caseId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = `dermai-case-${caseId.slice(0, 10)}.pdf`;
      link.click(); URL.revokeObjectURL(url);
    } catch (error) { setUploadError(error.message); }
  }

  const handleNotice = useCallback((nextNotice) => {
    setNotice(nextNotice);
    if (nextNotice.type !== "error") setUploadError("");
    setResult(null);
  }, []);

  async function handleSubmit(file) {
    if (!file || isUploading) return;
    setIsUploading(true);
    setResult(null);
    setUploadError("");
    setNotice({ type: "info", message: "Uploading and validating image…" });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);
    try {
      const uploaded = await uploadImage(file, controller.signal);
      setNotice({ type: "info", message: "Image stored. Running quality checks and configured model analysis…" });
      try {
        const analysis = await analyzeCase(uploaded.case_id, controller.signal);
        setResult({ ...uploaded, analysis });
        setNotice({ type: "success", message: analysis.status === "quality_complete_model_unavailable"
          ? "Image stored and quality analysis completed. No disease classifier is configured."
          : "Image stored and configured experimental analysis completed." });
      } catch (error) {
        setResult({ ...uploaded, analysisError: error.message });
        setNotice({ type: "success", message: "Image was stored; analysis could not be completed. Open case history to review it." });
      }
    } catch (error) {
      const message = error.name === "AbortError"
        ? "The upload timed out. Check your connection and try again."
        : error.message || "The upload could not be completed.";
      setUploadError(message);
      setNotice({ type: "error", message });
    } finally {
      window.clearTimeout(timer);
      setIsUploading(false);
    }
  }

  return (
    <>
      <section className="welcome-section">
        <div className="welcome-content">
          <div className="eyebrow"><span /> INTELLIGENT DERMATOLOGY</div>
          <h1>Skin imaging,<br /><em>made more intelligent.</em></h1>
          <p>Upload a skin image to validate its quality and submit it to the experimental DermAI analysis pipeline.</p>
          <a className="welcome-link" href="#upload-heading">Start new analysis <span>↗</span></a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-core"><span>+</span><small>IMAGE<br />RESEARCH</small></div>
          <i className="hero-node node-one" /><i className="hero-node node-two" /><i className="hero-node node-three" />
        </div>
      </section>

      <Metrics apiStatus={apiStatus} />

      <section className="workspace-grid" aria-label="Image upload and report">
        <UploadPanel
          onSubmit={handleSubmit}
          isUploading={isUploading}
          notice={notice}
          onNoticeClear={handleNotice}
        />
        <CaseReport result={result} error={uploadError} onDownloadReport={handleDownloadReport} />
      </section>

      <section className="notice-panel">
        <span className="notice-symbol">✳</span>
        <div>
          <strong>A responsible approach to skin health</strong>
          <p>DermAI is an experimental research prototype. Upload validation and any future model output are not medical diagnoses. Consult a qualified healthcare professional about skin concerns.</p>
        </div>
      </section>

      <footer className="page-footer">
        <span>© 2026 DermAI Research Prototype</span>
        <span>Research only · No diagnosis provided</span>
      </footer>
    </>
  );
}
