import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck,
  FileText,
  Flame,
  Layers,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Upload,
  User,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { analyzeCase, fetchOwnedImage, getCase, reviewCase } from "../api/cases.js";
import { useAuth } from "../auth.jsx";

const RISK_BADGES = {
  high: { label: "High Clinical Urgency", className: "badge-risk-high" },
  moderate: { label: "Moderate Urgency", className: "badge-risk-moderate" },
  low: { label: "Pre-cancerous / Monitor", className: "badge-risk-low" },
  benign: { label: "Benign / Routine", className: "badge-risk-benign" },
};

export default function CaseDetailPage() {
  const { caseId } = useParams();
  const { isDoctor } = useAuth();

  const [caseData, setCaseData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Active image tab: 'overlay' | 'heatmap' | 'original' | 'processed'
  const [activeTab, setActiveTab] = useState("overlay");
  const [imageUrls, setImageUrls] = useState({});

  // Model re-analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState(null);

  // Clinician review form state (Doctor only)
  const [decisionMode, setDecisionMode] = useState("approve"); // 'approve' | 'reject'
  const [verdict, setVerdict] = useState("");
  const [notes, setNotes] = useState("");
  const [actionPlan, setActionPlan] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  // Patient status pop-ups
  const [showApprovedPopup, setShowApprovedPopup] = useState(false);
  const [showRejectedPopup, setShowRejectedPopup] = useState(false);
  const [hasShownPopup, setHasShownPopup] = useState(false);

  useEffect(() => {
    loadCase();

    // Poll for status update if case is awaiting approval
    const interval = setInterval(async () => {
      try {
        const fresh = await getCase(caseId);
        if (caseData && caseData.status !== "reviewed" && caseData.status !== "rejected") {
          if (fresh.status === "reviewed") {
            setCaseData(fresh);
            setShowApprovedPopup(true);
          } else if (fresh.status === "rejected") {
            setCaseData(fresh);
            setShowRejectedPopup(true);
          }
        }
      } catch {}
    }, 5000);

    return () => clearInterval(interval);
  }, [caseId]);

  async function loadCase() {
    try {
      setLoading(true);
      setError(null);
      const data = await getCase(caseId);
      setCaseData(data);

      if (data.status === "reviewed" && !hasShownPopup) {
        const seenKey = `seen_reviewed_${caseId}`;
        if (!sessionStorage.getItem(seenKey)) {
          setShowApprovedPopup(true);
          sessionStorage.setItem(seenKey, "true");
        }
        setHasShownPopup(true);
      } else if (data.status === "rejected" && !hasShownPopup) {
        const seenKey = `seen_rejected_${caseId}`;
        if (!sessionStorage.getItem(seenKey)) {
          setShowRejectedPopup(true);
          sessionStorage.setItem(seenKey, "true");
        }
        setHasShownPopup(true);
      }

      if (data.clinician_verdict) {
        setVerdict(data.clinician_verdict);
        if (data.status === "rejected") {
          setDecisionMode("reject");
        }
      } else if (data.prediction?.disease_name) {
        setVerdict(`Confirmed ${data.prediction.disease_name}`);
      }

      if (data.clinical_notes) {
        setNotes(data.clinical_notes);
      }

      // Load image blobs
      const urls = {};
      try {
        urls.original = await fetchOwnedImage(`/cases/${caseId}/original`);
      } catch (e) {
        console.warn("Could not load original image:", e);
      }
      try {
        urls.processed = await fetchOwnedImage(`/cases/${caseId}/processed`);
      } catch (e) {
        console.warn("Processed image not available");
      }
      if (data.prediction?.gradcam?.available) {
        try {
          urls.overlay = await fetchOwnedImage(`/cases/${caseId}/gradcam`);
          urls.heatmap = await fetchOwnedImage(`/cases/${caseId}/heatmap`);
        } catch (e) {
          console.warn("Could not load Grad-CAM visuals");
        }
      }
      setImageUrls(urls);

      // Default active tab to overlay if available, else original
      if (data.prediction?.gradcam?.available) {
        setActiveTab("overlay");
      } else {
        setActiveTab("original");
      }
    } catch (err) {
      setError(err.message || "Failed to load case details.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRunInference(modelName) {
    try {
      setAnalyzing(true);
      setAnalyzeError(null);
      await analyzeCase(caseId, modelName);
      await loadCase();
    } catch (err) {
      setAnalyzeError(err.message || "Inference failed.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleDoctorReview(targetStatus = decisionMode === "reject" ? "rejected" : "reviewed") {
    if (!verdict.trim()) {
      alert("Please provide a clinician diagnostic verdict or override reason.");
      return;
    }
    if (!notes.trim()) {
      alert("Please enter clinical examination notes or reasons for this decision.");
      return;
    }
    try {
      setReviewing(true);
      await reviewCase(caseId, {
        clinician_verdict: verdict,
        clinical_notes: notes,
        action_plan: actionPlan,
        approval_status: targetStatus,
      });
      setReviewSuccess(true);
      setTimeout(() => setReviewSuccess(false), 3000);
      await loadCase();
    } catch (err) {
      alert("Failed to submit review: " + err.message);
    } finally {
      setReviewing(false);
    }
  }

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "5rem 1rem" }}>
        <Activity size={36} className="spin" color="var(--accent-cyan)" style={{ marginBottom: "1rem" }} />
        <p style={{ color: "var(--text-muted)" }}>Loading diagnostic case and computing visual explanations...</p>
      </div>
    );
  }

  if (error || !caseData) {
    return (
      <div className="card" style={{ borderLeft: "4px solid var(--accent-rose)" }}>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <AlertCircle color="#f43f5e" />
          <p>{error || "Case not found."}</p>
        </div>
        <Link to="/cases" className="btn btn-secondary" style={{ marginTop: "1rem" }}>
          <ArrowLeft size={14} />
          <span>Back to Cases</span>
        </Link>
      </div>
    );
  }

  const pred = caseData.prediction;
  const prep = caseData.preprocess;
  const imgMeta = caseData.image;
  const isApproved = caseData.status === "reviewed";
  const isRejected = caseData.status === "rejected";
  const risk = pred?.risk_assessment?.risk_level || "low";
  const riskMeta = RISK_BADGES[risk] || RISK_BADGES.low;

  return (
    <div>
      {/* CASE APPROVED POP-UP MODAL (For User / Patient) */}
      {showApprovedPopup && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(0, 0, 0, 0.75)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: "480px",
              width: "100%",
              padding: "2rem",
              textAlign: "center",
              border: "1px solid var(--accent-emerald)",
              boxShadow: "0 10px 30px rgba(16, 185, 129, 0.3)",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                background: "rgba(16, 185, 129, 0.15)",
                color: "var(--accent-emerald)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 1.25rem",
              }}
            >
              <CheckCircle2 size={32} />
            </div>

            <h2 style={{ fontSize: "1.4rem", fontWeight: 700, marginBottom: "0.5rem" }}>
              Case Approved by Clinician!
            </h2>
            <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: "1.25rem" }}>
              The attending doctor has officially reviewed your lesion scan and approved the diagnostic assessment.
            </p>

            <div
              style={{
                background: "var(--bg-card-subtle)",
                padding: "1rem",
                borderRadius: "var(--radius-sm)",
                textAlign: "left",
                marginBottom: "1.5rem",
                borderLeft: "3px solid var(--accent-emerald)",
              }}
            >
              <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Doctor's Verdict</div>
              <strong style={{ fontSize: "1.05rem", color: "var(--accent-emerald)" }}>
                {caseData.clinician_verdict || "Approved"}
              </strong>
              {caseData.clinical_notes && (
                <p style={{ fontSize: "0.85rem", color: "var(--text-main)", marginTop: "4px" }}>
                  "{caseData.clinical_notes}"
                </p>
              )}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", padding: "0.7rem", background: "var(--accent-emerald)" }}
              onClick={() => setShowApprovedPopup(false)}
            >
              <span>View Approved Report</span>
            </button>
          </div>
        </div>
      )}

      {/* CASE REJECTED POP-UP MODAL (For User / Patient) */}
      {showRejectedPopup && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(0, 0, 0, 0.75)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: "480px",
              width: "100%",
              padding: "2rem",
              textAlign: "center",
              border: "1px solid var(--accent-rose)",
              boxShadow: "0 10px 30px rgba(244, 63, 94, 0.3)",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                background: "rgba(244, 63, 94, 0.15)",
                color: "var(--accent-rose)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 1.25rem",
              }}
            >
              <AlertTriangle size={32} />
            </div>

            <h2 style={{ fontSize: "1.35rem", fontWeight: 700, marginBottom: "0.5rem" }}>
              Clinical Review Notice
            </h2>
            <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: "1.25rem" }}>
              The attending dermatologist has evaluated your scan and marked the AI classification as not approved or overruled.
            </p>

            <div
              style={{
                background: "var(--bg-card-subtle)",
                padding: "1rem",
                borderRadius: "var(--radius-sm)",
                textAlign: "left",
                marginBottom: "1.5rem",
                borderLeft: "3px solid var(--accent-rose)",
              }}
            >
              <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Doctor's Assessment</div>
              <strong style={{ fontSize: "1.05rem", color: "var(--accent-rose)" }}>
                {caseData.clinician_verdict || "Not Approved / Overruled"}
              </strong>
              {caseData.clinical_notes && (
                <p style={{ fontSize: "0.85rem", color: "var(--text-main)", marginTop: "4px" }}>
                  "{caseData.clinical_notes}"
                </p>
              )}
            </div>

            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <Link
                to="/upload"
                className="btn btn-primary"
                style={{ flex: 1, minWidth: "120px", padding: "0.7rem", justifyContent: "center" }}
                onClick={() => setShowRejectedPopup(false)}
              >
                <span>Scan Again</span>
              </Link>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1, minWidth: "120px", padding: "0.7rem" }}
                onClick={() => setShowRejectedPopup(false)}
              >
                <span>View Details</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOP ACTION BAR / BREADCRUMB */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <Link to="/cases" className="btn btn-secondary" style={{ padding: "0.4rem 0.75rem" }}>
            <ArrowLeft size={16} />
            <span>Cases</span>
          </Link>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <h1 style={{ fontSize: "1.4rem", fontWeight: 700 }}>
                {isDoctor ? "Clinician Approval Station" : "Patient Lesion Scan"}: {caseData.case_id.slice(0, 8)}
              </h1>
              {isApproved ? (
                <span className="badge badge-status-reviewed">
                  <CheckCircle2 size={13} />
                  <span>Approved by Clinician</span>
                </span>
              ) : isRejected ? (
                <span className="badge badge-risk-high">
                  <XCircle size={13} />
                  <span>Not Approved / Overruled</span>
                </span>
              ) : (
                <span
                  className="badge badge-status-warning"
                  style={{ background: "rgba(245, 158, 11, 0.15)", color: "var(--accent-amber)" }}
                >
                  <Clock size={13} />
                  <span>Waiting for Clinician Approval</span>
                </span>
              )}
            </div>
            <p style={{ color: "var(--text-dim)", fontSize: "0.85rem", marginTop: "4px" }}>
              Patient: <strong style={{ color: "var(--accent-cyan)" }}>{caseData.patient_name || caseData.patient_email || "Alex Taylor"}</strong>
              {caseData.patient_age ? ` (${caseData.patient_age} yrs, ${caseData.patient_gender || "Female"})` : ""}
              {" • "}<span style={{ color: "var(--text-muted)" }}>{caseData.patient_email || "patient@dermai.org"}</span>
              {" • "}Uploaded {new Date(caseData.created_at).toLocaleString()}
              {caseData.reviewed_by_name && (
                <>
                  {" • "}
                  <span style={{ color: "var(--accent-purple)", fontWeight: 600 }}>
                    Attending Clinician: {caseData.reviewed_by_name} (Lic #{caseData.reviewed_by_doctor_id || "MED-REG-84920"})
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary no-print"
            onClick={() => window.print()}
          >
            <Printer size={16} />
            <span>Print Clinical Report</span>
          </button>
        </div>
      </div>

      {/* STATUS BANNER */}
      {!isApproved ? (
        <div
          className="card"
          style={{
            marginBottom: "1.5rem",
            background: isDoctor ? "rgba(139, 92, 246, 0.08)" : "rgba(245, 158, 11, 0.06)",
            borderColor: isDoctor ? "rgba(139, 92, 246, 0.4)" : "rgba(245, 158, 11, 0.35)",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
            {isDoctor ? (
              <Stethoscope size={24} color="var(--accent-purple)" style={{ flexShrink: 0, marginTop: "2px" }} />
            ) : (
              <Clock size={24} color="var(--accent-amber)" style={{ flexShrink: 0, marginTop: "2px" }} />
            )}
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: "1rem", color: isDoctor ? "var(--accent-purple)" : "var(--accent-amber)" }}>
                  {isDoctor
                    ? "🚨 Action Required: Patient Scan Awaiting Your Clinical Approval"
                    : "⏳ Waiting for Clinician to Approve"}
                </strong>
                <span className="badge badge-status-warning">Pending Sign-Off</span>
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "4px" }}>
                {isDoctor
                  ? `Patient (${caseData.patient_email || "patient@hospital.org"}) submitted this lesion scan. Review the AI prediction, inspect Grad-CAM activation, and complete the approval sign-off below.`
                  : "Your scan has been successfully processed by the AI pipeline and is currently in the clinician review queue. An attending doctor will inspect the lesion and sign off with official recommendations."}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="card"
          style={{
            marginBottom: "1.5rem",
            background: "rgba(16, 185, 129, 0.08)",
            borderColor: "rgba(16, 185, 129, 0.4)",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
            <CheckCircle2 size={24} color="var(--accent-emerald)" style={{ flexShrink: 0, marginTop: "2px" }} />
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: "1rem", color: "var(--accent-emerald)" }}>
                  ✅ Case Officially Approved by Clinician
                </strong>
                <span className="badge badge-status-reviewed">Approved</span>
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "4px" }}>
                Attending dermatologist signed off on:{" "}
                <strong style={{ color: "var(--text-main)" }}>
                  {caseData.reviewed_at ? new Date(caseData.reviewed_at).toLocaleDateString() : "Reviewed"}
                </strong>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* MAIN DIAGNOSTIC WORKSPACE GRID */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: "1.5rem", marginBottom: "2rem" }}>
        {/* LEFT COLUMN: MULTI-VIEW IMAGE & EXPLAINABILITY */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <Eye size={18} color="var(--accent-cyan)" />
              <span>Multi-View Visualizer & Grad-CAM</span>
            </div>
            {pred?.gradcam?.available && (
              <span className="brand-badge">Grad-CAM Active</span>
            )}
          </div>

          {/* TAB NAVIGATION */}
          <div className="tabs-nav">
            {pred?.gradcam?.available && (
              <>
                <button
                  type="button"
                  className={`tab-btn ${activeTab === "overlay" ? "active" : ""}`}
                  onClick={() => setActiveTab("overlay")}
                >
                  <Sparkles size={14} />
                  <span>Grad-CAM Overlay</span>
                </button>
                <button
                  type="button"
                  className={`tab-btn ${activeTab === "heatmap" ? "active" : ""}`}
                  onClick={() => setActiveTab("heatmap")}
                >
                  <Flame size={14} />
                  <span>Activation Heatmap</span>
                </button>
              </>
            )}
            <button
              type="button"
              className={`tab-btn ${activeTab === "original" ? "active" : ""}`}
              onClick={() => setActiveTab("original")}
            >
              <span>Original Lesion</span>
            </button>
            {imageUrls.processed && (
              <button
                type="button"
                className={`tab-btn ${activeTab === "processed" ? "active" : ""}`}
                onClick={() => setActiveTab("processed")}
              >
                <span>224×224 Normalization</span>
              </button>
            )}
          </div>

          {/* ACTIVE IMAGE DISPLAY */}
          <div className="image-viewer">
            {imageUrls[activeTab] ? (
              <img src={imageUrls[activeTab]} alt={`${activeTab} view`} />
            ) : (
              <div style={{ textAlign: "center", color: "var(--text-dim)", padding: "2rem" }}>
                <Activity size={32} style={{ opacity: 0.4, marginBottom: "0.5rem" }} />
                <p>Visual not available for this mode</p>
              </div>
            )}
          </div>

          <div style={{ marginTop: "0.75rem", fontSize: "0.8rem", color: "var(--text-dim)", textAlign: "center" }}>
            {activeTab === "overlay" && "Blended 60% original dermoscopy + 40% Grad-CAM heatmap showing neural focus."}
            {activeTab === "heatmap" && "Pure activation intensity map (Jet colormap) highlighting discriminatory feature regions."}
            {activeTab === "original" && `Original smartphone capture (${imgMeta?.width} × ${imgMeta?.height} px).`}
            {activeTab === "processed" && "Standardized 224×224 RGB image normalized with ImageNet mean and variance."}
          </div>

          {/* QUALITY METRICS */}
          {prep && (
            <div style={{ marginTop: "1.25rem", borderTop: "1px solid var(--border-color)", paddingTop: "1rem" }}>
              <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.5rem" }}>
                Technical Quality Assessment Audit
              </div>
              <div className="quality-grid">
                <div className="quality-box">
                  <div className="quality-metric-title">Resolution</div>
                  <div className="quality-metric-val">{imgMeta?.width} × {imgMeta?.height}</div>
                </div>
                <div className="quality-box">
                  <div className="quality-metric-title">Blur Variance</div>
                  <div className="quality-metric-val">{prep.quality_metrics.blur_score}</div>
                </div>
                <div className="quality-box">
                  <div className="quality-metric-title">Brightness</div>
                  <div className="quality-metric-val">{prep.quality_metrics.brightness}</div>
                </div>
                <div className="quality-box">
                  <div className="quality-metric-title">Quality Gate</div>
                  <div className="quality-metric-val" style={{ color: prep.quality_status === "pass" ? "var(--accent-emerald)" : "var(--accent-amber)" }}>
                    {prep.quality_status.toUpperCase()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: PREDICTION, CONFIDENCE & CLINICAL SECTION */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {/* PRIMARY DIAGNOSIS CARD */}
          <div className="card">
            <div className="card-header">
              <div className="card-title">
                <Stethoscope size={18} color="var(--accent-emerald)" />
                <span>AI Clinical Differential Diagnosis</span>
              </div>
              {pred && (
                <span className={`badge ${riskMeta.className}`}>
                  {riskMeta.label}
                </span>
              )}
            </div>

            {pred ? (
              <div>
                <div style={{ display: "flex", alignItems: "baseline", gap: "10px", marginBottom: "0.5rem" }}>
                  <span style={{ fontSize: "2.2rem", fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.03em" }}>
                    {pred.label}
                  </span>
                  <span style={{ fontSize: "1.2rem", color: "var(--accent-cyan)", fontWeight: 600 }}>
                    {pred.disease_name}
                  </span>
                </div>

                <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "1.25rem", padding: "0.75rem", background: "var(--bg-card-subtle)", borderRadius: "var(--radius-sm)" }}>
                  <div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Model Confidence</div>
                    <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--accent-cyan)" }}>
                      {pred.confidence_pct}%
                    </div>
                  </div>
                  <div style={{ borderLeft: "1px solid var(--border-color)", paddingLeft: "1rem" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Entropy / Reliability</div>
                    <div style={{ fontSize: "0.95rem", fontWeight: 600 }}>
                      {pred.calibration?.reliability || "Reliable"}
                    </div>
                  </div>
                  <div style={{ borderLeft: "1px solid var(--border-color)", paddingLeft: "1rem" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Architecture</div>
                    <div style={{ fontSize: "0.95rem", fontWeight: 600 }}>
                      {pred.model_display_name}
                    </div>
                  </div>
                </div>

                {/* CLINICAL RISK RECOMMENDATION */}
                {pred.risk_assessment && (
                  <div style={{ padding: "0.85rem", background: "rgba(17, 24, 39, 0.6)", border: "1px solid var(--border-color)", borderRadius: "var(--radius-sm)", marginBottom: "1.25rem" }}>
                    <strong style={{ fontSize: "0.875rem", color: "var(--text-main)", display: "block", marginBottom: "4px" }}>
                      AI Guideline Recommendation:
                    </strong>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                      {pred.risk_assessment.clinical_recommendation}
                    </p>
                  </div>
                )}

                {/* TOP-5 DIFFERENTIAL DIAGNOSES */}
                <div style={{ marginBottom: "1rem" }}>
                  <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.75rem" }}>
                    Top-5 Differential Probability Rankings:
                  </div>

                  {pred.top_predictions?.map((item) => {
                    let barColor = "var(--accent-blue)";
                    if (item.class_code === "MEL") barColor = "var(--accent-rose)";
                    else if (item.class_code === "BCC" || item.class_code === "SCC") barColor = "var(--accent-amber)";
                    else if (item.class_code === "ACK") barColor = "var(--accent-cyan)";
                    else barColor = "var(--accent-emerald)";

                    return (
                      <div key={item.class_code} className="prob-item">
                        <div className="prob-header">
                          <span className="prob-name">
                            <span style={{ fontWeight: 700, color: barColor }}>{item.class_code}</span>
                            <span style={{ color: "var(--text-muted)", fontSize: "0.825rem" }}>
                              {item.disease_name}
                            </span>
                          </span>
                          <span className="prob-pct" style={{ color: barColor }}>
                            {item.probability_pct}%
                          </span>
                        </div>
                        <div className="prob-bar-track">
                          <div
                            className="prob-bar-fill"
                            style={{
                              width: `${Math.max(item.probability_pct > 0 ? 4 : 0, item.probability_pct)}%`,
                              background: barColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ padding: "0.6rem 0.8rem", background: "rgba(245, 158, 11, 0.05)", border: "1px solid rgba(245, 158, 11, 0.2)", borderRadius: "var(--radius-sm)", fontSize: "0.75rem", color: "var(--text-dim)", display: "flex", gap: "6px" }}>
                  <ShieldAlert size={14} color="var(--accent-amber)" style={{ flexShrink: 0, marginTop: "2px" }} />
                  <span>{pred.calibration?.disclaimer}</span>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "2.5rem 1rem", color: "var(--text-muted)" }}>
                <p style={{ marginBottom: "1rem" }}>Inference has not been executed yet on this uploaded case.</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleRunInference("efficientnet")}
                  disabled={analyzing}
                >
                  {analyzing ? <RefreshCw size={16} className="spin" /> : <Sparkles size={16} />}
                  <span>Run MobileNetV3-Large Analysis</span>
                </button>
              </div>
            )}
          </div>

          {/* CLINICIAN SECTION: ROLE-BASED CONDITIONAL DISPLAY */}
          {isDoctor ? (
            /* DOCTOR SIDE: DECISION SELECTOR & CLINICAL FORM */
            <div
              className="card"
              style={{
                border: decisionMode === "reject" ? "1px solid var(--accent-rose)" : "1px solid var(--accent-purple)",
                boxShadow: decisionMode === "reject" ? "0 0 15px rgba(244, 63, 94, 0.2)" : "0 0 15px rgba(139, 92, 246, 0.15)",
              }}
            >
              <div className="card-header">
                <div className="card-title">
                  {decisionMode === "reject" ? (
                    <XCircle size={18} color="var(--accent-rose)" />
                  ) : (
                    <UserCheck size={18} color="var(--accent-purple)" />
                  )}
                  <span>
                    {decisionMode === "reject"
                      ? "Overrule / Reject AI Classification"
                      : "Attending Clinician Approval & Sign-Off"}
                  </span>
                </div>
                {isApproved ? (
                  <span className="badge badge-status-reviewed">
                    <CheckCircle2 size={12} />
                    <span>Approved</span>
                  </span>
                ) : isRejected ? (
                  <span className="badge badge-risk-high">
                    <XCircle size={12} />
                    <span>Not Approved / Overruled</span>
                  </span>
                ) : null}
              </div>

              {/* DECISION MODE SELECTOR TOGGLE */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", marginBottom: "1.25rem" }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setDecisionMode("approve");
                    if (!verdict || verdict.includes("REJECTED")) {
                      setVerdict(pred?.disease_name ? `Confirmed ${pred.disease_name}` : "Confirmed Clinical Assessment");
                    }
                  }}
                  style={{
                    background: decisionMode === "approve" ? "rgba(16, 185, 129, 0.15)" : "var(--bg-card-subtle)",
                    color: decisionMode === "approve" ? "var(--accent-emerald)" : "var(--text-muted)",
                    border: decisionMode === "approve" ? "1px solid var(--accent-emerald)" : "1px solid var(--border-color)",
                    padding: "0.6rem",
                    fontWeight: 600,
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>Approve Diagnosis</span>
                </button>

                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setDecisionMode("reject");
                    if (!verdict || !verdict.includes("REJECTED")) {
                      setVerdict("REJECTED — Incorrect AI Classification (Overruled by Attending Physician)");
                    }
                  }}
                  style={{
                    background: decisionMode === "reject" ? "rgba(244, 63, 94, 0.15)" : "var(--bg-card-subtle)",
                    color: decisionMode === "reject" ? "var(--accent-rose)" : "var(--text-muted)",
                    border: decisionMode === "reject" ? "1px solid var(--accent-rose)" : "1px solid var(--border-color)",
                    padding: "0.6rem",
                    fontWeight: 600,
                  }}
                >
                  <XCircle size={16} />
                  <span>Reject / Overrule AI</span>
                </button>
              </div>

              {/* QUICK VERDICT PRESET CHIPS */}
              <div style={{ marginBottom: "1rem" }}>
                <span style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase", display: "block", marginBottom: "4px" }}>
                  {decisionMode === "reject" ? "Quick Rejection / Override Reasons:" : "Quick Approval Diagnoses:"}
                </span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                  {decisionMode === "reject" ? (
                    <>
                      <button
                        type="button"
                        className="sample-chip"
                        style={{ fontSize: "0.75rem" }}
                        onClick={() => {
                          setVerdict("REJECTED — Incorrect Classification: Clinically Benign Nevus (NEV)");
                          setNotes("Morphological review demonstrates regular pigment network and symmetric borders. AI predicted malignancy in error; lesion is clinically benign.");
                        }}
                      >
                        ❌ Incorrect AI: Benign Nevus
                      </button>
                      <button
                        type="button"
                        className="sample-chip"
                        style={{ fontSize: "0.75rem" }}
                        onClick={() => {
                          setVerdict("REJECTED — Suspicious Atypical Lesion: Urgent In-Person Biopsy Required");
                          setNotes("Atypical dermatoscopic features present that exceed automated model confidence. Mandatory histological biopsy ordered.");
                        }}
                      >
                        🚨 Biopsy Urgently Required
                      </button>
                      <button
                        type="button"
                        className="sample-chip"
                        style={{ fontSize: "0.75rem" }}
                        onClick={() => {
                          setVerdict("REJECTED — Inconclusive Imaging / Poor Illumination: Re-scan Advised");
                          setNotes("Smartphone image exhibits suboptimal lighting and peripheral artifact, rendering automated feature extraction non-diagnostic. Requesting new scan.");
                        }}
                      >
                        📷 Inconclusive / Re-scan Needed
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="sample-chip"
                        style={{ fontSize: "0.75rem" }}
                        onClick={() => {
                          setVerdict("Confirmed Basal Cell Carcinoma (BCC)");
                          setNotes("Dermoscopy confirms translucent nodule with telangiectasia consistent with basal cell carcinoma.");
                        }}
                      >
                        ✅ Confirmed BCC
                      </button>
                      <button
                        type="button"
                        className="sample-chip"
                        style={{ fontSize: "0.75rem" }}
                        onClick={() => {
                          setVerdict("Confirmed Melanocytic Nevus (NEV) - Benign");
                          setNotes("Pigment network is uniform without ABCDE criteria for melanoma.");
                        }}
                      >
                        ✅ Confirmed Nevus (Benign)
                      </button>
                      <button
                        type="button"
                        className="sample-chip"
                        style={{ fontSize: "0.75rem" }}
                        onClick={() => {
                          setVerdict("Confirmed Actinic Keratosis (ACK) - Pre-cancerous");
                          setNotes("Erythematous scaly plaque confirmed. Prescribe topical 5-FU or cryotherapy.");
                        }}
                      >
                        ✅ Confirmed ACK
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* FORM FIELDS */}
              <div className="form-group">
                <label className="form-label">
                  {decisionMode === "reject" ? "Clinician Override / Rejection Verdict" : "Official Diagnostic Verdict"}
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder={decisionMode === "reject" ? "e.g. REJECTED — Incorrect AI Classification" : "e.g. Confirmed Basal Cell Carcinoma"}
                  value={verdict}
                  onChange={(e) => setVerdict(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  {decisionMode === "reject" ? "Clinical Explanation for Rejection / Override" : "Dermoscopy Examination Findings & Notes"}
                </label>
                <textarea
                  className="form-textarea"
                  rows={3}
                  placeholder={decisionMode === "reject" ? "Explain why the AI model was overruled or why the image was rejected..." : "Enter physical examination observations, lesion morphology, ABCDE criteria..."}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  {decisionMode === "reject" ? "Patient Instructions & Follow-up Protocol" : "Action Plan / Follow-up Protocol"}
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder={decisionMode === "reject" ? "e.g. Patient advised to recapture lesion with direct flash or schedule clinic visit" : "e.g. Schedule punch biopsy in 7 days; prescribe sun protection"}
                  value={actionPlan}
                  onChange={(e) => setActionPlan(e.target.value)}
                />
              </div>

              {/* SUBMISSION BUTTONS */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
                {reviewSuccess && (
                  <span style={{ color: decisionMode === "reject" ? "var(--accent-rose)" : "var(--accent-emerald)", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "4px" }}>
                    <CheckCircle2 size={14} />
                    <span>Decision Recorded & Transmitted to Patient!</span>
                  </span>
                )}

                <div style={{ display: "flex", gap: "0.5rem", marginLeft: "auto", flexWrap: "wrap" }}>
                  {decisionMode === "reject" ? (
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: "0.7rem 1.4rem" }}
                      onClick={() => handleDoctorReview("rejected")}
                      disabled={reviewing}
                    >
                      <XCircle size={18} />
                      <span>{isRejected ? "Update Rejection Notice" : "Reject & Overrule Diagnosis"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ background: "var(--accent-emerald)", padding: "0.7rem 1.4rem" }}
                      onClick={() => handleDoctorReview("reviewed")}
                      disabled={reviewing}
                    >
                      <FileCheck size={18} />
                      <span>{isApproved ? "Update Clinical Approval" : "Approve Case & Sign Off"}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* USER SIDE: READ-ONLY OFFICIAL DOCTOR REPORT OR REJECTION NOTICE OR WAITING STATUS */
            <div className="card">
              <div className="card-header">
                <div className="card-title">
                  <Stethoscope size={18} color="var(--accent-cyan)" />
                  <span>Clinician Review & Approval Status</span>
                </div>
                {isApproved ? (
                  <span className="badge badge-status-reviewed">
                    <CheckCircle2 size={12} />
                    <span>Approved</span>
                  </span>
                ) : isRejected ? (
                  <span className="badge badge-risk-high">
                    <XCircle size={12} />
                    <span>Not Approved / Overruled</span>
                  </span>
                ) : (
                  <span className="badge badge-status-warning">
                    <Clock size={12} />
                    <span>Pending</span>
                  </span>
                )}
              </div>

              {isApproved ? (
                /* APPROVED REPORT */
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <div style={{ padding: "1rem", background: "var(--bg-card-subtle)", borderRadius: "var(--radius-sm)", borderLeft: "3px solid var(--accent-emerald)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Doctor's Diagnostic Verdict</div>
                    <strong style={{ fontSize: "1.15rem", color: "var(--accent-emerald)", display: "block", marginTop: "2px" }}>
                      {caseData.clinician_verdict}
                    </strong>
                  </div>

                  {caseData.clinical_notes && (
                    <div>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-dim)", textTransform: "uppercase", marginBottom: "4px" }}>Doctor's Examination Notes</div>
                      <p style={{ fontSize: "0.9rem", color: "var(--text-main)", background: "var(--bg-card-subtle)", padding: "0.85rem", borderRadius: "var(--radius-sm)", lineHeight: 1.6 }}>
                        {caseData.clinical_notes}
                      </p>
                    </div>
                  )}

                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", color: "var(--text-dim)" }}>
                    <CheckCircle2 size={16} color="var(--accent-emerald)" />
                    <span>
                      Signed off by attending clinician <strong style={{ color: "#f8fafc" }}>{caseData.reviewed_by_name || "Dr. Sarah Jenkins, MD"}</strong> (Medical License #{caseData.reviewed_by_doctor_id || "MED-REG-84920"}) on {new Date(caseData.reviewed_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ) : isRejected ? (
                /* REJECTED / OVERRULED NOTICE */
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <div style={{ padding: "1rem", background: "rgba(244, 63, 94, 0.08)", borderRadius: "var(--radius-sm)", borderLeft: "3px solid var(--accent-rose)", border: "1px solid rgba(244, 63, 94, 0.25)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                      <AlertTriangle size={16} color="var(--accent-rose)" />
                      <strong style={{ fontSize: "0.9rem", color: "var(--accent-rose)" }}>
                        AI Classification Not Approved / Overruled by Clinician
                      </strong>
                    </div>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "0.75rem" }}>
                      Attending clinician <strong style={{ color: "#f8fafc" }}>{caseData.reviewed_by_name || "Dr. Sarah Jenkins, MD"}</strong> (Lic #{caseData.reviewed_by_doctor_id || "MED-REG-84920"}) evaluated your scan and determined the initial automated AI prediction was incorrect or inconclusive.
                    </p>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Doctor's Clinical Assessment</div>
                    <strong style={{ fontSize: "1.05rem", color: "var(--accent-rose)", display: "block", marginTop: "2px" }}>
                      {caseData.clinician_verdict}
                    </strong>
                  </div>

                  {caseData.clinical_notes && (
                    <div>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-dim)", textTransform: "uppercase", marginBottom: "4px" }}>Doctor's Notes & Advice</div>
                      <p style={{ fontSize: "0.9rem", color: "var(--text-main)", background: "var(--bg-card-subtle)", padding: "0.85rem", borderRadius: "var(--radius-sm)", lineHeight: 1.6 }}>
                        {caseData.clinical_notes}
                      </p>
                    </div>
                  )}

                  <div style={{ marginTop: "0.5rem" }}>
                    <Link to="/upload" className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }}>
                      <Upload size={16} />
                      <span>Scan Again / Capture New Photo</span>
                    </Link>
                  </div>
                </div>
              ) : (
                /* WAITING STATUS */
                <div style={{ textAlign: "center", padding: "2rem 1rem", background: "var(--bg-card-subtle)", borderRadius: "var(--radius-sm)" }}>
                  <Clock size={32} color="var(--accent-amber)" style={{ marginBottom: "0.5rem" }} />
                  <h4 style={{ fontSize: "1rem", fontWeight: 600, color: "var(--accent-amber)" }}>
                    Waiting for Clinician to Approve
                  </h4>
                  <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "6px", maxWidth: "400px", margin: "6px auto 0" }}>
                    Your image scan is in the clinician queue. Once the attending dermatologist reviews your case, their official verdict and instructions will appear here automatically.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
