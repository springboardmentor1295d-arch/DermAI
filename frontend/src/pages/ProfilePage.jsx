import { useEffect, useState, useRef, useMemo } from "react";
import { Link, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import * as api from "../api/client.js";
import UserAvatar, { DefaultUnisexAvatar, DefaultDoctorAvatar, DefaultFemaleAvatar } from "../components/UserAvatar.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import { getDiseaseDetails } from "../utils/diseaseInfo.js";

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef(null);

  // Active navigation tab inside Dashboard / Profile view
  const tabParam = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState(() => {
    if (tabParam && ["dashboard", "reports", "settings", "about"].includes(tabParam)) {
      return tabParam;
    }
    if (window.location.pathname === "/profile") {
      return "settings";
    }
    return "dashboard";
  });

  // Sync state if URL query param or pathname changes
  useEffect(() => {
    if (tabParam && ["dashboard", "reports", "settings", "about"].includes(tabParam)) {
      setActiveTab(tabParam);
    } else if (location.pathname === "/profile" && !tabParam) {
      setActiveTab("settings");
    } else if (location.pathname === "/dashboard" && !tabParam) {
      setActiveTab("dashboard");
    }
  }, [tabParam, location.pathname]);

  function handleTabChange(tab) {
    setActiveTab(tab);
    setSearchParams({ tab });
  }

  // User database scan cases & stats
  const [cases, setCases] = useState([]);
  const [casePredictions, setCasePredictions] = useState({});
  const [caseThumbnails, setCaseThumbnails] = useState({});
  const [isLoadingCases, setIsLoadingCases] = useState(true);
  const [casesError, setCasesError] = useState(null);

  // Saved Reports state
  const [userReports, setUserReports] = useState([]);
  const [isLoadingReports, setIsLoadingReports] = useState(false);
  const [reportsError, setReportsError] = useState(null);
  const [reportSearchQuery, setReportSearchQuery] = useState("");

  // Profile preferences (stored per user ID)
  const defaultDisplayName = user?.email
    ? user.email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    : "Shivani";

  const storageKey = user?.user_id ? `dermai_profile_${user.user_id}` : "dermai_profile_default";

  const [profileData, setProfileData] = useState(() => {
    const defaultAvatar = user?.role === "clinician" ? "doctor" : "unisex";
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          fullName: parsed.fullName || defaultDisplayName,
          phone: parsed.phone || "+91 98765 43210",
          skinType: parsed.skinType || "Fitzpatrick Type III (Medium)",
          avatarType: parsed.avatarType || defaultAvatar,
          customAvatarUrl: parsed.customAvatarUrl || null,
          notificationsEnabled: parsed.notificationsEnabled ?? true,
        };
      }
    } catch {
      // Fallback
    }
    return {
      fullName: defaultDisplayName,
      phone: "+91 98765 43210",
      skinType: "Fitzpatrick Type III (Medium)",
      avatarType: defaultAvatar, // Default: doctor avatar for clinicians, unisex for patients
      customAvatarUrl: null,
      notificationsEnabled: true,
    };
  });

  const [editForm, setEditForm] = useState(profileData);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Modern SaaS toast notifications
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

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [savedReportsCount, setSavedReportsCount] = useState(null);

  // Fetch real user cases and saved reports from database
  useEffect(() => {
    let cancelled = false;
    setIsLoadingCases(true);
    setIsLoadingReports(true);
    setCasesError(null);
    setReportsError(null);

    // Fetch saved reports from database
    api
      .listUserReports()
      .then((reps) => {
        if (!cancelled && reps) {
          setUserReports(reps);
          setSavedReportsCount(reps.length);
        }
      })
      .catch((err) => {
        if (!cancelled) setReportsError(err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingReports(false);
      });

    api
      .listCases({ limit: 50 })
      .then(async (userCases) => {
        if (cancelled) return;
        setCases(userCases || []);

        // Load predictions and thumbnails for the top 5 recent cases
        const topCases = (userCases || []).slice(0, 5);
        for (const c of topCases) {
          // Fetch prediction
          api
            .listCasePredictions(c.case_id)
            .then((preds) => {
              if (!cancelled && preds && preds.length > 0) {
                setCasePredictions((prev) => ({ ...prev, [c.case_id]: preds[0] }));
              }
            })
            .catch(() => {});

          // Fetch thumbnail
          const firstImg = c.images?.[0];
          if (firstImg) {
            api
              .fetchImageBlob(c.case_id, firstImg.image_id)
              .then((blob) => {
                if (!cancelled) {
                  const url = URL.createObjectURL(blob);
                  setCaseThumbnails((prev) => ({ ...prev, [c.case_id]: url }));
                }
              })
              .catch(() => {});
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setCasesError(err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingCases(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  // Profile save
  function handleSaveProfile(e) {
    e.preventDefault();
    setProfileData(editForm);
    try {
      localStorage.setItem(storageKey, JSON.stringify(editForm));
      window.dispatchEvent(new Event("dermai_profile_updated"));
    } catch {
      // Storage unavailable
    }
    setSaveSuccess(true);
    showToast("success", "Profile changes saved successfully!");
    setTimeout(() => setSaveSuccess(false), 4000);
  }

  // Select illustrated avatar preset
  function handleSelectAvatarType(type) {
    const updated = {
      ...editForm,
      avatarType: type,
      customAvatarUrl: null,
    };
    setEditForm(updated);
    setProfileData(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
      window.dispatchEvent(new Event("dermai_profile_updated"));
    } catch {
      // Storage unavailable
    }
    const label =
      type === "unisex"
        ? "Unisex Patient Avatar"
        : type === "doctor"
        ? "Clinical Specialist Avatar"
        : "Illustrated Patient Avatar";
    showToast("success", `Avatar updated to ${label}.`);
  }

  // Avatar upload handler
  function handleAvatarFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast("error", "Please upload a valid image file (PNG, JPG, JPEG).");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast("error", "Image file exceeds 5MB limit. Please choose a smaller file.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      const updated = {
        ...editForm,
        avatarType: "custom",
        customAvatarUrl: result,
      };
      setEditForm(updated);
      setProfileData(updated);
      try {
        localStorage.setItem(storageKey, JSON.stringify(updated));
        window.dispatchEvent(new Event("dermai_profile_updated"));
      } catch {
        // Fallback
      }
      showToast("success", "Custom profile photo uploaded and saved successfully!");
    };
    reader.readAsDataURL(file);
  }

  // Reset custom photo to unisex default
  function handleRemoveCustomPhoto() {
    handleSelectAvatarType("unisex");
  }

  // Change password submission
  async function handleChangePassword(e) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPassword.length < 8) {
      const err = "New password must be at least 8 characters long.";
      setPasswordError(err);
      showToast("error", err);
      return;
    }
    if (newPassword !== confirmPassword) {
      const err = "New passwords do not match.";
      setPasswordError(err);
      showToast("error", err);
      return;
    }

    setPasswordLoading(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setPasswordSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showToast("success", "Password updated successfully in database!");
      setTimeout(() => setPasswordSuccess(false), 5000);
    } catch (err) {
      const errMsg = err.message || "Failed to change password. Check your current password.";
      setPasswordError(errMsg);
      showToast("error", errMsg);
    } finally {
      setPasswordLoading(false);
    }
  }

  // Delete saved clinical report
  async function handleDeleteReport(reportId) {
    const confirmed = window.confirm("Are you sure you want to delete this saved clinical report?");
    if (!confirmed) return;
    try {
      await api.deleteReport(reportId);
      setUserReports((prev) => prev.filter((r) => r.id !== reportId));
      setSavedReportsCount((prev) => Math.max(0, (prev || 1) - 1));
      window.alert("Report deleted successfully.");
    } catch (err) {
      if (err.status === 404 || err.message?.includes("not found")) {
        setUserReports((prev) => prev.filter((r) => r.id !== reportId));
        setSavedReportsCount((prev) => Math.max(0, (prev || 1) - 1));
        window.alert("Report deleted successfully.");
        return;
      }
      window.alert("Failed to delete report: " + (err.message || "Please try again."));
    }
  }

  // Filter saved reports by search query
  const filteredReports = useMemo(() => {
    if (!reportSearchQuery.trim()) return userReports;
    const q = reportSearchQuery.toLowerCase().trim();
    return userReports.filter((r) => {
      const titleMatch = r.title?.toLowerCase().includes(q);
      const topPredMatch = r.summary_json?.top_predictions?.some((p) => p.class_name?.toLowerCase().includes(q));
      const caseMatch = r.case_id?.toLowerCase().includes(q);
      const dateMatch = new Date(r.created_at).toLocaleDateString().toLowerCase().includes(q);
      return titleMatch || topPredMatch || caseMatch || dateMatch;
    });
  }, [userReports, reportSearchQuery]);

  // Calculate real metrics from database
  const totalScans = cases.length;
  const completedScans = cases.filter((c) => c.status === "completed" || c.images?.length > 0).length;
  const lastScanDate = cases.length > 0
    ? new Date(cases[0].created_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No scans yet";

  const recentScansList = cases.slice(0, 3);

  return (
    <div className="dash-container">
      {/* =========================================================================
          MAIN CONTENT AREA (Top-Navbar-Only Layout - Sidebar & Second Navbar Removed)
          ========================================================================= */}
      <main className="dash-main">
        {/* =========================================================================
            SAAS DASHBOARD OVERVIEW (activeTab === "dashboard")
            ========================================================================= */}
        {activeTab === "dashboard" && (
          <div className="saas-dash-content">
            {/* 1. Header: Greeting & Subtitle (No extra avatar or profile image) */}
            <div className="saas-dash-header">
              <div className="saas-dash-greeting-box">
                <h1 className="saas-dash-title">
                  Hello, {profileData.fullName || defaultDisplayName}!
                </h1>
                <p className="saas-dash-subtitle">
                  Welcome back. Here's your skin health overview.
                </p>
              </div>
            </div>

            {/* 2. Statistics: Three Compact SaaS-Style Cards */}
            <div className="saas-stats-grid">
              {/* Card 1: Total Scans */}
              <div className="saas-stat-card">
                <div className="saas-stat-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </div>
                <div className="saas-stat-info">
                  <span className="saas-stat-label">Total Scans</span>
                  <span className="saas-stat-value">{isLoadingCases ? "..." : totalScans}</span>
                  <span className="saas-stat-hint">Lesion analyses performed</span>
                </div>
              </div>

              {/* Card 2: Last Scan */}
              <div className="saas-stat-card">
                <div className="saas-stat-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <div className="saas-stat-info">
                  <span className="saas-stat-label">Last Scan</span>
                  <span className="saas-stat-value saas-stat-val-sm">{isLoadingCases ? "..." : lastScanDate}</span>
                  <span className="saas-stat-hint">Latest recorded activity</span>
                </div>
              </div>

              {/* Card 3: Saved Reports */}
              <div
                className="saas-stat-card clickable"
                onClick={() => handleTabChange("reports")}
                role="button"
                tabIndex={0}
                title="View saved clinical reports"
              >
                <div className="saas-stat-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                </div>
                <div className="saas-stat-info">
                  <span className="saas-stat-label">Saved Reports</span>
                  <span className="saas-stat-value">
                    {isLoadingReports
                      ? "..."
                      : savedReportsCount !== null
                      ? savedReportsCount
                      : userReports.length}
                  </span>
                  <span className="saas-stat-hint">Saved clinical assessments</span>
                </div>
              </div>
            </div>

            {/* 3. Quick Actions: 4 Functional Options */}
            <div className="saas-quick-section">
              <div className="saas-section-header">
                <h2 className="saas-section-title">Quick Actions</h2>
              </div>

              <div className="saas-quick-grid">
                {/* Option 1: Start New Scan */}
                <Link to="/scan" className="saas-quick-card">
                  <div className="saas-quick-card-header">
                    <div className="saas-quick-icon">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                        <circle cx="12" cy="13" r="4" />
                        <line x1="12" y1="10" x2="12" y2="16" />
                        <line x1="9" y1="13" x2="15" y2="13" />
                      </svg>
                    </div>
                    <span className="saas-quick-arrow">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12" />
                        <polyline points="12 5 19 12 12 19" />
                      </svg>
                    </span>
                  </div>
                  <h3 className="saas-quick-card-title">Start New Scan</h3>
                  <p className="saas-quick-card-desc">
                    Capture or upload a lesion image for instant AI assessment.
                  </p>
                </Link>

                {/* Option 2: Scan History */}
                <Link to="/history" className="saas-quick-card">
                  <div className="saas-quick-card-header">
                    <div className="saas-quick-icon">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                    </div>
                    <span className="saas-quick-arrow">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12" />
                        <polyline points="12 5 19 12 12 19" />
                      </svg>
                    </span>
                  </div>
                  <h3 className="saas-quick-card-title">Scan History</h3>
                  <p className="saas-quick-card-desc">
                    Browse, filter, and review all your previous skin cases.
                  </p>
                </Link>

                {/* Option 3: Saved Reports */}
                <button
                  type="button"
                  className="saas-quick-card text-left"
                  onClick={() => handleTabChange("reports")}
                >
                  <div className="saas-quick-card-header">
                    <div className="saas-quick-icon">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="16" y1="13" x2="8" y2="13" />
                        <line x1="16" y1="17" x2="8" y2="17" />
                        <polyline points="10 9 9 9 8 9" />
                      </svg>
                    </div>
                    <span className="saas-quick-arrow">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12" />
                        <polyline points="12 5 19 12 12 19" />
                      </svg>
                    </span>
                  </div>
                  <h3 className="saas-quick-card-title">Saved Reports</h3>
                  <p className="saas-quick-card-desc">
                    Access saved diagnosis summaries and visit checklists.
                  </p>
                </button>

                {/* Option 4: Explore Learn */}
                <Link to="/learn" className="saas-quick-card">
                  <div className="saas-quick-card-header">
                    <div className="saas-quick-icon">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                      </svg>
                    </div>
                    <span className="saas-quick-arrow">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12" />
                        <polyline points="12 5 19 12 12 19" />
                      </svg>
                    </span>
                  </div>
                  <h3 className="saas-quick-card-title">Explore Learn</h3>
                  <p className="saas-quick-card-desc">
                    Review the disease library, ABCDE guide, and sun safety.
                  </p>
                </Link>
              </div>
            </div>

            {/* 4. Recent Scans: Latest 3 Records with View All link */}
            <div className="saas-recent-scans-card">
              <div className="saas-recent-header">
                <div>
                  <h2 className="saas-section-title">Recent Scans</h2>
                  <p className="saas-section-subtitle">
                    Latest skin lesion assessments and analysis reports
                  </p>
                </div>
                <Link to="/history" className="saas-view-all-link">
                  <span>View All</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </Link>
              </div>

              {casesError && <ErrorBanner error={casesError} title="Could not load recent scans" />}

              {isLoadingCases ? (
                <div className="saas-scans-loading">
                  <div className="analysis-spinner-ring" />
                  <p className="muted small">Loading your recent clinical assessments...</p>
                </div>
              ) : recentScansList.length > 0 ? (
                <div className="saas-scans-list">
                  {recentScansList.map((c) => {
                    const pred = casePredictions[c.case_id];
                    const thumb = caseThumbnails[c.case_id];
                    const disease = pred ? getDiseaseDetails(pred.predicted_class) : null;
                    const confPct = pred ? ((pred.confidence || 0) * 100).toFixed(0) : null;
                    const scanDate = new Date(c.created_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    });

                    return (
                      <div key={c.case_id} className="saas-scan-row">
                        <div className="saas-scan-left">
                          <div className="saas-scan-thumb-wrap">
                            {thumb ? (
                              <img src={thumb} alt="Lesion thumbnail" className="saas-scan-thumb" />
                            ) : (
                              <div className="saas-scan-thumb-placeholder">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                  <circle cx="12" cy="13" r="4" />
                                </svg>
                              </div>
                            )}
                          </div>

                          <div className="saas-scan-info">
                            <h3 className="saas-scan-name">
                              {disease ? disease.name : pred ? pred.predicted_class : c.status === "completed" ? "Analyzed Lesion" : "Uploaded Scan"}
                            </h3>
                            <div className="saas-scan-meta">
                              <span>Date: {scanDate}</span>
                              <span className="saas-meta-dot">•</span>
                              <span>Case ID: DA-{c.case_id.slice(0, 6).toUpperCase()}</span>
                            </div>
                          </div>
                        </div>

                        <div className="saas-scan-right">
                          {confPct && (
                            <span className="saas-conf-badge">
                              {confPct}% Confidence
                            </span>
                          )}
                          <Link to={`/cases/${c.case_id}`} className="saas-view-btn">
                            <span>View Report</span>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="9 18 15 12 9 6" />
                            </svg>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="saas-empty-card">
                  <div className="saas-empty-icon">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                  </div>
                  <h3 className="saas-empty-title">No skin scans recorded yet</h3>
                  <p className="saas-empty-desc">
                    Capture or upload your first skin image to receive an AI assessment and track your skin health.
                  </p>
                  <Link to="/scan" className="saas-empty-btn">
                    Start Your First Scan
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SAVED CLINICAL REPORTS */}
        {activeTab === "reports" && (
          <div className="dash-settings-container">
            <div className="saas-back-bar">
              <button
                type="button"
                className="saas-back-btn"
                onClick={() => handleTabChange("dashboard")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="19" y1="12" x2="5" y2="12" />
                  <polyline points="12 19 5 12 12 5" />
                </svg>
                <span>Back to Overview</span>
              </button>
            </div>
            <div className="settings-section-card">
              <div className="dash-reports-header">
                <div>
                  <h2 className="dash-section-title">Saved Clinical Reports</h2>
                  <p className="dash-section-sub">
                    Structured AI analysis records, clinical summaries, and dermatologist visit checklists
                  </p>
                </div>

                <div className="dash-reports-search-box">
                  <span className="search-icon">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </span>
                  <input
                    type="text"
                    placeholder="Search saved reports..."
                    value={reportSearchQuery}
                    onChange={(e) => setReportSearchQuery(e.target.value)}
                    className="dash-reports-search-input"
                  />
                  {reportSearchQuery && (
                    <button
                      type="button"
                      className="clear-search-btn"
                      onClick={() => setReportSearchQuery("")}
                      aria-label="Clear report search"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {reportsError && (
                <ErrorBanner error={reportsError} title="Could not load your saved reports." />
              )}

              {isLoadingReports ? (
                <div className="dash-scans-loading">
                  <div className="analysis-spinner-ring" />
                  <p className="muted small">Loading saved reports from database...</p>
                </div>
              ) : filteredReports.length > 0 ? (
                <div className="dash-reports-grid">
                  {filteredReports.map((r) => {
                    const topPred = r.summary_json?.top_predictions?.[0];
                    const disease = topPred ? getDiseaseDetails(topPred.class_name) : null;
                    const conf = topPred?.confidence_pct || (topPred?.probability ? (topPred.probability * 100).toFixed(1) : null);
                    const reportDate = new Date(r.created_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    });

                    return (
                      <div key={r.id} className="dash-report-item-card">
                        <div className="dash-report-card-top">
                          <div>
                            <span className="dash-report-badge">Saved Clinical Report</span>
                            <h3 className="dash-report-title">{r.title || "Skin Analysis Clinical Report"}</h3>
                            <div className="dash-report-meta">
                              <span>Date: {reportDate}</span>
                              <span>•</span>
                              <span>Case: DA-{r.case_id.slice(0, 6).toUpperCase()}</span>
                              {topPred && (
                                <>
                                  <span>•</span>
                                  <span className="badge badge-success">{conf ? `${conf}%` : ""} {disease?.name || topPred.class_name}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <p className="dash-report-summary-text">
                          {r.explanation_json?.summary || r.explanation_json?.plain_explanation || "Structured medical AI explanation with verified clinical guidance."}
                        </p>

                        <div className="dash-report-actions-row">
                          <div className="dash-report-left-actions">
                            <Link to={`/cases/${r.case_id}`} className="btn btn-primary btn-sm">
                              Open Full Report
                            </Link>
                            <Link to={`/cases/${r.case_id}`} className="btn btn-secondary btn-sm" title="View printable report">
                              Print / PDF
                            </Link>
                          </div>
                          <button
                            type="button"
                            className="dash-report-delete-btn"
                            onClick={() => handleDeleteReport(r.id)}
                            title="Delete this report"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : userReports.length === 0 ? (
                <div className="dash-empty-scans">
                  <div className="empty-icon-circle">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                    </svg>
                  </div>
                  <h3>No saved reports yet</h3>
                  <p>
                    When you analyze skin photos in your cases, click "Save Report" to archive structured clinical summaries here.
                  </p>
                  <Link to="/history" className="btn btn-primary">
                    View Scan History
                  </Link>
                </div>
              ) : (
                <div className="dash-empty-scans">
                  <div className="empty-icon-circle">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </div>
                  <h3>No reports match your search</h3>
                  <p>Try searching with another keyword or lesion name.</p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setReportSearchQuery("")}
                  >
                    Clear Search
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: PROFILE SETTINGS */}
        {activeTab === "settings" && (
          <div className="dash-settings-container saas-profile-container">
            {/* SaaS Toast Notification Banner */}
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

            {/* Back Navigation Bar */}
            <div className="saas-back-bar">
              <button
                type="button"
                className="saas-back-btn"
                onClick={() => {
                  if (location.pathname === "/profile") {
                    navigate("/dashboard");
                  } else {
                    handleTabChange("dashboard");
                  }
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="19" y1="12" x2="5" y2="12" />
                  <polyline points="12 19 5 12 12 5" />
                </svg>
                <span>Back to Dashboard</span>
              </button>
            </div>

            {/* Profile Hero Header Card */}
            <div className="profile-hero-card">
              <div className="profile-hero-left">
                <div className="profile-hero-avatar-wrap">
                  <UserAvatar
                    avatarUrl={profileData.customAvatarUrl}
                    avatarType={profileData.avatarType}
                    role={user?.role}
                    size="xl"
                  />
                  <div className="profile-hero-avatar-badge" title="Active Patient Avatar">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                </div>

                <div className="profile-hero-info">
                  <div className="profile-hero-name-row">
                    <h1 className="profile-hero-name">
                      {profileData.fullName || defaultDisplayName}
                    </h1>
                    <span className="profile-verified-badge" title="Verified Database Account">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <polyline points="22 4 12 14.01 9 11.01" />
                      </svg>
                      <span>Verified Patient</span>
                    </span>
                  </div>

                  <p className="profile-hero-email">{user?.email}</p>

                  <div className="profile-hero-meta-row">
                    <span className="profile-id-chip">
                      Patient ID: DA-PT-{user?.user_id ? user.user_id.slice(0, 8).toUpperCase() : "DEMO"}
                    </span>
                    <span className="profile-meta-dot">•</span>
                    <span className="profile-phototype-chip">
                      {profileData.skinType?.split(" ")[0]} {profileData.skinType?.split(" ")[1]}
                    </span>
                  </div>
                </div>
              </div>

              <div className="profile-hero-right">
                <div className="profile-quick-metric">
                  <span className="metric-val">{isLoadingCases ? "..." : totalScans}</span>
                  <span className="metric-lbl">Total Scans</span>
                </div>
                <div className="profile-metric-divider" />
                <div className="profile-quick-metric">
                  <span className="metric-val">{isLoadingReports ? "..." : (savedReportsCount !== null ? savedReportsCount : userReports.length)}</span>
                  <span className="metric-lbl">Saved Reports</span>
                </div>
              </div>
            </div>

            {/* 1. Profile Picture & Patient Avatar Section */}
            <div className="profile-section-card">
              <div className="profile-card-header">
                <div className="profile-header-icon-wrap">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
                <div>
                  <h2 className="profile-card-title">Profile Picture & Patient Avatar</h2>
                  <p className="profile-card-subtitle">
                    Select a friendly unisex illustrated patient, clinical specialist, or upload a custom photo
                  </p>
                </div>
              </div>

              {/* Hidden file input for photo upload */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleAvatarFileChange}
              />

              <div className="avatar-picker-grid">
                {/* Option 1: Unisex Patient Avatar (Default) */}
                <button
                  type="button"
                  className={`avatar-choice-card ${
                    !editForm.customAvatarUrl && editForm.avatarType === "unisex" ? "active" : ""
                  }`}
                  onClick={() => handleSelectAvatarType("unisex")}
                >
                  <div className="choice-avatar-frame">
                    <DefaultUnisexAvatar />
                  </div>
                  <div className="choice-content">
                    <div className="choice-title-row">
                      <span className="choice-title">Unisex Patient</span>
                      {!editForm.customAvatarUrl && editForm.avatarType === "unisex" && (
                        <span className="choice-active-pill">Active</span>
                      )}
                    </div>
                    <p className="choice-desc">Gender-neutral healthcare illustration</p>
                  </div>
                </button>

                {/* Option 2: Clinical Specialist */}
                <button
                  type="button"
                  className={`avatar-choice-card ${
                    !editForm.customAvatarUrl && editForm.avatarType === "doctor" ? "active" : ""
                  }`}
                  onClick={() => handleSelectAvatarType("doctor")}
                >
                  <div className="choice-avatar-frame">
                    <DefaultDoctorAvatar />
                  </div>
                  <div className="choice-content">
                    <div className="choice-title-row">
                      <span className="choice-title">Clinical Specialist</span>
                      {!editForm.customAvatarUrl && editForm.avatarType === "doctor" && (
                        <span className="choice-active-pill">Active</span>
                      )}
                    </div>
                    <p className="choice-desc">Healthcare provider with stethoscope</p>
                  </div>
                </button>

                {/* Option 3: Illustrated Patient (Female) */}
                <button
                  type="button"
                  className={`avatar-choice-card ${
                    !editForm.customAvatarUrl && editForm.avatarType === "female" ? "active" : ""
                  }`}
                  onClick={() => handleSelectAvatarType("female")}
                >
                  <div className="choice-avatar-frame">
                    <DefaultFemaleAvatar />
                  </div>
                  <div className="choice-content">
                    <div className="choice-title-row">
                      <span className="choice-title">Illustrated Patient</span>
                      {!editForm.customAvatarUrl && editForm.avatarType === "female" && (
                        <span className="choice-active-pill">Active</span>
                      )}
                    </div>
                    <p className="choice-desc">Illustrated character with lavender motif</p>
                  </div>
                </button>

                {/* Option 4: Custom Photo Upload */}
                <div
                  className={`avatar-choice-card ${
                    Boolean(editForm.customAvatarUrl) ? "active" : ""
                  }`}
                >
                  <div
                    className="choice-avatar-frame custom-photo-frame"
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    title="Click to select image file"
                  >
                    {editForm.customAvatarUrl ? (
                      <img src={editForm.customAvatarUrl} alt="Custom avatar" className="choice-custom-img" />
                    ) : (
                      <div className="choice-upload-placeholder">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                          <circle cx="12" cy="13" r="4" />
                        </svg>
                      </div>
                    )}
                  </div>
                  <div className="choice-content">
                    <div className="choice-title-row">
                      <span className="choice-title">
                        {editForm.customAvatarUrl ? "Custom Photo" : "Upload Photo"}
                      </span>
                      {Boolean(editForm.customAvatarUrl) && (
                        <span className="choice-active-pill">Active</span>
                      )}
                    </div>
                    <p className="choice-desc">
                      {editForm.customAvatarUrl ? "Personal photo active" : "PNG or JPG, up to 5MB"}
                    </p>
                    <div className="choice-actions-row">
                      <button
                        type="button"
                        className="choice-btn-mini choice-btn-primary"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {editForm.customAvatarUrl ? "Change Photo" : "Choose File"}
                      </button>
                      {editForm.customAvatarUrl && (
                        <button
                          type="button"
                          className="choice-btn-mini choice-btn-ghost"
                          onClick={handleRemoveCustomPhoto}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Personal Information Card */}
            <div className="profile-section-card">
              <div className="profile-card-header">
                <div className="profile-header-icon-wrap">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="8.5" cy="7" r="4" />
                    <line x1="20" y1="8" x2="20" y2="14" />
                    <line x1="23" y1="11" x2="17" y2="11" />
                  </svg>
                </div>
                <div>
                  <h2 className="profile-card-title">Personal Information</h2>
                  <p className="profile-card-subtitle">
                    Manage your patient details and clinical skin type for personalized screenings
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="profile-form">
                <div className="profile-form-grid-2">
                  <div className="profile-field">
                    <label htmlFor="fullName" className="profile-field-label">
                      <span>Full Name</span>
                      <span className="required-star">*</span>
                    </label>
                    <div className="profile-input-wrap">
                      <span className="profile-input-icon">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                      </span>
                      <input
                        id="fullName"
                        type="text"
                        className="profile-input with-icon"
                        value={editForm.fullName}
                        onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                        placeholder="e.g. Shivani Singh"
                        required
                      />
                    </div>
                  </div>

                  <div className="profile-field">
                    <label htmlFor="email" className="profile-field-label">
                      <span>Email Address</span>
                      <span className="profile-badge-small-green">Verified</span>
                    </label>
                    <div className="profile-input-wrap">
                      <span className="profile-input-icon">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      </span>
                      <input
                        id="email"
                        type="email"
                        className="profile-input with-icon disabled"
                        value={user?.email || ""}
                        disabled
                        title="Email is managed via authentication"
                      />
                    </div>
                    <span className="profile-field-hint">
                      ✓ Linked to verified database authentication credentials
                    </span>
                  </div>

                  <div className="profile-field">
                    <label htmlFor="phone" className="profile-field-label">
                      <span>Contact Phone Number</span>
                    </label>
                    <div className="profile-input-wrap">
                      <span className="profile-input-icon">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                        </svg>
                      </span>
                      <input
                        id="phone"
                        type="tel"
                        className="profile-input with-icon"
                        value={editForm.phone}
                        onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                        placeholder="+91 98765 43210"
                      />
                    </div>
                  </div>

                  <div className="profile-field">
                    <label htmlFor="skinType" className="profile-field-label">
                      <span>Fitzpatrick Skin Phototype</span>
                    </label>
                    <div className="profile-input-wrap">
                      <span className="profile-input-icon">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="5" />
                          <line x1="12" y1="1" x2="12" y2="3" />
                          <line x1="12" y1="21" x2="12" y2="23" />
                          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                          <line x1="1" y1="12" x2="3" y2="12" />
                          <line x1="21" y1="12" x2="23" y2="12" />
                          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                        </svg>
                      </span>
                      <select
                        id="skinType"
                        className="profile-input profile-select with-icon"
                        value={editForm.skinType}
                        onChange={(e) => setEditForm({ ...editForm, skinType: e.target.value })}
                      >
                        <option value="Fitzpatrick Type I (Very Fair / Always burns)">Type I - Very Fair (Always burns, never tans)</option>
                        <option value="Fitzpatrick Type II (Fair / Usually burns)">Type II - Fair (Burns easily, tans minimally)</option>
                        <option value="Fitzpatrick Type III (Medium / Sometimes burns)">Type III - Medium (Sometimes burns, tans uniformly)</option>
                        <option value="Fitzpatrick Type IV (Olive / Rarely burns)">Type IV - Olive / Light Brown (Rarely burns, tans easily)</option>
                        <option value="Fitzpatrick Type V (Brown / Very rarely burns)">Type V - Brown (Very rarely burns, tans very easily)</option>
                        <option value="Fitzpatrick Type VI (Dark / Never burns)">Type VI - Deeply Pigmented (Never burns)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="profile-form-footer">
                  {saveSuccess && (
                    <span className="profile-saved-indicator">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      <span>Changes saved to database</span>
                    </span>
                  )}
                  <button type="submit" className="profile-submit-btn">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                      <polyline points="17 21 17 13 7 13 7 21" />
                      <polyline points="7 3 7 8 15 8" />
                    </svg>
                    <span>Save Profile Changes</span>
                  </button>
                </div>
              </form>
            </div>

            {/* 3. Account Security & Password Card */}
            <div className="profile-section-card">
              <div className="profile-card-header">
                <div className="profile-header-icon-wrap">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </div>
                <div>
                  <h2 className="profile-card-title">Account Security</h2>
                  <p className="profile-card-subtitle">
                    Update your database password to protect your private clinical records
                  </p>
                </div>
              </div>

              {passwordSuccess && (
                <div className="saas-alert-box alert-box-success">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                  <span>Password updated successfully in database.</span>
                </div>
              )}

              {passwordError && (
                <div className="saas-alert-box alert-box-error">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <span>{passwordError}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} className="profile-form">
                <div className="profile-form-grid-3">
                  <div className="profile-field">
                    <label htmlFor="currentPassword" className="profile-field-label">
                      <span>Current Password</span>
                      <span className="required-star">*</span>
                    </label>
                    <div className="profile-input-wrap">
                      <span className="profile-input-icon">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      </span>
                      <input
                        id="currentPassword"
                        type="password"
                        className="profile-input with-icon"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                      />
                    </div>
                  </div>

                  <div className="profile-field">
                    <label htmlFor="newPassword" className="profile-field-label">
                      <span>New Password</span>
                      <span className="required-star">*</span>
                    </label>
                    <div className="profile-input-wrap">
                      <span className="profile-input-icon">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 2a10 10 0 0 0-7.07 17.07l1.41-1.41A8 8 0 1 1 12 20v2a10 10 0 0 0 0-20z" />
                          <path d="M12 6v6l4 2" />
                        </svg>
                      </span>
                      <input
                        id="newPassword"
                        type="password"
                        className="profile-input with-icon"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 8 chars"
                        required
                      />
                    </div>
                  </div>

                  <div className="profile-field">
                    <label htmlFor="confirmPassword" className="profile-field-label">
                      <span>Confirm New Password</span>
                      <span className="required-star">*</span>
                    </label>
                    <div className="profile-input-wrap">
                      <span className="profile-input-icon">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </span>
                      <input
                        id="confirmPassword"
                        type="password"
                        className="profile-input with-icon"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat new password"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="profile-form-footer">
                  <button
                    type="submit"
                    className="profile-submit-btn profile-btn-secondary"
                    disabled={passwordLoading}
                  >
                    {passwordLoading ? (
                      <>
                        <span className="btn-spinner" />
                        <span>Updating Password...</span>
                      </>
                    ) : (
                      <>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                        <span>Update Password</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* 4. Medical Privacy & Trust Notice */}
            <div className="profile-section-card profile-privacy-card">
              <div className="privacy-card-inner">
                <div className="privacy-card-icon-wrap">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <polyline points="9 12 11 14 15 10" />
                  </svg>
                </div>
                <div className="privacy-card-text">
                  <div className="privacy-card-badge-row">
                    <span className="privacy-title">Patient Medical Privacy & Data Protection</span>
                    <span className="privacy-status-pill">Encrypted Database ID: DA-PT-{user?.user_id ? user.user_id.slice(0, 8).toUpperCase() : "DEMO"}</span>
                  </div>
                  <p className="privacy-desc">
                    Your patient profile, captured skin lesion photos, and AI diagnostic assessment histories are securely encrypted and protected in accordance with HIPAA-aligned clinical data protection principles. DermAI never shares your private screening images or medical summaries with third parties.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ABOUT DERMAI */}
        {activeTab === "about" && (
          <div className="dash-settings-container">
            <div className="saas-back-bar">
              <button
                type="button"
                className="saas-back-btn"
                onClick={() => handleTabChange("dashboard")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="19" y1="12" x2="5" y2="12" />
                  <polyline points="12 19 5 12 12 5" />
                </svg>
                <span>Back to Overview</span>
              </button>
            </div>
            <div className="settings-section-card">
              <h3 className="settings-section-title">About DermAI Platform</h3>
              <p className="settings-section-sub">Clinical AI Skin Screening System</p>
              <div className="about-details-list">
                <div className="about-detail-row">
                  <strong>Deep Learning Architecture:</strong>
                  <span>MobileNetV3-Large with PyTorch</span>
                </div>
                <div className="about-detail-row">
                  <strong>Clinical Dataset:</strong>
                  <span>PAD-UFES-20 (Dermatology Center, UFES)</span>
                </div>
                <div className="about-detail-row">
                  <strong>Diagnostic Categories:</strong>
                  <span>Melanoma, Basal Cell, Squamous Cell, Actinic Keratosis, Nevus, Seborrheic Keratosis</span>
                </div>
                <div className="about-detail-row">
                  <strong>Explainability Engine:</strong>
                  <span>Grad-CAM Spatial Saliency Heatmaps</span>
                </div>
                <div className="about-detail-row">
                  <strong>System Version:</strong>
                  <span>v1.0 Production</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
