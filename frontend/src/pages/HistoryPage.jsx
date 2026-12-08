import { useEffect, useState, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import * as api from "../api/client.js";
import ErrorBanner from "../components/ErrorBanner.jsx";
import { getDiseaseDetails } from "../utils/diseaseInfo.js";

function HistoryItem({ c, onDeleteCase, onShowToast }) {
  const [prediction, setPrediction] = useState(null);
  const [thumbUrl, setThumbUrl] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // Fetch predictions for this case
    api
      .listCasePredictions(c.case_id)
      .then((preds) => {
        if (!cancelled && preds && preds.length > 0) {
          setPrediction(preds[0]);
        }
      })
      .catch(() => {});

    // Fetch thumbnail if image exists
    const firstImg = c.images?.[0];
    if (firstImg) {
      api
        .fetchImageBlob(c.case_id, firstImg.image_id)
        .then((blob) => {
          if (!cancelled) setThumbUrl(URL.createObjectURL(blob));
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [c.case_id, c.images]);

  async function handleDelete(e) {
    e.preventDefault();
    e.stopPropagation();

    const confirmed = window.confirm(
      "Are you sure you want to delete this skin analysis record? This action cannot be undone."
    );
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      await api.deleteCase(c.case_id);
      if (onShowToast) {
        onShowToast("success", "Analysis record deleted successfully.");
      }
      if (onDeleteCase) {
        onDeleteCase(c.case_id);
      }
    } catch (err) {
      if (err.status === 404 || err.message?.includes("No case exists") || err.message?.includes("not found")) {
        if (onShowToast) {
          onShowToast("success", "Analysis record deleted successfully.");
        }
        if (onDeleteCase) {
          onDeleteCase(c.case_id);
        }
        return;
      }
      const msg = "Failed to delete case: " + (err.message || "Please try again.");
      if (onShowToast) {
        onShowToast("error", msg);
      } else {
        window.alert(msg);
      }
      setIsDeleting(false);
    }
  }

  const diseaseCode = prediction?.predicted_class || (c.status === "completed" ? "ANALYZED" : "UPLOADED");
  const dInfo = getDiseaseDetails(diseaseCode);
  const confPct = prediction ? ((prediction.confidence || 0) * 100).toFixed(1) : null;
  const dateStr = new Date(c.created_at).toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" });
  const timeStr = new Date(c.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  const caseShortId = `DA-${c.case_id.slice(0, 6).toUpperCase()}`;

  return (
    <div
      className={`saas-history-card ${isDeleting ? "is-deleting" : ""}`}
      style={isDeleting ? { opacity: 0.35, pointerEvents: "none", transition: "opacity 0.2s" } : undefined}
    >
      <div className="history-card-inner">
        {/* Left Side: Thumbnail & Diagnostic Information */}
        <div className="history-card-left">
          <Link to={`/cases/${c.case_id}`} className="history-thumb-link" title="Open analysis details">
            {thumbUrl ? (
              <img src={thumbUrl} alt="Skin lesion thumbnail" className="history-thumb-img" />
            ) : (
              <div className="history-thumb-placeholder">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </div>
            )}
          </Link>

          <div className="history-card-info">
            <div className="history-title-row">
              <Link to={`/cases/${c.case_id}`} className="history-card-name">
                {prediction ? dInfo.name : "Skin Image Analysis"}
              </Link>
              <span className="history-case-id-chip">{caseShortId}</span>
            </div>

            <div className="history-meta-row">
              <span className="history-meta-item">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>{dateStr} • {timeStr}</span>
              </span>
              <span className="history-meta-dot">•</span>
              <span className={`history-status-indicator ${c.status === "completed" ? "status-done" : "status-pending"}`}>
                <span className="status-dot" />
                <span>{c.status === "completed" ? "Completed" : c.status}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right Side: Confidence Badge, View Details Link & Delete Action */}
        <div className="history-card-right">
          {confPct ? (
            <div className="history-conf-badge" title="AI Model Prediction Confidence">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>{confPct}% Confidence</span>
            </div>
          ) : (
            <span className="history-status-badge">
              {c.status}
            </span>
          )}

          <div className="history-card-actions">
            <Link to={`/cases/${c.case_id}`} className="history-view-btn">
              <span>View Details</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>

            <button
              type="button"
              className="history-delete-btn"
              onClick={handleDelete}
              disabled={isDeleting}
              title="Delete this analysis record"
              aria-label="Delete this analysis record"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const [cases, setCases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("recent"); // "recent" | "oldest" | "completed" | "all"
  const [searchQuery, setSearchQuery] = useState("");

  // Modern Toast notification banner
  const [toastMessage, setToastMessage] = useState(null);
  const toastTimeoutRef = useRef(null);

  function showToast(type, text) {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToastMessage({ type, text });
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  }

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    setIsLoading(true);
    api
      .listCases({ limit: 100 })
      .then((items) => setCases(items || []))
      .catch((err) => setError(err))
      .finally(() => setIsLoading(false));
  }, []);

  function handleCaseDeleted(deletedCaseId) {
    setCases((prev) => prev.filter((item) => item.case_id !== deletedCaseId));
  }

  // Filter and Sort cases (including "Oldest First" and search filtering)
  const filteredCases = useMemo(() => {
    let result = [...cases];

    if (filter === "completed") {
      result = result.filter((c) => c.status === "completed");
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((c) => {
        const idMatch = c.case_id.toLowerCase().includes(q);
        const statusMatch = c.status?.toLowerCase().includes(q);
        const dateMatch = new Date(c.created_at).toLocaleDateString().toLowerCase().includes(q);
        return idMatch || statusMatch || dateMatch;
      });
    }

    if (filter === "oldest") {
      // Oldest first: sort ascending by date
      result.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else {
      // Recent first (or all): sort descending by date
      result.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    return result;
  }, [cases, filter, searchQuery]);

  const totalCasesCount = cases.length;
  const completedCasesCount = cases.filter((c) => c.status === "completed" || c.images?.length > 0).length;

  return (
    <div className="history-saas-container">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div
          className={`saas-toast-banner ${
            toastMessage.type === "error" ? "toast-error" : "toast-success"
          }`}
          role="status"
        >
          <div className="toast-icon-circle">
            {toastMessage.type === "error" ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
          </div>
          <span className="toast-text">{toastMessage.text}</span>
          <button
            type="button"
            className="toast-dismiss-btn"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss message"
          >
            ✕
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="history-saas-header">
        <div className="history-header-titles">
          <h1 className="history-page-title">Prediction History</h1>
          <p className="history-page-subtitle">
            Past skin lesion analyses, clinical predictions, and AI assessment records
          </p>
        </div>

        {/* Quick Metrics Chips */}
        <div className="history-header-chips">
          <div className="history-stat-chip">
            <span className="chip-icon">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </span>
            <span className="chip-text">
              <strong>{isLoading ? "..." : totalCasesCount}</strong> Total Records
            </span>
          </div>

          <div className="history-stat-chip completed-chip">
            <span className="chip-icon">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
            <span className="chip-text">
              <strong>{isLoading ? "..." : completedCasesCount}</strong> Completed
            </span>
          </div>
        </div>
      </div>

      {/* Responsive Toolbar */}
      <div className="history-toolbar-card">
        <div className="history-toolbar-left">
          {/* Real-time search input */}
          <div className="history-search-wrapper">
            <span className="history-search-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              type="text"
              placeholder="Search by ID, disease, or date..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="history-search-input"
              aria-label="Search analyses"
            />
            {searchQuery && (
              <button
                type="button"
                className="history-clear-search"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter/Sort select */}
          <div className="history-select-wrapper">
            <span className="history-select-icon">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="4" y1="21" x2="4" y2="14" />
                <line x1="4" y1="10" x2="4" y2="3" />
                <line x1="12" y1="21" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12" y2="3" />
                <line x1="20" y1="21" x2="20" y2="16" />
                <line x1="20" y1="12" x2="20" y2="3" />
                <line x1="1" y1="14" x2="7" y2="14" />
                <line x1="9" y1="8" x2="15" y2="8" />
                <line x1="17" y1="16" x2="23" y2="16" />
              </svg>
            </span>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="history-filter-select"
              aria-label="Filter analyses"
            >
              <option value="recent">Recent First (Newest)</option>
              <option value="oldest">Oldest First</option>
              <option value="completed">Completed Analyses Only</option>
              <option value="all">All Analyses</option>
            </select>
          </div>
        </div>

        <div className="history-toolbar-right">
          {/* New Analysis Button */}
          <Link to="/scan" className="history-new-analysis-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span>New Analysis</span>
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} title="Could not load your analysis history." />

      {/* Main Content Area */}
      {isLoading ? (
        <div className="history-loading-card">
          <div className="analysis-spinner-ring" />
          <p className="loading-text">Loading historical clinical records...</p>
        </div>
      ) : cases.length === 0 ? (
        <div className="history-empty-saas-card">
          <div className="empty-icon-wrap">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
          </div>
          <h2 className="empty-title">No Previous Analyses Recorded</h2>
          <p className="empty-subtitle">
            When you capture or upload skin lesion photos, your structured diagnosis records, confidence scores, and Grad-CAM heatmaps will be organized here.
          </p>
          <Link to="/scan" className="empty-cta-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span>Start Your First Skin Check</span>
          </Link>
        </div>
      ) : filteredCases.length === 0 ? (
        <div className="history-empty-saas-card">
          <div className="empty-icon-wrap neutral">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </div>
          <h2 className="empty-title">No Matching Records Found</h2>
          <p className="empty-subtitle">
            No analysis records matched your search query or filter. Try clearing your search keyword.
          </p>
          <button
            type="button"
            className="empty-reset-btn"
            onClick={() => {
              setSearchQuery("");
              setFilter("recent");
            }}
          >
            Clear Search & Filters
          </button>
        </div>
      ) : (
        <div className="history-results-section">
          <div className="history-list-count-row">
            <span className="results-count-text">
              Showing <strong>{filteredCases.length}</strong> {filteredCases.length === 1 ? "record" : "records"}
            </span>
          </div>

          <div className="history-cards-stack">
            {filteredCases.map((c) => (
              <HistoryItem
                key={c.case_id}
                c={c}
                onDeleteCase={handleCaseDeleted}
                onShowToast={showToast}
              />
            ))}
          </div>

          <div className="history-tracking-footer-card">
            <div className="footer-card-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <polyline points="9 12 11 14 15 10" />
              </svg>
            </div>
            <div className="footer-card-content">
              <h3 className="footer-card-title">Dermatological Health Tracking</h3>
              <p className="footer-card-text">
                Regular photographic tracking helps identify evolving lesion features (ABCDE criteria: Asymmetry, Border, Color, Diameter, Evolution). If you notice ongoing growth or bleeding, consult a board-certified dermatologist promptly.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
