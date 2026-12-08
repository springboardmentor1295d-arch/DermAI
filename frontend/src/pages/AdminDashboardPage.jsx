import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import * as api from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { getDiseaseDetails } from "../utils/diseaseInfo.js";
import "./AdminDashboard.css";

const ROLE_OPTIONS = ["patient", "clinician", "researcher", "ml_engineer", "admin"];

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("users"); // "users" | "telemetry"

  // User management filters
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (user && user.role !== "admin") {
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
      const [statsData, usersData] = await Promise.all([
        api.getAdminStats(),
        api.listAdminUsers({ limit: 100 }),
      ]);
      setStats(statsData);
      setUsers(usersData.users || []);
    } catch (err) {
      setError(err.message || "Failed to load administrator metrics.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function handleRoleChange(userId, newRole) {
    try {
      await api.updateUserRole(userId, newRole);
      setToast({
        type: "success",
        text: `Role assigned as '${newRole}' successfully.`,
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
      );
      // Refresh stats
      api.getAdminStats().then((s) => setStats(s)).catch(() => {});
    } catch (err) {
      setToast({ type: "error", text: err.message || "Failed to update role." });
    }
  }

  async function handleStatusToggle(userId, currentStatus) {
    const nextStatus = !currentStatus;
    try {
      await api.updateUserStatus(userId, nextStatus);
      setToast({
        type: "success",
        text: `Account ${nextStatus ? "activated" : "suspended"} successfully.`,
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, is_active: nextStatus } : u))
      );
      // Refresh stats
      api.getAdminStats().then((s) => setStats(s)).catch(() => {});
    } catch (err) {
      setToast({ type: "error", text: err.message || "Failed to update status." });
    }
  }

  const filteredUsers = useMemo(() => {
    let result = [...users];

    if (roleFilter !== "all") {
      result = result.filter((u) => u.role === roleFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (u) => u.email.toLowerCase().includes(q) || u.id.toLowerCase().includes(q)
      );
    }

    return result;
  }, [users, roleFilter, searchQuery]);

  return (
    <div className="admin-page-wrapper">
      <div className="admin-content-container">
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
        <div className="admin-hero-header">
          <div className="admin-hero-title-group">
            <div className="admin-category-pill">
              <span className="admin-category-dot" />
              Platform Administration
            </div>
            <h1 className="admin-hero-title">
              System Governance & Telemetry
              <span className="admin-governance-chip">Superuser Suite</span>
            </h1>
            <p className="admin-hero-desc">
              Manage multi-role access control (RBAC), inspect operational health metrics, track deep learning inference telemetry, and review compliance ledgers.
            </p>
          </div>

          <div className="admin-hero-actions">
            <button
              type="button"
              className="btn-saas-secondary"
              onClick={() => loadData(true)}
              disabled={loading || refreshing}
              title="Refresh telemetry"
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
              <span>{refreshing ? "Refreshing..." : "Refresh Telemetry"}</span>
            </button>
          </div>
        </div>

        {/* Health & Services Ribbon */}
        {stats && (
          <div className="admin-health-ribbon">
            <div className="health-status-group">
              <span className="health-status-label">System Health:</span>
              <div
                className={`health-service-pill ${
                  stats.health.database === "ok" ? "health-pill-ok" : "health-pill-down"
                }`}
              >
                <span className="pulse-dot" />
                Database: {stats.health.database.toUpperCase()}
              </div>
              <div
                className={`health-service-pill ${
                  stats.health.storage === "ok" ? "health-pill-ok" : "health-pill-down"
                }`}
              >
                <span className="pulse-dot" />
                Object Storage: {stats.health.storage.toUpperCase()}
              </div>
            </div>

            <div className="health-meta-group">
              <span className="health-meta-item">
                Model: <strong>{stats.model.name}</strong>
              </span>
              <span className="health-meta-item">
                Input: <strong>{stats.model.input_resolution}</strong>
              </span>
            </div>
          </div>
        )}

        {/* Platform KPI Grid */}
        {stats && (
          <div className="admin-kpi-grid">
            {/* Card 1: Users */}
            <div className="admin-kpi-card">
              <div className="kpi-card-top">
                <span className="kpi-label">Registered Accounts</span>
                <div className="kpi-icon-bubble kpi-bubble-purple">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
              </div>
              <div className="kpi-big-number">{stats.users.total}</div>
              <div className="kpi-subtext">
                <span style={{ color: "#059669", fontWeight: 600 }}>{stats.users.active} active</span> • {stats.users.total - stats.users.active} suspended
              </div>
            </div>

            {/* Card 2: Cases */}
            <div className="admin-kpi-card">
              <div className="kpi-card-top">
                <span className="kpi-label">Total Analyses</span>
                <div className="kpi-icon-bubble kpi-bubble-emerald">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                  </svg>
                </div>
              </div>
              <div className="kpi-big-number">{stats.cases.total}</div>
              <div className="kpi-subtext">Completed screening sessions</div>
            </div>

            {/* Card 3: Predictions */}
            <div className="admin-kpi-card">
              <div className="kpi-card-top">
                <span className="kpi-label">Inference Runs</span>
                <div className="kpi-icon-bubble kpi-bubble-amber">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                  </svg>
                </div>
              </div>
              <div className="kpi-big-number">{stats.predictions.total}</div>
              <div className="kpi-subtext">Deep learning model evaluations</div>
            </div>

            {/* Card 4: Mean Confidence */}
            <div className="admin-kpi-card">
              <div className="kpi-card-top">
                <span className="kpi-label">Mean Confidence</span>
                <div className="kpi-icon-bubble kpi-bubble-purple">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
              </div>
              <div className="kpi-big-number">{stats.predictions.average_confidence}%</div>
              <div className="kpi-subtext">Calibrated diagnostic reliability</div>
            </div>
          </div>
        )}

        {/* Navigation Segmented Tabs */}
        <div className="admin-tabs-bar">
          <button
            type="button"
            className={`admin-tab-button ${activeTab === "users" ? "active" : ""}`}
            onClick={() => setActiveTab("users")}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            User Accounts & Roles ({users.length})
          </button>

          <button
            type="button"
            className={`admin-tab-button ${activeTab === "telemetry" ? "active" : ""}`}
            onClick={() => setActiveTab("telemetry")}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
            System Telemetry & Model Analytics
          </button>
        </div>

        {/* Tab 1: User Accounts & RBAC Governance */}
        {activeTab === "users" && (
          <div className="admin-table-card">
            <div className="admin-table-toolbar">
              <div className="admin-search-wrapper">
                <svg
                  className="admin-search-icon"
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
                  className="admin-search-input"
                  placeholder="Search accounts by email or user ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="admin-search-clear"
                    onClick={() => setSearchQuery("")}
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="admin-filter-group">
                <span style={{ fontSize: "0.825rem", color: "#64748B", fontWeight: 500 }}>
                  Role:
                </span>
                <select
                  className="admin-select"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="all">All Roles</option>
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Desktop / Tablet Table */}
            <div className="saas-table-responsive">
              <table className="admin-medical-table">
                <thead>
                  <tr>
                    <th>User Identity</th>
                    <th>Current Role</th>
                    <th>Account Status</th>
                    <th>Created</th>
                    <th>Last Login</th>
                    <th>Scans</th>
                    <th style={{ textAlign: "right" }}>Assign Role / Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan="7">
                        <div className="saas-empty-state">
                          <h3 className="empty-state-title">No user accounts found</h3>
                          <p className="empty-state-desc">Try clearing your search query or role filter.</p>
                          <button
                            type="button"
                            className="btn-saas-secondary"
                            onClick={() => {
                              setSearchQuery("");
                              setRoleFilter("all");
                            }}
                          >
                            Reset Filters
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const joinedStr = new Date(u.created_at).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      });
                      const loginStr = u.last_login_at
                        ? new Date(u.last_login_at).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                        : "Never";

                      const isSelf = u.id === user?.user_id;

                      return (
                        <tr key={u.id}>
                          <td>
                            <div className="user-identity-cell">
                              <span className="user-email-text">{u.email}</span>
                              <span className="user-id-code">ID: {u.id.slice(0, 8)}</span>
                            </div>
                          </td>
                          <td>
                            <span className={`saas-role-badge role-badge-${u.role}`}>{u.role}</span>
                          </td>
                          <td>
                            {u.is_active ? (
                              <span className="saas-status-pill status-pill-active">Active</span>
                            ) : (
                              <span className="saas-status-pill status-pill-suspended">Suspended</span>
                            )}
                          </td>
                          <td>
                            <span style={{ color: "#475569" }}>{joinedStr}</span>
                          </td>
                          <td>
                            <span style={{ color: "#64748B" }}>{loginStr}</span>
                          </td>
                          <td>
                            <strong>{u.cases_count}</strong>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div className="admin-action-controls">
                              <select
                                className="role-reassign-select"
                                value={u.role}
                                onChange={(e) => handleRoleChange(u.id, e.target.value)}
                                disabled={isSelf}
                                title={isSelf ? "Cannot modify your own active admin role" : "Assign new role"}
                              >
                                {ROLE_OPTIONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                className="btn-status-toggle"
                                onClick={() => handleStatusToggle(u.id, u.is_active)}
                                disabled={isSelf}
                                title={isSelf ? "Cannot suspend yourself" : u.is_active ? "Suspend account" : "Activate account"}
                              >
                                {u.is_active ? "Suspend" : "Activate"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout (< 768px) */}
            <div className="admin-mobile-list">
              {filteredUsers.length === 0 ? (
                <div className="saas-empty-state" style={{ padding: "2rem 1rem" }}>
                  <h3 className="empty-state-title">No users match filters</h3>
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const joinedStr = new Date(u.created_at).toLocaleDateString();
                  const isSelf = u.id === user?.user_id;

                  return (
                    <div key={u.id} className="mobile-user-card">
                      <div className="mobile-user-top">
                        <span className="user-email-text">{u.email}</span>
                        <span className={`saas-role-badge role-badge-${u.role}`}>{u.role}</span>
                      </div>

                      <div className="mobile-user-details-row">
                        <span>Joined: {joinedStr}</span>
                        <span>Scans: {u.cases_count}</span>
                        <span>Status: {u.is_active ? "Active" : "Suspended"}</span>
                      </div>

                      <div className="mobile-card-actions">
                        <select
                          className="role-reassign-select"
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          disabled={isSelf}
                          style={{ flex: 1 }}
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              Set as {r}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn-status-toggle"
                          onClick={() => handleStatusToggle(u.id, u.is_active)}
                          disabled={isSelf}
                        >
                          {u.is_active ? "Suspend" : "Activate"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Tab 2: System Telemetry & Model Analytics */}
        {activeTab === "telemetry" && stats && (
          <div className="admin-analytics-grid">
            {/* Disease Distribution */}
            <div className="admin-telemetry-card">
              <h3 className="telemetry-card-title">
                Diagnostic Disease Incidence
                <span className="telemetry-meta-badge">{stats.predictions.total} predictions</span>
              </h3>

              {Object.keys(stats.predictions.disease_distribution).length === 0 ? (
                <p style={{ color: "#64748B", fontSize: "0.875rem" }}>No predictions recorded yet.</p>
              ) : (
                Object.entries(stats.predictions.disease_distribution).map(([code, count]) => {
                  const disease = getDiseaseDetails(code);
                  const pct =
                    stats.predictions.total > 0
                      ? Math.round((count / stats.predictions.total) * 100)
                      : 0;
                  const isUrgent = disease.tier === "High Priority";

                  return (
                    <div key={code} className="telemetry-bar-row">
                      <div className="telemetry-bar-meta">
                        <span>
                          <strong style={{ color: "#0F172A" }}>{disease.name}</strong> ({code})
                        </span>
                        <span style={{ color: "#64748B" }}>
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="telemetry-bar-track">
                        <div
                          className={`telemetry-bar-fill ${isUrgent ? "fill-danger" : ""}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Risk Triage Distribution */}
            <div className="admin-telemetry-card">
              <h3 className="telemetry-card-title">Clinical Risk Triage Telemetry</h3>

              <div className="telemetry-bar-row">
                <div className="telemetry-bar-meta">
                  <span>
                    <strong style={{ color: "#DC2626" }}>High Priority</strong> (Malignant Suspicion)
                  </span>
                  <span>{stats.predictions.risk_distribution["high"] || 0} cases</span>
                </div>
                <div className="telemetry-bar-track">
                  <div
                    className="telemetry-bar-fill fill-danger"
                    style={{
                      width: `${
                        stats.predictions.total > 0
                          ? Math.round(
                              ((stats.predictions.risk_distribution["high"] || 0) /
                                stats.predictions.total) *
                                100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div className="telemetry-bar-row">
                <div className="telemetry-bar-meta">
                  <span>
                    <strong style={{ color: "#D97706" }}>Moderate Risk</strong> (Pre-malignant / Atypical)
                  </span>
                  <span>{stats.predictions.risk_distribution["moderate"] || 0} cases</span>
                </div>
                <div className="telemetry-bar-track">
                  <div
                    className="telemetry-bar-fill fill-amber"
                    style={{
                      width: `${
                        stats.predictions.total > 0
                          ? Math.round(
                              ((stats.predictions.risk_distribution["moderate"] || 0) /
                                stats.predictions.total) *
                                100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div className="telemetry-bar-row">
                <div className="telemetry-bar-meta">
                  <span>
                    <strong style={{ color: "#059669" }}>Routine / Benign</strong> (Nevus / Seborrheic)
                  </span>
                  <span>{stats.predictions.risk_distribution["low"] || 0} cases</span>
                </div>
                <div className="telemetry-bar-track">
                  <div
                    className="telemetry-bar-fill fill-emerald"
                    style={{
                      width: `${
                        stats.predictions.total > 0
                          ? Math.round(
                              ((stats.predictions.risk_distribution["low"] || 0) /
                                stats.predictions.total) *
                                100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Demographics by Role */}
            <div className="admin-telemetry-card">
              <h3 className="telemetry-card-title">User Demographics by Role</h3>
              {Object.entries(stats.users.by_role).map(([role, count]) => {
                const pct =
                  stats.users.total > 0
                    ? Math.round((count / stats.users.total) * 100)
                    : 0;
                return (
                  <div key={role} className="telemetry-bar-row">
                    <div className="telemetry-bar-meta">
                      <span style={{ textTransform: "capitalize", fontWeight: 600, color: "#0F172A" }}>
                        {role}
                      </span>
                      <span style={{ color: "#64748B" }}>
                        {count} accounts ({pct}%)
                      </span>
                    </div>
                    <div className="telemetry-bar-track">
                      <div
                        className="telemetry-bar-fill"
                        style={{
                          width: `${pct}%`,
                          background:
                            role === "admin"
                              ? "#DC2626"
                              : role === "clinician"
                              ? "#4F46E5"
                              : "#7044D4",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Governance & Compliance Guidance */}
            <div className="admin-telemetry-card">
              <h3 className="telemetry-card-title">Compliance & Clinical Governance</h3>
              <div className="governance-guidance-box">
                <div>
                  <strong>Software as a Medical Decision Aid (SaMD):</strong> DermAI outputs and Grad-CAM visual overlays provide clinical decision support to aid healthcare practitioners, not replace licensed dermatologist judgment.
                </div>
                <div>
                  <strong>Audit Ledger Integrity:</strong> Every scan, Grad-CAM generation, and clinical review note is indexed with cryptographic SHA-256 image hashes and tamper-evident UTC timestamps.
                </div>
                <div style={{ color: "#64748B", fontSize: "0.8rem", fontFamily: "monospace" }}>
                  Active Architecture: {stats.model.name} ({stats.model.version})
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
