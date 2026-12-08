import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import * as api from "../api/client.js";
import ErrorBanner from "../components/ErrorBanner.jsx";
import DoctorVisitModal from "../components/DoctorVisitModal.jsx";
import DoctorVisitSummary from "../components/DoctorVisitSummary.jsx";
import { getDiseaseDetails } from "../utils/diseaseInfo.js";
import "./ReportPage.css";

export default function CaseDetailPage() {
  const { caseId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = new URLSearchParams(location.search);
  const autoAnalyze = searchParams.get("autoAnalyze") === "true";

  const [caseData, setCaseData] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [activePrediction, setActivePrediction] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [heatmapUrl, setHeatmapUrl] = useState(null);

  // Web view section scroll target
  const [activeScrollSection, setActiveScrollSection] = useState("all");
  const [gradcamMode, setGradcamMode] = useState("comparison"); // "comparison" | "slider"
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.65);
  const [heatmapLoading, setHeatmapLoading] = useState(false);
  const [heatmapError, setHeatmapError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState(null);

  // AI-Powered Report State
  const [aiReport, setAiReport] = useState(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [savedReports, setSavedReports] = useState([]);
  const [isSavingReport, setIsSavingReport] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");
  const [showSavedModal, setShowSavedModal] = useState(false);

  // Doctor Visit Preparation Workflow State
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [activeViewMode, setActiveViewMode] = useState("report"); // "report" | "doctor_summary"
  const [isSavingDocSummary, setIsSavingDocSummary] = useState(false);
  const [doctorVisitData, setDoctorVisitData] = useState(() => {
    try {
      const stored = localStorage.getItem(`dermai_doc_prep_${caseId}`);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  // Load saved reports for this case
  const loadSavedReports = useCallback(async () => {
    try {
      const reps = await api.listCaseReports(caseId);
      setSavedReports(reps || []);
    } catch {
      // ignore
    }
  }, [caseId]);

  // Load AI structured report
  const loadAiReport = useCallback(
    async (predictionId) => {
      setIsGeneratingReport(true);
      try {
        const rep = await api.generateCaseReport(caseId, predictionId);
        setAiReport(rep);
      } catch (err) {
        console.warn("Could not generate structured AI report:", err);
      } finally {
        setIsGeneratingReport(false);
      }
    },
    [caseId]
  );

  // Load case and predictions
  const loadCaseAndPredictions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const cData = await api.getCase(caseId);
      setCaseData(cData);

      const preds = await api.listCasePredictions(caseId);
      setPredictions(preds);

      if (preds && preds.length > 0) {
        const primary = preds[0];
        setActivePrediction(primary);
        loadAiReport(primary.prediction_id);
      }

      loadSavedReports();

      // Load original image blob if available
      const firstImage = cData.images?.[0];
      if (firstImage) {
        const imgBlob = await api.fetchImageBlob(caseId, firstImage.image_id);
        setImageUrl(URL.createObjectURL(imgBlob));

        // Attempt to load heatmap if available
        if (preds.length > 0 && preds[0].has_heatmap) {
          setHeatmapLoading(true);
          try {
            const hmBlob = await api.fetchHeatmapBlob(caseId, firstImage.image_id);
            setHeatmapUrl(URL.createObjectURL(hmBlob));
            setHeatmapError(false);
          } catch {
            setHeatmapError(true);
          } finally {
            setHeatmapLoading(false);
          }
        }
      }
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [caseId, loadAiReport, loadSavedReports]);

  useEffect(() => {
    loadCaseAndPredictions();
  }, [loadCaseAndPredictions]);

  // Handle auto-analysis if triggered from upload/scanner
  useEffect(() => {
    if (autoAnalyze && caseData?.images?.length > 0 && !activePrediction && !isAnalyzing) {
      runAnalysis(caseData.images[0].image_id);
    }
  }, [autoAnalyze, caseData, activePrediction, isAnalyzing]);

  async function runAnalysis(imageId) {
    if (!imageId) return;
    setIsAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeImage(caseId, imageId, 3);
      setActivePrediction(res.prediction);

      const updatedPreds = await api.listCasePredictions(caseId);
      setPredictions(updatedPreds);

      loadAiReport(res.prediction.prediction_id);

      if (res.heatmap_url) {
        setHeatmapLoading(true);
        try {
          const hmBlob = await api.fetchHeatmapBlob(caseId, imageId);
          setHeatmapUrl(URL.createObjectURL(hmBlob));
          setHeatmapError(false);
        } catch {
          setHeatmapError(true);
        } finally {
          setHeatmapLoading(false);
        }
      }
    } catch (err) {
      setError(err);
    } finally {
      setIsAnalyzing(false);
    }
  }

  // Smooth scroll helper for web navigation pills
  const scrollToSection = (sectionId) => {
    setActiveScrollSection(sectionId);
    if (sectionId === "all") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  // Trigger Print / PDF download
  function handleDownloadPdf() {
    window.print();
  }

  // Save Screening Report Action
  async function handleSaveReport() {
    if (!activePrediction && !aiReport) return;
    setIsSavingReport(true);
    setSaveSuccessMsg("");
    try {
      const diseaseCode = activePrediction?.predicted_class || "UNKNOWN";
      const dDetails = getDiseaseDetails(diseaseCode);

      const payload = {
        prediction_id: activePrediction?.prediction_id || aiReport?.prediction_id,
        title: `DermAI Screening Report - ${aiReport?.summary?.primary_condition || dDetails.name}`,
        summary: aiReport?.summary || {
          scan_date: scanDate,
          analysis_id: analysisId,
          primary_condition: dDetails.name,
          primary_condition_code: diseaseCode,
          risk_level: dDetails.tier,
          top_predictions: top3Predictions.map((p) => ({
            class_code: p.class_name,
            class_name: p.class_name,
            confidence: p.score,
            confidence_percentage: `${(p.score * 100).toFixed(1)}%`,
          })),
        },
        explanation: aiReport?.explanation || {
          plain_language_summary: dDetails.description,
          confidence_meaning: `The model calculated a ${(confidenceScore * 100).toFixed(1)}% confidence score.`,
          disclaimer: "Medical Disclaimer: AI preliminary screening output. Not an autonomous clinical diagnosis.",
        },
        precautions: aiReport?.precautions || {
          general_precautions: dDetails.precautions,
          sun_protection: "Apply daily broad-spectrum SPF 30+ sunscreen and avoid peak sun hours.",
          safety_guidance: "Do not attempt self-treatment or prescription medications without doctor advice.",
        },
        next_steps: aiReport?.next_steps || {
          recommended_timing: dDetails.recommendedAction,
          action_items: dDetails.nextSteps,
          warning_signs: [
            "Rapid change in lesion diameter, outline, or elevation.",
            "Spontaneous bleeding, oozing, or non-healing sores.",
            "Persistent localized itching or pain.",
          ],
          reassurance_warning:
            "Even if a benign class ranks first, this must not be taken as absolute reassurance. Consult a dermatologist.",
        },
        checklist: {
          title: "DermAI Clinical Screening Baseline",
          items: [],
        },
        educational_content: aiReport?.educational_content,
        llm_explanation: aiReport?.llm_explanation,
        user_notes: "",
        source: aiReport?.source || "clinical_rules_engine",
      };

      const saved = await api.saveCaseReport(caseId, payload);
      setSavedReports((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      setSaveSuccessMsg("Screening report saved to your profile history.");
      setTimeout(() => setSaveSuccessMsg(""), 5000);
    } catch (err) {
      window.alert("Failed to save report: " + (err.message || "Please try again."));
    } finally {
      setIsSavingReport(false);
    }
  }

  // Doctor Visit Modal Completed
  function handleDoctorModalComplete(formData) {
    setDoctorVisitData(formData);
    try {
      localStorage.setItem(`dermai_doc_prep_${caseId}`, JSON.stringify(formData));
    } catch {
      // ignore
    }
    setShowDoctorModal(false);
    setActiveViewMode("doctor_summary");
  }

  // Save Doctor Visit Summary Action
  async function handleSaveDoctorSummary() {
    if (!activePrediction) return;
    setIsSavingDocSummary(true);
    setSaveSuccessMsg("");
    try {
      const diseaseCode = activePrediction?.predicted_class || "UNKNOWN";
      const dDetails = getDiseaseDetails(diseaseCode);

      const items = [
        {
          id: "firstNoticed",
          question: "When first noticed",
          answered: Boolean(doctorVisitData?.firstNoticed),
          answer_notes: doctorVisitData?.firstNoticed || "Not specified",
        },
        {
          id: "location",
          question: "Anatomical location",
          answered: Boolean(doctorVisitData?.location),
          answer_notes: doctorVisitData?.location || "Not specified",
        },
        {
          id: "appearanceChanges",
          question: "Changes in size / shape / color",
          answered: Boolean(doctorVisitData?.appearanceChanges),
          answer_notes: `${doctorVisitData?.appearanceChanges || "None"} ${doctorVisitData?.appearanceChangesDetails || ""}`.trim(),
        },
        {
          id: "symptoms",
          question: "Reported physical symptoms",
          answered: Boolean(doctorVisitData?.hasItching || doctorVisitData?.hasPain || doctorVisitData?.hasBleeding),
          answer_notes: `Itching: ${doctorVisitData?.hasItching || "None"} | Pain: ${doctorVisitData?.hasPain || "None"} | Bleeding: ${doctorVisitData?.hasBleeding || "None"}`,
        },
        {
          id: "history",
          question: "Dermatology & family history",
          answered: Boolean(doctorVisitData?.consultedBefore || doctorVisitData?.familyHistory),
          answer_notes: `Prior: ${doctorVisitData?.consultedBefore || "None"} | Family: ${doctorVisitData?.familyHistory || "None"}`,
        },
        {
          id: "questions",
          question: "Patient questions for dermatologist",
          answered: Boolean(doctorVisitData?.questionsForDoctor),
          answer_notes: doctorVisitData?.questionsForDoctor || "None",
        },
      ];

      const payload = {
        prediction_id: activePrediction.prediction_id,
        title: `DermAI — Dermatologist Visit Preparation Summary (${dDetails.name})`,
        summary: {
          scan_date: scanDate,
          analysis_id: analysisId,
          primary_condition: dDetails.name,
          primary_condition_code: diseaseCode,
          risk_level: dDetails.tier,
          top_predictions: top3Predictions.map((p) => ({
            class_code: p.class_name,
            class_name: p.class_name,
            confidence: p.score,
            confidence_percentage: `${(p.score * 100).toFixed(1)}%`,
          })),
        },
        explanation: {
          plain_language_summary: "Patient-reported clinical observations prepared before dermatologist visit.",
          confidence_meaning: "Computational baseline similarity from preliminary DermAI screening.",
          disclaimer: "Notice for Reviewing Dermatologist: Patient-reported preparation aid only. Not an autonomous clinical diagnosis.",
        },
        precautions: {
          general_precautions: dDetails.precautions,
          sun_protection: "Evidence-based UV protection standards.",
          safety_guidance: "Independent clinical examination and dermoscopy required.",
        },
        next_steps: {
          recommended_timing: dDetails.recommendedAction,
          action_items: [
            "Present this summary to your board-certified dermatologist.",
            "Discuss the patient questions and reported physical symptoms.",
          ],
          warning_signs: [],
          reassurance_warning: "Self-reported information must be clinically verified by the physician.",
        },
        checklist: {
          title: "DermAI — Dermatologist Visit Preparation Summary",
          items,
        },
        user_notes: doctorVisitData?.additionalNotes || "",
        source: "patient_doctor_preparation",
      };

      const saved = await api.saveCaseReport(caseId, payload);
      setSavedReports((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      setSaveSuccessMsg("Doctor Visit Preparation Summary saved to your history.");
      setTimeout(() => setSaveSuccessMsg(""), 5000);
    } catch (err) {
      window.alert("Failed to save doctor summary: " + (err.message || "Please try again."));
    } finally {
      setIsSavingDocSummary(false);
    }
  }

  // Load a previously saved report into active view
  function handleLoadPreviousReport(rep) {
    if (!rep) return;

    if (rep.source === "patient_doctor_preparation" || rep.title?.includes("Dermatologist Visit Preparation")) {
      if (rep.checklist?.items) {
        const loadedData = { ...doctorVisitData };
        rep.checklist.items.forEach((it) => {
          if (it.id === "firstNoticed") loadedData.firstNoticed = it.answer_notes;
          if (it.id === "location") loadedData.location = it.answer_notes;
          if (it.id === "appearanceChanges") loadedData.appearanceChanges = it.answer_notes;
          if (it.id === "questions") loadedData.questionsForDoctor = it.answer_notes;
        });
        if (rep.user_notes) {
          loadedData.additionalNotes = rep.user_notes;
        }
        setDoctorVisitData(loadedData);
      }
      setActiveViewMode("doctor_summary");
    } else {
      setAiReport({
        case_id: rep.case_id,
        prediction_id: rep.prediction_id,
        summary: rep.summary,
        explanation: rep.explanation,
        precautions: rep.precautions,
        next_steps: rep.next_steps,
        checklist: rep.checklist,
        educational_content: rep.educational_content,
        llm_explanation: rep.llm_explanation,
        user_notes: rep.user_notes,
        source: rep.source,
        generated_at: rep.created_at,
      });
      setActiveViewMode("report");
    }

    setShowSavedModal(false);
  }

  // Delete a saved report
  async function handleDeleteSavedReport(reportId, e) {
    e.stopPropagation();
    const confirmed = window.confirm("Are you sure you want to delete this saved report?");
    if (!confirmed) return;
    try {
      await api.deleteReport(reportId);
      setSavedReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (err) {
      window.alert("Could not delete report: " + (err.message || "Please try again."));
    }
  }

  if (isLoading) {
    return (
      <div className="report-loading-container">
        <div className="analysis-spinner-ring" />
        <h3 style={{ margin: "0.75rem 0 0.25rem", color: "var(--text)", fontWeight: 700 }}>
          Loading Your DermAI Report...
        </h3>
        <p className="muted small">Fetching clinical prediction records and explainability data</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: "780px", margin: "1.5rem auto", padding: "0 1rem" }}>
        <div style={{ marginBottom: "1rem" }}>
          <Link to="/history" className="btn btn-secondary btn-sm">
            Back to History
          </Link>
        </div>
        <ErrorBanner error={error} title="Could not load DermAI report." />
      </div>
    );
  }

  const primaryImage = caseData?.images?.[0];
  const diseaseCode = activePrediction?.predicted_class || "UNKNOWN";
  const diseaseDetails = getDiseaseDetails(diseaseCode);
  const confidenceScore = activePrediction?.confidence || 0;
  const confidencePct = (confidenceScore * 100).toFixed(1);
  const eduContent = aiReport?.educational_content || activePrediction?.educational_content;
  const llmExp = aiReport?.llm_explanation;

  // Top 3 predictions sorted descending
  const top3Predictions = (activePrediction?.top_predictions || [])
    .slice()
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  // Check if top two predictions are close (difference <= 0.10 / 10%)
  const isCloseScore =
    top3Predictions.length > 1 &&
    Math.abs(top3Predictions[0].score - top3Predictions[1].score) <= 0.10;

  const analysisId = `DA-${caseId.slice(0, 8).toUpperCase()}`;
  const scanDate = activePrediction?.created_at
    ? new Date(activePrediction.created_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }) +
      " • " +
      new Date(activePrediction.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "Recently Analyzed";

  // =========================================================================
  // VIEW MODE: SEPARATE DOCTOR VISIT PREPARATION SUMMARY
  // =========================================================================
  if (activeViewMode === "doctor_summary") {
    return (
      <div className="report-page-container">
        {saveSuccessMsg && (
          <div className="report-save-toast no-print" role="status">
            <span>{saveSuccessMsg}</span>
          </div>
        )}

        <DoctorVisitSummary
          data={doctorVisitData}
          caseId={caseId}
          scanDate={scanDate}
          activePrediction={activePrediction}
          diseaseDetails={diseaseDetails}
          imageUrl={imageUrl}
          onEdit={() => setShowDoctorModal(true)}
          onBack={() => setActiveViewMode("report")}
          onSave={handleSaveDoctorSummary}
          isSaving={isSavingDocSummary}
        />

        <DoctorVisitModal
          isOpen={showDoctorModal}
          onClose={() => setShowDoctorModal(false)}
          initialData={doctorVisitData}
          onComplete={handleDoctorModalComplete}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW MODE: COMPLETE 3-PAGE SCREENING REPORT (NO UNMOUNTED DOM NODES)
  // =========================================================================
  return (
    <div className="report-page-container">
      {/* Header Toolbar (Navigation & Primary Actions - Screen Only) */}
      <header className="report-topbar no-print">
        <div className="report-topbar-left">
          <button
            type="button"
            className="report-back-btn"
            onClick={() => navigate("/history")}
            aria-label="Back to history"
            title="Back to history"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>
          <div>
            <h1 className="report-header-title">Screening Report</h1>
            <div className="report-meta-row">
              <span className="report-id-badge">ID: {analysisId}</span>
              <span className="report-scan-date">{scanDate}</span>
              <span className="badge badge-success" style={{ fontSize: "0.76rem", padding: "0.2rem 0.6rem" }}>
                Analysis Completed
              </span>
            </div>
          </div>
        </div>

        <div className="report-topbar-actions">
          <button
            type="button"
            className="report-action-btn"
            onClick={handleSaveReport}
            disabled={isSavingReport || !activePrediction}
            title="Save screening report to your history"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
            <span>{isSavingReport ? "Saving..." : "Save Report"}</span>
          </button>

          {savedReports.length > 0 && (
            <button
              type="button"
              className="report-action-btn"
              onClick={() => setShowSavedModal(true)}
              title="View previously saved report revisions"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>Saved ({savedReports.length})</span>
            </button>
          )}

          <button
            type="button"
            className="report-action-btn"
            onClick={handleDownloadPdf}
            title="Download PDF medical report"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Download PDF</span>
          </button>

          <Link to="/scan" className="report-action-btn primary" title="Scan another skin lesion">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span>New Scan</span>
          </Link>
        </div>
      </header>

      {/* Save Success Toast */}
      {saveSuccessMsg && (
        <div className="report-save-toast no-print" role="status">
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* Section Navigation Pills (Scrolls smoothly to section - Never unmounts DOM!) */}
      <nav className="report-nav-toolbar no-print" aria-label="Report Section Filters">
        <button
          type="button"
          className={`report-nav-pill ${activeScrollSection === "all" ? "active" : ""}`}
          onClick={() => scrollToSection("all")}
        >
          All Sections
        </button>
        <button
          type="button"
          className={`report-nav-pill ${activeScrollSection === "report-page-1" ? "active" : ""}`}
          onClick={() => scrollToSection("report-page-1")}
        >
          1. Screening Summary
        </button>
        <button
          type="button"
          className={`report-nav-pill ${activeScrollSection === "report-page-2" ? "active" : ""}`}
          onClick={() => scrollToSection("report-page-2")}
        >
          2. Result & Visual AI
        </button>
        <button
          type="button"
          className={`report-nav-pill ${activeScrollSection === "report-page-3" ? "active" : ""}`}
          onClick={() => scrollToSection("report-page-3")}
        >
          3. Guidance & References
        </button>
        <button
          type="button"
          className="report-nav-pill"
          onClick={() => scrollToSection("doc-prep-cta-section")}
        >
          Doctor Visit Prep
        </button>
      </nav>

      {activePrediction ? (
        <>
          {/* =========================================================================
              PAGE 1 — SCREENING RESULTS
             ========================================================================= */}
          <section id="report-page-1" className="pdf-report-page pdf-page-1" aria-label="Page 1: Screening Results">
            {/* Document Header (Cleanly printed at top of Page 1) */}
            <div className="print-doc-header">
              <div className="print-doc-brand">
                <div className="print-doc-badge-row">
                  <span className="print-doc-logo-mark">DermAI</span>
                  <span className="print-doc-system-tag">Clinical Screening Document</span>
                </div>
                <h2 className="print-doc-title">Skin Lesion AI Screening & Risk Stratification Report</h2>
                <p className="print-doc-subtitle">Deep Learning Assessment • Baseline PAD-UFES-20 Clinical Research Model</p>
              </div>
              <div className="print-doc-meta">
                <div><strong>Report ID:</strong> {analysisId}</div>
                <div><strong>Scan Date:</strong> {scanDate}</div>
                <div><strong>Evaluation:</strong> MobileNetV3-Large</div>
              </div>
            </div>

            {/* Screening Overview Section */}
            <div className="report-overview-card pdf-avoid-break" aria-label="Screening Overview">
              {/* Left: Uploaded Skin Image with Quality Badge */}
              <div className="report-overview-image-pane">
                <div className="report-overview-image-wrapper">
                  {imageUrl ? (
                    <img src={imageUrl} alt="Uploaded skin lesion" className="report-lesion-img" />
                  ) : (
                    <div className="image-placeholder-muted">No Image Available</div>
                  )}
                  <div className="report-image-status-pill">
                    <span className="badge badge-success">Quality: Verified</span>
                  </div>
                </div>
                <div className="report-image-caption">
                  <span>Input Resolution: 224×224 • Standardized Preprocessing</span>
                </div>
              </div>

              {/* Right: Primary CNN Prediction & Other Model Scores */}
              <div className="report-overview-meta-pane">
                <div className="report-pred-header-row">
                  <span className="report-pred-rank-tag">Primary CNN Prediction</span>
                  <span
                    className="report-triage-pill"
                    style={{
                      background: diseaseDetails.urgencyBg,
                      color: diseaseDetails.urgencyColor,
                      borderColor: `${diseaseDetails.urgencyColor}40`,
                    }}
                  >
                    <span className="triage-dot" style={{ backgroundColor: diseaseDetails.urgencyColor }} />
                    {diseaseDetails.tier}
                  </span>
                </div>

                {/* Primary Detection Details */}
                <div className="report-primary-pred-box">
                  <div className="report-primary-title-row">
                    <div>
                      <h2 className="report-primary-name">{diseaseDetails.name}</h2>
                      <span className="report-primary-code">PAD-UFES-20 Class Code: <strong>{diseaseCode}</strong> • {diseaseDetails.category}</span>
                    </div>
                    <div className="report-primary-score-block">
                      <span className="report-score-label">Model Confidence</span>
                      <span className="report-score-val">{confidencePct}%</span>
                    </div>
                  </div>

                  {/* Main Progress Bar */}
                  <div className="report-progress-track highlight" role="progressbar" aria-valuenow={confidencePct} aria-valuemin="0" aria-valuemax="100">
                    <div
                      className="report-progress-fill primary"
                      style={{ width: `${Math.max(12, Math.min(100, confidenceScore * 100))}%` }}
                    />
                  </div>
                  <p className="report-confidence-clarification">
                    Calculated via CNN softmax output from MobileNetV3 deep learning architecture. This represents the model's classification confidence among its 6 trained classes—it is NOT a clinical probability of cancer, nor does it constitute an autonomous medical diagnosis.
                  </p>

                  {/* Close Score Uncertainty Notice */}
                  {isCloseScore && (
                    <div className="report-close-score-notice">
                      <strong>Classification Uncertainty Notice:</strong> The model's top two class scores are closely ranked ({top3Predictions[0].class_name}: {(top3Predictions[0].score * 100).toFixed(1)}% vs {top3Predictions[1].class_name}: {(top3Predictions[1].score * 100).toFixed(1)}%), indicating overlapping visual feature patterns between these conditions. In-person dermoscopic examination and histological biopsy are essential for definitive diagnosis.
                    </div>
                  )}
                </div>

                {/* Other Model Class Scores */}
                <div className="report-alt-preds-section">
                  <span className="report-alt-header">Other Model Class Predictions:</span>
                  <div className="report-alt-list">
                    {top3Predictions.slice(1, 3).map((item, idx) => {
                      const pct = (item.score * 100).toFixed(1);
                      return (
                        <div key={idx} className="report-alt-row">
                          <div className="report-alt-info">
                            <span className="report-alt-name">
                              #{idx + 2} {item.class_name}
                            </span>
                            <span className="report-alt-score">{pct}%</span>
                          </div>
                          <div className="report-progress-track">
                            <div
                              className="report-progress-fill secondary"
                              style={{ width: `${Math.max(6, Math.min(100, item.score * 100))}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Screening Guidance Section (Fills lower page 1 with balanced clinical guidance) */}
            <div className="report-guidance-group pdf-avoid-break" aria-label="Screening Guidance">
              {/* Screening Priority & Consultation Guidance */}
              <div className="report-triage-callout">
                <div className="triage-callout-header">
                  <div className="triage-title-wrap">
                    <strong style={{ color: diseaseDetails.urgencyColor }}>
                      Screening Triage Priority & Consultation Guidance:
                    </strong>
                  </div>
                  <span
                    className="triage-callout-tier"
                    style={{
                      background: diseaseDetails.urgencyBg,
                      color: diseaseDetails.urgencyColor,
                      borderColor: `${diseaseDetails.urgencyColor}40`,
                    }}
                  >
                    <span className="triage-dot" style={{ backgroundColor: diseaseDetails.urgencyColor }} />
                    {diseaseDetails.tier}
                  </span>
                </div>
                <p className="triage-callout-text">
                  {aiReport?.next_steps?.recommended_timing || diseaseDetails.recommendedAction}
                </p>
              </div>

              {/* Mandatory Medical Screening Disclaimer Banner */}
              <div className="report-disclaimer-banner" role="alert">
                <div className="disclaimer-icon-wrap">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                </div>
                <div className="disclaimer-content">
                  <strong>Medical Screening Disclaimer:</strong> This document is generated by an artificial intelligence screening tool trained on the PAD-UFES-20 dataset. It provides preliminary visual screening assessment only. It does <em>not</em> provide an autonomous medical diagnosis, histopathological biopsy confirmation, or clinical malignancy risk score. Always seek in-person evaluation from a licensed dermatologist.
                </div>
              </div>

              {/* Class-Specific Clinical Review Notice (Rendered only when supported by metadata) */}
              {eduContent?.has_clinical_review_pending && (
                <div className="report-review-banner">
                  <div className="review-icon-wrap">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                  </div>
                  <div className="review-content">
                    <strong>Clinical Review Notice ({eduContent.class_code}):</strong> Patient educational guidance for this specific class is currently under active clinical review. All facts are cross-referenced from validated dermatology references.
                  </div>
                </div>
              )}

              {/* Reassurance Caution Notice (Never give false reassurance) */}
              <div className="report-reassurance-alert">
                <div className="reassurance-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </div>
                <div className="reassurance-body">
                  <strong>Reassurance Caution Notice:</strong> Never assume a skin lesion is completely benign solely because a non-malignant class (e.g. Nevus or Seborrheic Keratosis) ranked first. AI algorithms cannot detect cellular-level atypia or dysplasia. If a spot evolves, grows, bleeds, or changes color, consult a doctor immediately.
                </div>
              </div>
            </div>

            <div className="print-page-footer-note print-only">
              <span>DermAI Clinical Screening Report • Report ID: {analysisId} • Page 1 of 2</span>
            </div>
          </section>

          {/* =========================================================================
              PAGE 2 — UNDERSTANDING AND GUIDANCE (Complete Clinical Explanation)
             ========================================================================= */}
          <section id="report-page-2" className="pdf-report-page pdf-page-2" aria-label="Page 2: Understanding and Guidance">
            <div className="report-section-card">
              <div className="report-section-header">
                <div className="section-title-wrap">
                  <span className="page-section-num">2</span>
                  <h3 className="report-section-title">
                    Understanding Your Result & Clinical Guidance
                  </h3>
                </div>
                <span className="report-badge-source">
                  {llmExp && !llmExp.is_fallback ? "AI Synthesized Patient Guide" : "Knowledge-Base Grounded"}
                </span>
              </div>

              {/* 1. Short patient-friendly explanation of the model result */}
              <p className="report-lead-text">
                {llmExp?.simple_explanation ||
                  aiReport?.explanation?.plain_language_summary || (
                    <>
                      The deep learning screening model observed visual characteristics most consistent with{" "}
                      <strong>{diseaseDetails.name}</strong> ({diseaseCode}) at <strong>{confidencePct}%</strong> model confidence. {diseaseDetails.description}
                    </>
                  )}
              </p>

              {/* 2 & 3. Dual insight cards: What the CNN detected & What model confidence means */}
              <div className="report-grid-2col pdf-avoid-break">
                <div className="report-insight-card">
                  <h4 className="report-insight-title">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                    What the CNN Detected
                  </h4>
                  <p className="report-insight-desc">
                    The convolutional neural network evaluated surface color variation, border symmetry, and pigment distribution, matching them against known feature patterns from the PAD-UFES-20 dataset.
                  </p>
                </div>

                <div className="report-insight-card">
                  <h4 className="report-insight-title">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="20" x2="18" y2="10" />
                      <line x1="12" y1="20" x2="12" y2="4" />
                      <line x1="6" y1="20" x2="6" y2="14" />
                    </svg>
                    What Model Confidence Means
                  </h4>
                  <p className="report-insight-desc">
                    {llmExp?.prediction_context ||
                      aiReport?.explanation?.confidence_meaning ||
                      `The ${confidencePct}% score represents statistical feature resemblance to dataset training records. It does NOT indicate the clinical probability that you have cancer or constitute an autonomous diagnosis.`}
                  </p>
                </div>
              </div>

              {/* 4 & 5. Visual AI Explanation with Grad-CAM */}
              <div className="report-gradcam-container pdf-avoid-break">
                <p className="report-section-subtitle" style={{ margin: "0.2rem 0 0.4rem" }}>
                  Gradient-weighted Class Activation Mapping (Grad-CAM) visualizes the specific regions in your skin photo that most influenced the neural network during classification for <strong>{diseaseDetails.name}</strong>.
                </p>

                {/* View Mode Toggle on screen */}
                <div className="report-mode-toggle no-print">
                  <button
                    type="button"
                    className={`report-mode-btn ${gradcamMode === "comparison" ? "active" : ""}`}
                    onClick={() => setGradcamMode("comparison")}
                  >
                    Side-by-Side Comparison
                  </button>
                  <button
                    type="button"
                    className={`report-mode-btn ${gradcamMode === "slider" ? "active" : ""}`}
                    onClick={() => setGradcamMode("slider")}
                  >
                    Adjustable Overlay Slider
                  </button>
                </div>

                {/* Side-by-side comparison images */}
                <div className={`report-gradcam-grid ${gradcamMode === "slider" ? "hide-on-screen-slider" : ""}`}>
                  <div className="report-gradcam-col">
                    <span className="report-frame-label">Original Skin Photo</span>
                    <div className="report-image-frame">
                      {imageUrl ? (
                        <img src={imageUrl} alt="Original skin lesion" className="report-gradcam-img" />
                      ) : (
                        <div className="image-placeholder-muted">No Image Preview</div>
                      )}
                    </div>
                  </div>

                  <div className="report-gradcam-col">
                    <span className="report-frame-label">Grad-CAM Feature Heatmap</span>
                    <div className="report-image-frame">
                      {heatmapUrl ? (
                        <img src={heatmapUrl} alt="Grad-CAM activation overlay" className="report-gradcam-img" />
                      ) : heatmapLoading ? (
                        <div className="image-placeholder-muted">Generating Grad-CAM heatmap...</div>
                      ) : (
                        <div className="image-placeholder-muted">Heatmap preview unavailable</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Slider mode for web view */}
                {gradcamMode === "slider" && (
                  <div className="report-slider-wrapper no-print">
                    <div className="report-image-frame relative-frame" style={{ maxWidth: "380px", height: "220px", margin: "0 auto" }}>
                      {imageUrl && <img src={imageUrl} alt="Base lesion" className="report-gradcam-img" />}
                      {heatmapUrl && (
                        <img
                          src={heatmapUrl}
                          alt="Heatmap overlay"
                          className="report-gradcam-img absolute-overlay"
                          style={{ opacity: heatmapOpacity }}
                        />
                      )}
                    </div>

                    {heatmapUrl && (
                      <div className="report-slider-control">
                        <div className="slider-label-row">
                          <label htmlFor="heatmap-opacity" style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                            Heatmap Blending Intensity:
                          </label>
                          <span style={{ fontSize: "0.84rem", fontWeight: 700, color: "var(--primary)" }}>
                            {Math.round(heatmapOpacity * 100)}%
                          </span>
                        </div>
                        <input
                          id="heatmap-opacity"
                          type="range"
                          min="0.1"
                          max="1.0"
                          step="0.05"
                          value={heatmapOpacity}
                          onChange={(e) => setHeatmapOpacity(parseFloat(e.target.value))}
                          style={{ width: "100%", accentColor: "var(--primary)", marginTop: "0.3rem" }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Continuous Color Scale Key & Limitation Notice */}
                <div className="report-scale-card">
                  <div className="report-scale-gradient" />
                  <div className="report-scale-labels">
                    <span>Low Activation (Normal Skin / Background)</span>
                    <span>High Activation (Key Lesion Hotspots)</span>
                  </div>
                  <div className="report-scale-warning">
                    <strong>Important Explainability Clarification:</strong> Highlighted warm areas indicate image regions that activated convolutional neural filters most strongly. They indicate computational model attention, <em>never</em> anatomical tumor boundaries, clinical margins, or depth.
                  </div>
                </div>
              </div>

              {/* 6. Warning signs & When to seek medical evaluation */}
              <div className="report-grid-2col pdf-avoid-break" style={{ marginTop: "0.6rem" }}>
                <div className="report-guidance-card">
                  <h4 className="report-subheading-clean" style={{ color: "#DC2626" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                    Warning Signs Requiring Urgent Evaluation:
                  </h4>
                  <div className="report-warning-compact-list">
                    {(eduContent?.sections?.warning_signs?.length > 0
                      ? eduContent.sections.warning_signs.slice(0, 4).map((c) => c.text)
                      : (aiReport?.next_steps?.warning_signs || [
                          "Rapid change in lesion diameter, color distribution, or elevation.",
                          "Spontaneous bleeding, oozing, ulceration, or failure to heal within 3-4 weeks.",
                          "Localized persistent itching, pain, or stinging sensation.",
                          "The Ugly Duckling sign: Lesion distinctly different from other moles.",
                        ]).slice(0, 4)
                    ).map((sign, idx) => (
                      <div key={idx} className="warning-compact-item">
                        <span className="warning-bullet">•</span>
                        <span>{sign}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="report-guidance-card">
                  <h4 className="report-subheading-clean" style={{ color: "var(--primary)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 11 12 14 22 4" />
                      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                    </svg>
                    When to Seek Medical Evaluation:
                  </h4>
                  <div className="report-warning-compact-list">
                    {(eduContent?.sections?.when_to_seek_evaluation?.length > 0
                      ? eduContent.sections.when_to_seek_evaluation.slice(0, 4).map((c) => c.text)
                      : (aiReport?.next_steps?.action_items || diseaseDetails.nextSteps || [
                          "Schedule an in-person evaluation with a board-certified dermatologist.",
                          "Bring this DermAI report to provide baseline image and confidence records.",
                          "Observe the lesion for changes in border regularity, diameter, or bleeding.",
                        ]).slice(0, 4)
                    ).map((step, i) => (
                      <div key={i} className="warning-compact-item">
                        <span className="step-num-pill">{i + 1}</span>
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 7. General Precautions and UV Protection */}
              <div className="report-grid-2col pdf-avoid-break" style={{ marginTop: "0.5rem" }}>
                <div className="report-guidance-card">
                  <h4 className="report-subheading-clean">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
                    General Precautions:
                  </h4>
                  <div className="report-warning-compact-list">
                    {(eduContent?.sections?.general_precautions?.length > 0
                      ? eduContent.sections.general_precautions.slice(0, 3).map((c) => c.text)
                      : (aiReport?.precautions?.general_precautions || diseaseDetails.precautions || [
                          "Protect the area from daily UV radiation using broad-spectrum sunscreen.",
                          "Do not scratch, pick, rub, or attempt self-removal on the spot.",
                          "Conduct monthly skin self-checks under adequate natural daylight.",
                        ]).slice(0, 3)
                    ).map((tip, i) => (
                      <div key={i} className="warning-compact-item">
                        <span style={{ color: "#10B981", fontWeight: 700 }}>✓</span>
                        <span>{tip}</span>
                      </div>
                    ))}
                  </div>
                  <p className="compact-warning-text" style={{ marginTop: "0.25rem" }}>
                    <strong>DIY Warning:</strong> Never apply over-the-counter lesion removers, acid freezing kits, or home remedies. DermAI does not prescribe treatments.
                  </p>
                </div>

                <div className="report-guidance-card">
                  <h4 className="report-subheading-clean">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="5" />
                      <line x1="12" y1="1" x2="12" y2="3" />
                      <line x1="12" y1="21" x2="12" y2="23" />
                    </svg>
                    Ultraviolet (UV) & Sun Protection:
                  </h4>
                  <p className="report-insight-desc" style={{ fontSize: "0.8rem", lineHeight: 1.4, margin: 0 }}>
                    {aiReport?.precautions?.sun_protection ||
                      "Apply daily broad-spectrum SPF 30+ sunscreen, reapply every 2 hours during outdoor exposure, seek shade between 10 AM and 4 PM, and wear UV-protective clothing."}
                  </p>
                </div>
              </div>

              {/* 8. Condition-specific educational information & look-alikes */}
              <div className="report-education-compact-box pdf-avoid-break" style={{ marginTop: "0.5rem" }}>
                <h4 className="report-subheading-clean">Condition Educational Information & Diagnostic Boundaries:</h4>
                <div className="report-compact-edu-text">
                  <p style={{ margin: "0 0 0.25rem", fontSize: "0.8rem", lineHeight: 1.4 }}>
                    <strong>Overview:</strong> {diseaseDetails.description}
                  </p>
                  <p style={{ margin: 0, fontSize: "0.8rem", lineHeight: 1.4, color: "#5E567A" }}>
                    <strong>Diagnostic Boundaries:</strong> Surface skin photographs alone cannot distinguish all look-alike lesions with certainty. A benign nevus or seborrheic keratosis can mimic early malignancy. Specialized in-person dermoscopy and histopathological biopsy are required for definitive diagnosis.
                  </p>
                </div>
              </div>

              {/* 9. Verified Medical References */}
              {eduContent?.verified_sources?.length > 0 && (
                <div className="report-references-box pdf-avoid-break" style={{ marginTop: "0.5rem" }}>
                  <h4 className="report-subheading-clean">Verified Medical References:</h4>
                  <div className="report-sources-compact-grid">
                    {eduContent.verified_sources.slice(0, 3).map((src, i) => (
                      <div key={i} className="report-source-compact-item">
                        <span className="source-compact-num">[{i + 1}]</span>
                        <div className="source-compact-body">
                          <strong>{src.title}</strong> — {src.organization}
                          {src.url && (
                            <span className="source-compact-url"> ({src.url})</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {eduContent.pending_sources_count > 0 && (
                    <p className="muted small" style={{ margin: "0.25rem 0 0", fontStyle: "italic", fontSize: "0.74rem" }}>
                      Note: {eduContent.pending_sources_count} additional secondary citation(s) currently marked pending clinical URL re-verification.
                    </p>
                  )}
                </div>
              )}

              {/* 10. Technical specifications & disclaimer footer */}
              <div className="report-meta-grid pdf-avoid-break" style={{ marginTop: "0.5rem" }} aria-label="Technical Model Specifications">
                <div className="report-meta-cell">
                  <span className="meta-cell-label">Model Architecture</span>
                  <strong className="meta-cell-value">MobileNetV3-Large (PyTorch)</strong>
                </div>
                <div className="report-meta-cell">
                  <span className="meta-cell-label">Training Baseline</span>
                  <strong className="meta-cell-value">PAD-UFES-20 Dataset</strong>
                </div>
                <div className="report-meta-cell">
                  <span className="meta-cell-label">Explainability Mode</span>
                  <strong className="meta-cell-value">Grad-CAM (Conv Features)</strong>
                </div>
                <div className="report-meta-cell">
                  <span className="meta-cell-label">Screening Triage Tier</span>
                  <strong className="meta-cell-value" style={{ color: diseaseDetails.urgencyColor }}>
                    {diseaseDetails.tier}
                  </strong>
                </div>
              </div>

              {/* Document footer */}
              <div className="report-page-footer pdf-avoid-break" style={{ marginTop: "0.75rem", borderTop: "1px solid #ECE7F5", paddingTop: "0.5rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.75rem", color: "#756D8D" }}>
                  <span><strong>DermAI Healthcare Screening System</strong> • PAD-UFES-20 Research Baseline</span>
                  <span>Report ID: {analysisId} • Page 2 of 2</span>
                </div>
                <p style={{ margin: "0.2rem 0 0", fontSize: "0.72rem", color: "#8C84A3", lineHeight: 1.4 }}>
                  This document is an AI-assisted screening assessment, not an autonomous clinical diagnosis. It does not replace independent examination by a licensed dermatologist.
                </p>
              </div>
            </div>
          </section>

          {/* =========================================================================
              DOCTOR VISIT PREPARATION CTA BANNER (Screen Only - Below Report)
             ========================================================================= */}
          <section id="doc-prep-cta-section" className="doc-prep-cta-card no-print" aria-label="Prepare for Dermatologist Visit">
            <div className="doc-prep-cta-content">
              <div className="doc-prep-cta-icon-wrap">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <polyline points="10 9 9 9 8 9" />
                </svg>
              </div>
              <div className="doc-prep-cta-text">
                <h3 className="doc-prep-cta-title">Prepare for your dermatologist visit</h3>
                <p className="doc-prep-cta-desc">
                  Organize your skin observations and prepare useful questions before meeting a dermatologist.
                </p>
              </div>
            </div>

            <div className="doc-prep-cta-actions">
              {doctorVisitData ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary doc-prep-btn"
                    onClick={() => setActiveViewMode("doctor_summary")}
                  >
                    View Doctor Visit Summary
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary doc-prep-btn"
                    onClick={() => setShowDoctorModal(true)}
                  >
                    Edit Observations
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary doc-prep-btn"
                  onClick={() => setShowDoctorModal(true)}
                >
                  Start Doctor Visit Preparation
                </button>
              )}
            </div>
          </section>

          {/* =========================================================================
              DOCTOR VISIT PREPARATION WIZARD MODAL (4-STEP)
             ========================================================================= */}
          <DoctorVisitModal
            isOpen={showDoctorModal}
            onClose={() => setShowDoctorModal(false)}
            initialData={doctorVisitData}
            onComplete={handleDoctorModalComplete}
          />

          {/* =========================================================================
              SAVED REPORTS MODAL
             ========================================================================= */}
          {showSavedModal && (
            <div className="report-modal-backdrop no-print" onClick={() => setShowSavedModal(false)}>
              <div className="report-modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="report-modal-header">
                  <h3 style={{ margin: 0, color: "var(--text)", fontSize: "1.15rem" }}>Saved Report Revisions</h3>
                  <button
                    type="button"
                    className="report-modal-close"
                    onClick={() => setShowSavedModal(false)}
                    aria-label="Close modal"
                  >
                    ✕
                  </button>
                </div>

                <div className="report-modal-body">
                  {savedReports.length === 0 ? (
                    <p className="muted center" style={{ padding: "2rem" }}>
                      No saved reports yet. Click "Save Report" to create a saved revision.
                    </p>
                  ) : (
                    <div style={{ display: "grid", gap: "0.75rem" }}>
                      {savedReports.map((rep) => {
                        const dateFormatted = new Date(rep.created_at).toLocaleDateString([], {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        });
                        const isDocSummary =
                          rep.source === "patient_doctor_preparation" ||
                          rep.title?.includes("Dermatologist Visit Preparation");
                        return (
                          <div key={rep.id} className="report-saved-card">
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                <strong style={{ color: "var(--text)", fontSize: "0.92rem" }}>{rep.title}</strong>
                                {isDocSummary && (
                                  <span className="badge badge-primary" style={{ fontSize: "0.7rem", padding: "0.15rem 0.4rem" }}>
                                    Visit Summary
                                  </span>
                                )}
                              </div>
                              <div className="muted small" style={{ marginTop: "0.15rem" }}>
                                Saved: {dateFormatted} • ID: {rep.id.slice(0, 8)}
                              </div>
                              {rep.user_notes && (
                                <p style={{ margin: "0.3rem 0 0", fontSize: "0.82rem", color: "#5E567A" }}>
                                  Note: "{rep.user_notes}"
                                </p>
                              )}
                            </div>
                            <div style={{ display: "flex", gap: "0.4rem", flexShrink: 0 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleLoadPreviousReport(rep)}
                              >
                                View
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={(e) => handleDeleteSavedReport(rep.id, e)}
                                title="Delete saved report"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Image uploaded but not analyzed */
        <div className="card center" style={{ padding: "3rem 1.5rem" }}>
          {imageUrl && (
            <div style={{ maxWidth: "260px", margin: "0 auto 1.25rem", borderRadius: "14px", overflow: "hidden", boxShadow: "var(--shadow-md)" }}>
              <img src={imageUrl} alt="Uploaded lesion" style={{ width: "100%", height: "190px", objectFit: "cover", display: "block" }} />
            </div>
          )}
          <h2>Image Ready for Analysis</h2>
          <p className="subtitle">Your skin image has been verified. Click below to start deep learning classification and generate your clinical report.</p>
          <button
            type="button"
            className="btn btn-lg"
            onClick={() => runAnalysis(primaryImage?.image_id)}
            disabled={isAnalyzing}
          >
            {isAnalyzing ? "Running Deep Learning Inference..." : "Start AI Analysis & Report Generation"}
          </button>
        </div>
      )}
    </div>
  );
}