import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { getDiseaseDetails } from "../utils/diseaseInfo.js";
import "./ClinicianDashboard.css";

export default function ClinicianDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Filters
  const [urgencyFilter, setUrgencyFilter] = useState("all");
  const [reviewedFilter, setReviewedFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Review Modal state
  const [activeReviewCase, setActiveReviewCase] = useState(null);
  const [reviewVerdict, setReviewVerdict] = useState("Biopsy Recommended");
  const [reviewNotes, setReviewNotes] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (user && user.role !== "clinician" && user.role !== "admin") {
      navigate("/dashboard");
      return;
    }
    loadData();
  }, [user]);

  async function loadData(isManualRefresh = false) {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [statsData, casesData] = await Promise.all([
        api.getClinicianStats(),
        api.listClinicianCases({ limit: 100 }),
      ]);
      setStats(statsData);
      setCases(casesData.cases || []);
    } catch (err) {
      setError(err.message || "Failed to load clinical cases queue.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function handleOpenReview(c) {
    setActiveReviewCase(c);
    setReviewVerdict("Biopsy Recommended");
    setReviewNotes(c.doctor_notes || "");
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    if (!activeReviewCase) return;
    setSubmittingReview(true);
    try {
      await api.saveClinicianNotes(activeReviewCase.case_id, {
        verdict: reviewVerdict,
        notes: reviewNotes,
      });

      setToast({
        type: "success",
        text: `Clinical evaluation for Case #${activeReviewCase.case_id.slice(0, 8)} recorded successfully.`,
      });

      // Update case locally
      setCases((prev) =>
        prev.map((item) =>
          item.case_id === activeReviewCase.case_id
            ? {
                ...item,
                has_doctor_review: true,
                doctor_notes: `[${reviewVerdict}] ${reviewNotes}`,
              }
            : item
        )
      );

      // Refresh stats
      api.getClinicianStats().then((s) => setStats(s)).catch(() => {});
      setActiveReviewCase(null);
    } catch (err) {
      setToast({ type: "error", text: err.message || "Failed to save review notes." });
    } finally {
      setSubmittingReview(false);
    }
  }

  // Pre-calculated filter counts
  const highRiskCount = useMemo(() => cases.filter((c) => c.urgency === "high").length, [cases]);
  const modRiskCount = useMemo(() => cases.filter((c) => c.urgency === "moderate").length, [cases]);
  const lowRiskCount = useMemo(() => cases.filter((c) => c.urgency === "low").length, [cases]);

  const filteredCases = useMemo(() => {
    let result = [...cases];

    if (urgencyFilter !== "all") {
      result = result.filter((c) => c.urgency === urgencyFilter);
    }

    if (reviewedFilter === "pending") {
      result = result.filter((c) => !c.has_doctor_review);
    } else if (reviewedFilter === "reviewed") {
      result = result.filter((c) => c.has_doctor_review);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (c) =>
          c.case_id.toLowerCase().includes(q) ||
          c.patient_email.toLowerCase().includes(q) ||
          (c.predicted_class && c.predicted_class.toLowerCase().includes(q))
      );
    }

    return result;
  }, [cases, urgencyFilter, reviewedFilter, searchQuery]);

  const reviewedPercentage = stats && stats.total_cases > 0
    ? Math.round((stats.reviewed_cases / stats.total_cases) * 100)
    : 0;

  return (
    <div className="clinician-page-wrapper">
      <div className="clinician-content-container">
        {/* Toast Notification */}
        {toast && (
          <div
            className={`saas-toast-banner ${toast.type === "error" ? "toast-error" : "toast-success"}`}
            style={{ marginBottom: "1.25rem" }}
          >
            <span className="toast-text">{toast.text}</span>
            <button type="button" className="toast-dismiss-btn" onClick={() => setToast(null)}>
              ✕
            </button>
          </div>
        )}

        {/* Page Hero Header */}
        <div className="clinician-hero-header">
          <div className="clinician-hero-title-group">
            <div className="clinician-category-pill">
              <span className="clinician-category-dot" />
              DermAI Decision Support
            </div>
            <h1 className="clinician-hero-title">
              Doctor Clinical Queue
              <span className="clinician-doctor-chip">Specialist Portal</span>
            </h1>
            <p className="clinician-hero-desc">
              Review AI-prioritized skin lesion cases, verify differential diagnoses, inspect Grad-CAM attention maps, and record clinical management directives.
            </p>
          </div>

          <div className="clinician-hero-actions">
            <button
              type="button"
              className="btn-saas-secondary"
              onClick={() => loadData(true)}
              disabled={loading || refreshing}
              title="Refresh queue"
            >
              <svg
                className={refreshing ? "spin-icon" : ""}
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
              <span>{refreshing ? "Refreshing..." : "Refresh Queue"}</span>
            </button>
          </div>
        </div>

        {/* KPI Statistics Row */}
        {stats && (
          <div className="clinician-kpi-row">
            {/* Card 1: Total Queue */}
            <div className="saas-kpi-card">
              <div className="kpi-card-top">
                <span className="kpi-label">Active Queue</span>
                <div className="kpi-icon-bubble kpi-bubble-purple">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                </div>
              </div>
              <div className="kpi-big-number">{stats.total_cases}</div>
              <div className="kpi-subtext">Total patient cases awaiting care</div>
            </div>

            {/* Card 2: Urgent Triage */}
            <div className="saas-kpi-card">
              <div className="kpi-card-top">
                <span className="kpi-label">Urgent Attention</span>
                <div className="kpi-icon-bubble kpi-bubble-danger">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
              </div>
              <div className="kpi-big-number" style={{ color: "#DC2626" }}>
                {stats.high_risk_cases}
              </div>
              <div className="kpi-subtext">
                <span className="kpi-accent-danger">Malignant Risk</span> (MEL / BCC)
              </div>
            </div>

            {/* Card 3: Moderate Risk */}
            <div className="saas-kpi-card">
              <div className="kpi-card-top">
                <span className="kpi-label">Moderate Risk</span>
                <div className="kpi-icon-bubble kpi-bubble-amber">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </div>
              </div>
              <div className="kpi-big-number" style={{ color: "#D97706" }}>
                {stats.moderate_risk_cases}
              </div>
              <div className="kpi-subtext">Pre-cancerous / Atypical lesions</div>
            </div>

            {/* Card 4: Reviewed */}
            <div className="saas-kpi-card">
              <div className="kpi-card-top">
                <span className="kpi-label">Reviewed Cases</span>
                <div className="kpi-icon-bubble kpi-bubble-emerald">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                </div>
              </div>
              <div className="kpi-big-number">
                {stats.reviewed_cases}
                <span style={{ fontSize: "1rem", color: "#64748B", fontWeight: 500 }}>
                  /{stats.total_cases}
                </span>
              </div>
              <div className="kpi-progress-bar">
                <div className="kpi-progress-fill" style={{ width: `${reviewedPercentage}%` }} />
              </div>
              <div className="kpi-subtext" style={{ marginTop: "0.4rem" }}>
                {reviewedPercentage}% completed • {stats.total_cases - stats.reviewed_cases} pending
              </div>
            </div>
          </div>
        )}

        {/* Filter & Search Toolbar */}
        <div className="clinician-controls-card">
          <div className="search-input-wrapper">
            <svg
              className="search-input-icon"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              className="search-input-field"
              placeholder="Search by case ID, patient email, or diagnosis..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchQuery("")}
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          <div className="filter-segments-group">
            <button
              type="button"
              className={`segment-btn ${urgencyFilter === "all" ? "active" : ""}`}
              onClick={() => setUrgencyFilter("all")}
            >
              All Tiers
              <span className="segment-count-badge">{cases.length}</span>
            </button>
            <button
              type="button"
              className={`segment-btn ${urgencyFilter === "high" ? "active" : ""}`}
              onClick={() => setUrgencyFilter("high")}
            >
              Urgent
              <span className="segment-count-badge">{highRiskCount}</span>
            </button>
            <button
              type="button"
              className={`segment-btn ${urgencyFilter === "moderate" ? "active" : ""}`}
              onClick={() => setUrgencyFilter("moderate")}
            >
              Moderate
              <span className="segment-count-badge">{modRiskCount}</span>
            </button>
            <button
              type="button"
              className={`segment-btn ${urgencyFilter === "low" ? "active" : ""}`}
              onClick={() => setUrgencyFilter("low")}
            >
              Routine
              <span className="segment-count-badge">{lowRiskCount}</span>
            </button>
          </div>

          <div className="status-dropdown-wrap">
            <select
              className="saas-select-field"
              value={reviewedFilter}
              onChange={(e) => setReviewedFilter(e.target.value)}
            >
              <option value="all">All Review Statuses</option>
              <option value="pending">Needs Clinician Review</option>
              <option value="reviewed">Evaluation Completed</option>
            </select>
          </div>
        </div>

        {/* Clinical Cases Queue Card */}
        <div className="clinician-table-card">
          <div className="clinician-card-header">
            <h2 className="clinician-card-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7044D4" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              </svg>
              Triage Review Queue
            </h2>
            <div className="clinician-card-meta">
              Showing <strong>{filteredCases.length}</strong> of {cases.length} patient cases
            </div>
          </div>

          {/* Desktop/Tablet Table Layout */}
          <div className="saas-table-responsive">
            <table className="saas-medical-table">
              <thead>
                <tr>
                  <th>Case ID</th>
                  <th>Patient</th>
                  <th>Received</th>
                  <th>AI Finding</th>
                  <th>Confidence</th>
                  <th>Triage Priority</th>
                  <th>Review Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCases.length === 0 ? (
                  <tr>
                    <td colSpan="8">
                      <div className="saas-empty-state">
                        <div className="empty-state-bubble">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="11" cy="11" r="8" />
                            <line x1="21" y1="21" x2="16.65" y2="16.65" />
                          </svg>
                        </div>
                        <h3 className="empty-state-title">No patient cases match your filters</h3>
                        <p className="empty-state-desc">
                          Try adjusting your search terms or clearing the selected triage tier filters.
                        </p>
                        <button
                          type="button"
                          className="btn-saas-secondary"
                          onClick={() => {
                            setUrgencyFilter("all");
                            setReviewedFilter("all");
                            setSearchQuery("");
                          }}
                        >
                          Clear All Filters
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredCases.map((c) => {
                    const disease = getDiseaseDetails(c.predicted_class || "UNKNOWN");
                    const confPct = c.confidence ? Math.round(c.confidence * 100) : 0;
                    const dateStr = new Date(c.created_at).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    });

                    return (
                      <tr key={c.case_id}>
                        <td>
                          <Link to={`/cases/${c.case_id}`} className="case-id-code" title="View Full Scan">
                            #{c.case_id.slice(0, 8)}
                          </Link>
                        </td>
                        <td>
                          <div className="patient-cell-wrap">
                            <span className="patient-email-text" title={c.patient_email}>
                              {c.patient_email}
                            </span>
                            <span className="patient-id-sub">ID: {c.patient_id.slice(0, 8)}</span>
                          </div>
                        </td>
                        <td>
                          <span style={{ color: "#475569", whiteSpace: "nowrap" }}>{dateStr}</span>
                        </td>
                        <td>
                          <div className="diagnosis-cell">
                            <span className="diagnosis-name">{disease.name}</span>
                            <span className="diagnosis-category">{disease.category}</span>
                          </div>
                        </td>
                        <td>
                          <div className="confidence-meter-wrap">
                            <div className="confidence-track">
                              <div
                                className={`confidence-bar ${
                                  confPct >= 75 ? "conf-high" : confPct >= 50 ? "conf-medium" : "conf-low"
                                }`}
                                style={{ width: `${confPct}%` }}
                              />
                            </div>
                            <span className="confidence-pct-label">{confPct}%</span>
                          </div>
                        </td>
                        <td>
                          {c.urgency === "high" && (
                            <span className="urgency-saas-badge urgency-badge-high">
                              <span className="urgency-dot" />
                              High Priority
                            </span>
                          )}
                          {c.urgency === "moderate" && (
                            <span className="urgency-saas-badge urgency-badge-moderate">
                              <span className="urgency-dot" />
                              Moderate
                            </span>
                          )}
                          {c.urgency === "low" && (
                            <span className="urgency-saas-badge urgency-badge-low">
                              <span className="urgency-dot" />
                              Routine
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="review-status-cell">
                            {c.has_doctor_review ? (
                              <>
                                <span className="review-badge-completed">
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                  Reviewed
                                </span>
                                {c.doctor_notes && (
                                  <span className="doctor-note-snippet" title={c.doctor_notes}>
                                    {c.doctor_notes}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="review-badge-unreviewed">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="12" cy="12" r="10" />
                                  <line x1="12" y1="8" x2="12" y2="12" />
                                  <line x1="12" y1="16" x2="12.01" y2="16" />
                                </svg>
                                Needs Review
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="table-actions-cell">
                          <button
                            type="button"
                            className="btn-table-review"
                            onClick={() => handleOpenReview(c)}
                          >
                            {c.has_doctor_review ? "Edit Review" : "Review"}
                          </button>
                          <Link to={`/cases/${c.case_id}`} className="btn-table-view">
                            Scan Detail
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout (Screen width < 768px) */}
          <div className="clinician-mobile-list">
            {filteredCases.length === 0 ? (
              <div className="saas-empty-state" style={{ padding: "2rem 1rem" }}>
                <h3 className="empty-state-title">No patient cases found</h3>
                <p className="empty-state-desc">Try clearing the active filters.</p>
              </div>
            ) : (
              filteredCases.map((c) => {
                const disease = getDiseaseDetails(c.predicted_class || "UNKNOWN");
                const confPct = c.confidence ? Math.round(c.confidence * 100) : 0;
                const dateStr = new Date(c.created_at).toLocaleDateString();

                return (
                  <div key={c.case_id} className="mobile-case-card">
                    <div className="mobile-card-top">
                      <Link to={`/cases/${c.case_id}`} className="case-id-code">
                        #{c.case_id.slice(0, 8)}
                      </Link>
                      {c.urgency === "high" && (
                        <span className="urgency-saas-badge urgency-badge-high">High Priority</span>
                      )}
                      {c.urgency === "moderate" && (
                        <span className="urgency-saas-badge urgency-badge-moderate">Moderate</span>
                      )}
                      {c.urgency === "low" && (
                        <span className="urgency-saas-badge urgency-badge-low">Routine</span>
                      )}
                    </div>

                    <div className="mobile-patient-line">
                      <strong>Patient:</strong> {c.patient_email} • {dateStr}
                    </div>

                    <div className="mobile-diagnosis-block">
                      <div style={{ fontWeight: 600, color: "#0F172A", marginBottom: "0.25rem" }}>
                        {disease.name} ({confPct}% AI confidence)
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "#64748B" }}>{disease.category}</div>
                    </div>

                    <div>
                      {c.has_doctor_review ? (
                        <span className="review-badge-completed">Reviewed by Doctor</span>
                      ) : (
                        <span className="review-badge-unreviewed">Needs Clinical Review</span>
                      )}
                    </div>

                    <div className="mobile-card-actions">
                      <button
                        type="button"
                        className="btn-table-review"
                        onClick={() => handleOpenReview(c)}
                      >
                        {c.has_doctor_review ? "Edit Review" : "Review Case"}
                      </button>
                      <Link to={`/cases/${c.case_id}`} className="btn-table-view">
                        View Scan
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Disease Incidence Breakdown */}
        {stats && stats.disease_distribution && Object.keys(stats.disease_distribution).length > 0 && (
          <div className="clinician-analytics-section">
            <div className="analytics-header-row">
              <h3 className="analytics-title">
                Workload Disease Incidence Distribution
              </h3>
              <span style={{ fontSize: "0.8rem", color: "#64748B" }}>
                Classification breakdown across {stats.total_cases} total patient records
              </span>
            </div>

            <div className="distribution-grid">
              {Object.entries(stats.disease_distribution).map(([code, count]) => {
                const disease = getDiseaseDetails(code);
                const pct = stats.total_cases > 0 ? Math.round((count / stats.total_cases) * 100) : 0;
                const isUrgent = disease.tier === "High Priority";

                return (
                  <div key={code} className="distribution-item">
                    <div className="distribution-meta">
                      <span>
                        <strong style={{ color: "#0F172A" }}>{disease.name}</strong> ({code})
                      </span>
                      <span style={{ color: "#64748B", fontWeight: 500 }}>
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="distribution-track">
                      <div
                        className={`distribution-fill ${isUrgent ? "fill-danger" : ""}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Clinical Review Modal Dialog */}
        {activeReviewCase && (
          <div className="saas-modal-backdrop" onClick={() => setActiveReviewCase(null)}>
            <div
              className="saas-modal-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-review-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="saas-modal-header">
                <h3 id="modal-review-title" className="saas-modal-title">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7044D4" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  Dermatologist Clinical Evaluation
                </h3>
                <button
                  type="button"
                  className="saas-modal-close"
                  onClick={() => setActiveReviewCase(null)}
                  title="Close dialog"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmitReview}>
                <div className="saas-modal-body">
                  {/* Case Recap Banner */}
                  <div className="case-recap-banner">
                    <div className="recap-field">
                      <span className="recap-label">Case ID</span>
                      <span className="recap-value" style={{ fontFamily: "monospace", color: "#7044D4" }}>
                        #{activeReviewCase.case_id.slice(0, 8)}
                      </span>
                    </div>
                    <div className="recap-field">
                      <span className="recap-label">Patient Contact</span>
                      <span className="recap-value" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {activeReviewCase.patient_email}
                      </span>
                    </div>
                    <div className="recap-field">
                      <span className="recap-label">AI Finding</span>
                      <span className="recap-value">
                        {getDiseaseDetails(activeReviewCase.predicted_class || "").name} (
                        {activeReviewCase.confidence ? Math.round(activeReviewCase.confidence * 100) : 0}%)
                      </span>
                    </div>
                    <div className="recap-field">
                      <span className="recap-label">Triage Priority</span>
                      <span className="recap-value" style={{ textTransform: "capitalize" }}>
                        {activeReviewCase.urgency} Priority
                      </span>
                    </div>
                  </div>

                  <div className="saas-form-field">
                    <label className="saas-field-label">Clinical Verdict & Management Directive</label>
                    <select
                      className="saas-input-select"
                      value={reviewVerdict}
                      onChange={(e) => setReviewVerdict(e.target.value)}
                    >
                      <option value="Confirmed Malignancy - Urgent Excision">Confirmed Malignancy - Urgent Excision</option>
                      <option value="High Suspicion - Biopsy Recommended">High Suspicion - Biopsy Recommended</option>
                      <option value="Atypical Lesion - Clinical Dermoscopy in 30 Days">Atypical Lesion - Dermoscopy in 30 Days</option>
                      <option value="Benign Lesion - Routine Observation">Benign Lesion - Routine Annual Observation</option>
                      <option value="Discordant / Inconclusive - In-Person Exam">Discordant / Inconclusive - In-Person Exam</option>
                    </select>
                  </div>

                  <div className="saas-form-field">
                    <label className="saas-field-label">Specialist Notes & Patient Instructions</label>
                    <textarea
                      className="saas-textarea"
                      rows="4"
                      placeholder="Enter clinical observations, dermoscopy notes, surgical/biopsy instructions, or lifestyle precautions..."
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="saas-modal-footer">
                  <button
                    type="button"
                    className="btn-saas-secondary"
                    onClick={() => setActiveReviewCase(null)}
                    disabled={submittingReview}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-saas-primary"
                    disabled={submittingReview}
                  >
                    {submittingReview ? "Recording Review..." : "Confirm & Save Clinical Review"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
