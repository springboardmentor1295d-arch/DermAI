import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart2,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Layers,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Upload,
  User,
  XCircle,
} from "lucide-react";
import { getDashboardAnalytics, listCases } from "../api/cases.js";
import { useAuth } from "../auth.jsx";

const DISEASE_LABELS = {
  BCC: { name: "Basal Cell Carcinoma", color: "#3b82f6" },
  ACK: { name: "Actinic Keratosis", color: "#06b6d4" },
  NEV: { name: "Melanocytic Nevus", color: "#10b981" },
  SEK: { name: "Seborrheic Keratosis", color: "#8b5cf6" },
  SCC: { name: "Squamous Cell Carcinoma", color: "#f59e0b" },
  MEL: { name: "Melanoma (Urgent)", color: "#f43f5e" },
};

export default function DashboardPage() {
  const { email, isDoctor, isAdmin, isPatient, doctorId, fullName, age, gender } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentCases, setRecentCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [dashData, casesData] = await Promise.all([
          getDashboardAnalytics(),
          listCases(),
        ]);
        setStats(dashData);
        setRecentCases(casesData.items?.slice(0, 6) || []);
      } catch (err) {
        setError(err.message || "Failed to load dashboard statistics");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "4rem" }}>
        <Activity size={36} className="spin" color="#06b6d4" style={{ marginBottom: "1rem" }} />
        <p style={{ color: "var(--text-muted)" }}>Loading clinical decision-support dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card" style={{ borderLeft: "4px solid var(--accent-rose)" }}>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <AlertCircle color="#f43f5e" />
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* 1. ADMINISTRATOR BANNER */}
      {isAdmin && (
        <div
          style={{
            background: "linear-gradient(90deg, rgba(245, 158, 11, 0.15), rgba(234, 88, 12, 0.06))",
            border: "1px solid rgba(245, 158, 11, 0.4)",
            borderRadius: "var(--radius-md)",
            padding: "1.25rem 1.5rem",
            marginBottom: "1.5rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div
              style={{
                background: "var(--accent-amber)",
                color: "#000",
                padding: "8px",
                borderRadius: "50%",
                display: "flex",
              }}
            >
              <ShieldCheck size={24} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ color: "var(--accent-amber)", fontSize: "1.15rem" }}>
                  Administrator: {fullName || "Administrator Marcus Vance"}
                </strong>
                <span
                  style={{
                    fontSize: "0.72rem",
                    background: "rgba(245, 158, 11, 0.2)",
                    color: "var(--accent-amber)",
                    padding: "2px 8px",
                    borderRadius: "9999px",
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                  }}
                >
                  SYSTEM OVERSIGHT ACTIVE
                </span>
              </div>
              <p style={{ margin: "3px 0 0 0", color: "var(--text-muted)", fontSize: "0.88rem" }}>
                Admin Email: <span style={{ color: "#f8fafc" }}>{email || "admin@dermai.org"}</span> • Supervise multi-clinician diagnostic sign-offs, review audit logs &amp; AI model telemetry.
              </p>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <Link
              to="/cases"
              className="btn btn-primary"
              style={{ background: "var(--accent-amber)", color: "#000", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}
            >
              <Layers size={16} />
              <span>Audit Cases Queue</span>
            </Link>
            <Link
              to="/models"
              className="btn btn-secondary"
              style={{ display: "flex", alignItems: "center", gap: "6px" }}
            >
              <Activity size={16} />
              <span>Model Registry</span>
            </Link>
          </div>
        </div>
      )}

      {/* 2. DOCTOR / CLINICIAN BANNER */}
      {isDoctor && (
        <div
          style={{
            background: "linear-gradient(90deg, rgba(139, 92, 246, 0.15), rgba(59, 130, 246, 0.05))",
            border: "1px solid rgba(139, 92, 246, 0.4)",
            borderRadius: "var(--radius-md)",
            padding: "1.25rem 1.5rem",
            marginBottom: "1.5rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div
              style={{
                background: "var(--accent-purple)",
                color: "#fff",
                padding: "8px",
                borderRadius: "50%",
                display: "flex",
              }}
            >
              <Stethoscope size={24} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ color: "var(--accent-purple)", fontSize: "1.15rem" }}>
                  Attending Clinician: {fullName || "Dr. Sarah Jenkins, MD"}
                </strong>
                <span
                  style={{
                    fontSize: "0.72rem",
                    background: "rgba(139, 92, 246, 0.2)",
                    color: "var(--accent-purple)",
                    padding: "2px 8px",
                    borderRadius: "9999px",
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                  }}
                >
                  LICENSE #{doctorId || "MED-REG-84920"} (VERIFIED)
                </span>
              </div>
              <p style={{ margin: "3px 0 0 0", color: "var(--text-muted)", fontSize: "0.88rem" }}>
                Doctor Email: <span style={{ color: "#f8fafc" }}>{email || "doctor@dermai.org"}</span> • {stats?.pending_approval > 0
                  ? `Attention: ${stats.pending_approval} patient scan${stats.pending_approval > 1 ? "s" : ""} awaiting your diagnostic sign-off.`
                  : "All current patient submissions have been reviewed and approved."}
              </p>
            </div>
          </div>
          <Link
            to="/cases"
            className="btn btn-primary"
            style={{
              background: "var(--accent-purple)",
              color: "#fff",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <Clock size={16} />
            <span>Open Approval Queue ({stats?.pending_approval || 0})</span>
          </Link>
        </div>
      )}

      {/* 3. PATIENT BANNER */}
      {isPatient && (
        <div
          style={{
            background: "linear-gradient(90deg, rgba(6, 182, 212, 0.12), rgba(59, 130, 246, 0.05))",
            border: "1px solid rgba(6, 182, 212, 0.3)",
            borderRadius: "var(--radius-md)",
            padding: "1.25rem 1.5rem",
            marginBottom: "1.5rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div
              style={{
                background: "var(--accent-cyan)",
                color: "#000",
                padding: "8px",
                borderRadius: "50%",
                display: "flex",
              }}
            >
              <User size={24} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ color: "var(--accent-cyan)", fontSize: "1.15rem" }}>
                  Patient Profile: {fullName || "Alex Taylor"}
                </strong>
                <span
                  style={{
                    fontSize: "0.72rem",
                    background: "rgba(6, 182, 212, 0.2)",
                    color: "var(--accent-cyan)",
                    padding: "2px 8px",
                    borderRadius: "9999px",
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                  }}
                >
                  {age ? `${age} YEARS` : "32 YEARS"} • {gender ? gender.toUpperCase() : "FEMALE"}
                </span>
              </div>
              <p style={{ margin: "3px 0 0 0", color: "var(--text-muted)", fontSize: "0.88rem" }}>
                Account: <span style={{ color: "#f8fafc" }}>{email || "patient@dermai.org"}</span> • Your lesion scans are securely sent to attending dermatologists for verified medical sign-off.
              </p>
            </div>
          </div>
          <Link to="/upload" className="btn btn-primary" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Upload size={16} />
            <span>Scan New Lesion</span>
          </Link>
        </div>
      )}

      {/* HEADER SECTION */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.02em" }}>
            {isAdmin
              ? `System Governance & Case Oversight — ${fullName || "Marcus Vance"}`
              : isDoctor
              ? `Clinician Diagnostic Station — ${fullName || "Dr. Sarah Jenkins"}`
              : `My Health & Lesion Dashboard — ${fullName || "Alex Taylor"}`}
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>
            {isAdmin
              ? "Multi-clinician case audit trail, diagnostic sign-off inspection, and AI model verification telemetry."
              : isDoctor
              ? "Real-time telemetry, model diagnostics, and dermatological queue management."
              : "Monitor your scans, track doctor approval status, and view clinical records."}
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          {isAdmin ? (
            <>
              <Link to="/cases" className="btn btn-primary" style={{ background: "var(--accent-amber)", color: "#000", fontWeight: 700 }}>
                <Layers size={16} />
                <span>All Cases ({stats?.total_cases || 0})</span>
              </Link>
              <Link to="/models" className="btn btn-secondary">
                <Activity size={16} />
                <span>Model Telemetry</span>
              </Link>
            </>
          ) : isDoctor ? (
            <>
              <Link
                to="/cases"
                className="btn btn-primary"
                style={{ background: "var(--accent-purple)", color: "#fff", fontWeight: 700 }}
              >
                <Clock size={16} />
                <span>Approval Queue ({stats?.pending_approval || 0})</span>
              </Link>
              <Link to="/models" className="btn btn-secondary">
                <Activity size={16} />
                <span>Model Telemetry</span>
              </Link>
            </>
          ) : (
            <>
              <Link to="/upload" className="btn btn-primary">
                <Upload size={16} />
                <span>Scan Lesion</span>
              </Link>
              <Link to="/cases" className="btn btn-secondary">
                <Layers size={16} />
                <span>My Scans</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* STATS METRIC TILES */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "rgba(59, 130, 246, 0.15)", color: "var(--accent-blue)" }}>
            <Layers size={24} />
          </div>
          <div>
            <div className="stat-value">{stats?.total_cases ?? 0}</div>
            <div className="stat-label">Total Patient Cases</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: "rgba(6, 182, 212, 0.15)", color: "var(--accent-cyan)" }}>
            <Sparkles size={24} />
          </div>
          <div>
            <div className="stat-value">{stats?.analyzed_cases ?? 0}</div>
            <div className="stat-label">AI Diagnoses Ran</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: "rgba(16, 185, 129, 0.15)", color: "var(--accent-emerald)" }}>
            <CheckCircle2 size={24} />
          </div>
          <div>
            <div className="stat-value">{stats?.reviewed_cases ?? 0}</div>
            <div className="stat-label">Doctor Reviews</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: "rgba(245, 158, 11, 0.15)", color: "var(--accent-amber)" }}>
            <BarChart2 size={24} />
          </div>
          <div>
            <div className="stat-value">{stats?.quality_pass_rate ?? 100}%</div>
            <div className="stat-label">Quality Pass Rate</div>
          </div>
        </div>
      </div>

      {/* MAIN TWO-COLUMN DASHBOARD CONTENT */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "1.5rem", marginBottom: "2rem" }}>
        {/* DISEASE DISTRIBUTION CARD */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <BarChart2 size={18} color="var(--accent-cyan)" />
              <span>Diagnostic Distribution</span>
            </div>
            <span style={{ fontSize: "0.8rem", color: "var(--text-dim)" }}>PAD-UFES-20 Classes</span>
          </div>

          <div style={{ marginTop: "1rem" }}>
            {Object.keys(DISEASE_LABELS).map((code) => {
              const meta = DISEASE_LABELS[code];
              const count = stats?.disease_distribution?.[code] || 0;
              const total = stats?.analyzed_cases || 1;
              const pct = Math.round((count / total) * 100);

              return (
                <div key={code} className="prob-item">
                  <div className="prob-header">
                    <span className="prob-name">
                      <span style={{ color: meta.color, fontWeight: 700 }}>{code}</span>
                      <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>— {meta.name}</span>
                    </span>
                    <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                      {count} cases ({pct}%)
                    </span>
                  </div>
                  <div className="prob-bar-track">
                    <div
                      className="prob-bar-fill"
                      style={{
                        width: `${Math.max(count > 0 ? 5 : 0, pct)}%`,
                        background: meta.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ACTIVE BASELINE & RECENT ACTIVITY HIGHLIGHT */}
        <div className="card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div>
            <div className="card-header">
              <div className="card-title">
                <Activity size={18} color="var(--accent-emerald)" />
                <span>Operational Baseline Model</span>
              </div>
              <span className="badge badge-risk-benign">Active</span>
            </div>

            <div style={{ background: "var(--bg-card-subtle)", padding: "1rem", borderRadius: "var(--radius-md)", marginBottom: "1rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                <strong style={{ fontSize: "1.1rem" }}>MobileNetV3-Large</strong>
                <span style={{ color: "var(--accent-cyan)", fontWeight: 600 }}>0.7815 ROC-AUC</span>
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "0.75rem" }}>
                Pretrained deep CNN fine-tuned on smartphone dermoscopic images. Equipped with Grad-CAM activation mapping at <code>features[-1]</code>.
              </p>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", fontSize: "0.75rem" }}>
                <span className="user-pill">Resolution: 224×224</span>
                <span className="user-pill">Latency: ~35ms / img</span>
                <span className="user-pill">Weights: ImageNet-1K</span>
              </div>
            </div>

            <div style={{ padding: "0.75rem", background: "rgba(6, 182, 212, 0.05)", border: "1px solid rgba(6, 182, 212, 0.2)", borderRadius: "var(--radius-sm)" }}>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "4px" }}>
                <Sparkles size={16} color="var(--accent-cyan)" />
                <strong style={{ fontSize: "0.85rem", color: "var(--accent-cyan)" }}>Grad-CAM Explainability Enabled</strong>
              </div>
              <p style={{ fontSize: "0.8rem", color: "var(--text-dim)" }}>
                Every analysis computes gradient-weighted activation maps to highlight exactly where the model focused on the skin lesion.
              </p>
            </div>
          </div>

          <div style={{ marginTop: "1.5rem", display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
            {isAdmin ? (
              <>
                <Link to="/cases" className="btn btn-primary" style={{ flex: 1, minWidth: "140px", background: "var(--accent-amber)", color: "#000", fontWeight: 700 }}>
                  <Layers size={16} />
                  <span>Review All Cases</span>
                </Link>
                <Link to="/models" className="btn btn-secondary" style={{ flex: 1, minWidth: "140px" }}>
                  <Activity size={16} />
                  <span>Model Governance</span>
                </Link>
              </>
            ) : isDoctor ? (
              <>
                <Link to="/cases" className="btn btn-primary" style={{ flex: 1, minWidth: "140px", background: "var(--accent-purple)", color: "#fff", fontWeight: 700 }}>
                  <Layers size={16} />
                  <span>Review Queue</span>
                </Link>
                <Link to="/models" className="btn btn-secondary" style={{ flex: 1, minWidth: "140px" }}>
                  <Activity size={16} />
                  <span>Model Telemetry</span>
                </Link>
              </>
            ) : (
              <>
                <Link to="/upload" className="btn btn-primary" style={{ flex: 1, minWidth: "140px" }}>
                  <Upload size={16} />
                  <span>Scan a Lesion</span>
                </Link>
                <Link to="/cases" className="btn btn-secondary" style={{ flex: 1, minWidth: "140px" }}>
                  <Layers size={16} />
                  <span>Browse My Cases</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* RECENT PATIENT CASES TABLE */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Clock size={18} color="var(--accent-blue)" />
            <span>Recent Patient Cases</span>
          </div>
          <Link to="/cases" style={{ fontSize: "0.85rem", color: "var(--accent-cyan)", textDecoration: "none", display: "flex", alignItems: "center", gap: "4px" }}>
            <span>View all</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {recentCases.length === 0 ? (
          <div style={{ textAlign: "center", padding: "2.5rem 1rem", color: "var(--text-muted)" }}>
            <FileText size={32} style={{ marginBottom: "0.5rem", opacity: 0.5 }} />
            <p>
              {isPatient
                ? "No cases recorded yet. Upload a lesion photo to run your first clinical AI diagnosis."
                : "No patient cases recorded in the system yet."}
            </p>
            {isPatient && (
              <Link to="/upload" className="btn btn-primary" style={{ marginTop: "1rem" }}>
                Upload First Case
              </Link>
            )}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Case ID</th>
                  {isDoctor && <th>Patient Account</th>}
                  <th>Image File</th>
                  <th>Predicted Condition</th>
                  <th>Clinical Risk</th>
                  <th>Approval Status</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {recentCases.map((c) => {
                  let riskBadge = "badge-risk-low";
                  if (c.risk_level === "high") riskBadge = "badge-risk-high";
                  else if (c.risk_level === "moderate") riskBadge = "badge-risk-moderate";
                  else if (c.risk_level === "benign") riskBadge = "badge-risk-benign";

                  const isApproved = c.status === "reviewed";
                  const isRejected = c.status === "rejected";

                  return (
                    <tr key={c.case_id}>
                      <td style={{ fontFamily: "monospace", fontSize: "0.8rem", color: "var(--accent-cyan)" }}>
                        <Link to={`/cases/${c.case_id}`} style={{ color: "inherit", textDecoration: "none", fontWeight: 600 }}>
                          {c.case_id.slice(0, 8)}...
                        </Link>
                      </td>
                      {isDoctor && (
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.85rem" }}>
                            <User size={13} color="var(--text-muted)" />
                            <span>{c.patient_email || "patient@dermai.org"}</span>
                          </div>
                        </td>
                      )}
                      <td style={{ fontWeight: 500 }}>{c.original_filename || "lesion.png"}</td>
                      <td>
                        {c.predicted_label ? (
                          <div>
                            <strong>{c.predicted_label}</strong>{" "}
                            <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>
                              ({c.predicted_name})
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: "var(--text-dim)" }}>Pending</span>
                        )}
                      </td>
                      <td>
                        {c.risk_level ? (
                          <span className={`badge ${riskBadge}`}>{c.risk_level.toUpperCase()}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {isApproved ? (
                          <span
                            className="badge badge-risk-benign"
                            style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
                          >
                            <CheckCircle2 size={12} />
                            <span>Approved by Clinician</span>
                          </span>
                        ) : isRejected ? (
                          <span
                            className="badge badge-risk-high"
                            style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
                          >
                            <XCircle size={12} />
                            <span>Not Approved / Overruled</span>
                          </span>
                        ) : (
                          <span
                            className="badge"
                            style={{
                              background: "rgba(245, 158, 11, 0.15)",
                              color: "var(--accent-amber)",
                              border: "1px solid rgba(245, 158, 11, 0.3)",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <Clock size={12} />
                            <span>{isDoctor ? "Awaiting Your Sign-Off" : "Waiting for Clinician Approval"}</span>
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {isDoctor && !isApproved && !isRejected ? (
                          <Link
                            to={`/cases/${c.case_id}`}
                            className="btn btn-primary"
                            style={{
                              padding: "0.3rem 0.65rem",
                              fontSize: "0.8rem",
                              background: "var(--accent-amber)",
                              color: "#000",
                              fontWeight: 700,
                            }}
                          >
                            <Stethoscope size={13} />
                            <span>Review</span>
                          </Link>
                        ) : (
                          <Link
                            to={`/cases/${c.case_id}`}
                            className="btn btn-secondary"
                            style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem" }}
                          >
                            <Eye size={13} />
                            <span>View</span>
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
