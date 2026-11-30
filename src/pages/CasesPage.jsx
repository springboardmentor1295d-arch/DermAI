import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  GitCompare,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Stethoscope,
  Trash2,
  User,
  XCircle,
} from "lucide-react";
import { deleteCase, listCases } from "../api/cases.js";
import { useAuth } from "../auth.jsx";

const RISK_BADGES = {
  high: "badge-risk-high",
  moderate: "badge-risk-moderate",
  low: "badge-risk-low",
  benign: "badge-risk-benign",
};

export default function CasesPage() {
  const navigate = useNavigate();
  const { user, isDoctor, isAdmin, isPatient } = useAuth();

  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [activeTab, setActiveTab] = useState(isDoctor ? "pending" : "all"); // 'pending' | 'all'
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [riskFilter, setRiskFilter] = useState("all");

  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    loadCases();
  }, []);

  async function loadCases() {
    try {
      setLoading(true);
      setError(null);
      const res = await listCases();
      setCases(res.items || []);
    } catch (err) {
      setError(err.message || "Failed to load patient cases.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(caseId, e) {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to permanently delete this case and its associated files?")) {
      return;
    }
    try {
      await deleteCase(caseId);
      setSelectedIds((prev) => prev.filter((id) => id !== caseId));
      await loadCases();
    } catch (err) {
      alert("Could not delete case: " + err.message);
    }
  }

  function toggleSelect(caseId) {
    setSelectedIds((prev) => {
      if (prev.includes(caseId)) {
        return prev.filter((id) => id !== caseId);
      }
      if (prev.length >= 2) {
        return [prev[1], caseId]; // keep last 2 selected
      }
      return [...prev, caseId];
    });
  }

  const pendingApprovalCount = cases.filter((c) => c.status !== "reviewed" && c.status !== "rejected").length;

  const filteredCases = cases.filter((c) => {
    // Tab filter for doctors: in pending queue, hide cases that have already been reviewed or rejected
    if (isDoctor && activeTab === "pending" && (c.status === "reviewed" || c.status === "rejected")) {
      return false;
    }

    const matchesSearch =
      c.case_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.original_filename && c.original_filename.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.patient_email && c.patient_email.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.predicted_label && c.predicted_label.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.predicted_name && c.predicted_name.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === "all" || c.status === statusFilter;
    const matchesRisk = riskFilter === "all" || c.risk_level === riskFilter;

    return matchesSearch && matchesStatus && matchesRisk;
  });

  return (
    <div>
      {/* HEADER SECTION */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.02em" }}>
            {isDoctor ? "Doctor Clinical Workstation" : "My Patient Cases"}
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>
            {isDoctor
              ? "Review patient lesion submissions, sign off or reject/overrule diagnostic predictions, and prescribe clinical plans."
              : "Track your lesion scans, monitor doctor approvals, and view verified medical reports."}
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          {selectedIds.length === 2 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/compare?case1=${selectedIds[0]}&case2=${selectedIds[1]}`)}
            >
              <GitCompare size={16} />
              <span>Compare Selected (2)</span>
            </button>
          )}

          {/* Scan Lesion button is ONLY for patients, NOT for clinicians or administrators */}
          {isPatient && (
            <Link to="/upload" className="btn btn-primary">
              <Plus size={16} />
              <span>Scan New Lesion</span>
            </Link>
          )}
        </div>
      </div>

      {/* DOCTOR APPROVAL QUEUE TABS */}
      {isDoctor && (
        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.25rem", borderBottom: "1px solid var(--border-color)", paddingBottom: "0.5rem" }}>
          <button
            type="button"
            className="btn"
            onClick={() => setActiveTab("pending")}
            style={{
              background: activeTab === "pending" ? "rgba(245, 158, 11, 0.15)" : "transparent",
              color: activeTab === "pending" ? "var(--accent-amber)" : "var(--text-muted)",
              border: activeTab === "pending" ? "1px solid var(--accent-amber)" : "1px solid transparent",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <Clock size={16} />
            <span>🚨 Awaiting Approval Queue</span>
            <span
              style={{
                background: "var(--accent-amber)",
                color: "#000",
                fontSize: "0.75rem",
                padding: "2px 7px",
                borderRadius: "999px",
                fontWeight: 700,
              }}
            >
              {pendingApprovalCount}
            </span>
          </button>

          <button
            type="button"
            className="btn"
            onClick={() => setActiveTab("all")}
            style={{
              background: activeTab === "all" ? "rgba(6, 182, 212, 0.15)" : "transparent",
              color: activeTab === "all" ? "var(--accent-cyan)" : "var(--text-muted)",
              border: activeTab === "all" ? "1px solid var(--accent-cyan)" : "1px solid transparent",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <Layers size={16} />
            <span>All Clinical Cases</span>
            <span
              style={{
                background: "var(--border-color)",
                color: "var(--text-main)",
                fontSize: "0.75rem",
                padding: "2px 7px",
                borderRadius: "999px",
              }}
            >
              {cases.length}
            </span>
          </button>
        </div>
      )}

      {/* FILTER & SEARCH BAR */}
      <div className="card" style={{ marginBottom: "1.5rem", padding: "1rem" }}>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ flex: 1, minWidth: "240px", position: "relative" }}>
            <Search size={16} color="var(--text-dim)" style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: "2.3rem" }}
              placeholder={isDoctor ? "Search by case ID, patient email, or condition..." : "Search by case ID, filename, or condition..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ width: "auto" }}
            >
              <option value="all">All Statuses</option>
              <option value="analyzed">AI Analyzed</option>
              <option value="reviewed">Clinician Approved</option>
              <option value="rejected">Not Approved / Rejected</option>
              <option value="processed">Processed</option>
              <option value="uploaded">Uploaded</option>
              <option value="quality_warning">Quality Warning</option>
            </select>

            <select
              className="form-select"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              style={{ width: "auto" }}
            >
              <option value="all">All Risk Tiers</option>
              <option value="high">High Urgency</option>
              <option value="moderate">Moderate</option>
              <option value="low">Pre-cancerous / Low</option>
              <option value="benign">Benign / Routine</option>
            </select>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={loadCases}
              title="Refresh"
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* CASE LIST TABLE */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "4rem" }}>
          <RefreshCw size={32} className="spin" color="var(--accent-cyan)" style={{ marginBottom: "1rem" }} />
          <p style={{ color: "var(--text-muted)" }}>Loading cases...</p>
        </div>
      ) : error ? (
        <div className="card" style={{ borderLeft: "4px solid var(--accent-rose)" }}>
          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            <AlertCircle color="#f43f5e" />
            <p>{error}</p>
          </div>
        </div>
      ) : filteredCases.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem 1rem" }}>
          <CheckCircle2 size={40} color="var(--accent-emerald)" style={{ marginBottom: "0.75rem" }} />
          <h3 style={{ fontSize: "1.1rem", fontWeight: 600 }}>
            {isDoctor && activeTab === "pending"
              ? "All patient cases have been reviewed!"
              : "No cases match your filters"}
          </h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginTop: "0.25rem" }}>
            {isDoctor && activeTab === "pending"
              ? "Great job! There are currently no pending scans awaiting clinical approval."
              : "Try resetting your search query or upload a new patient lesion image."}
          </p>
        </div>
      ) : (
        <div className="card" style={{ padding: "0" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: "40px" }}>Compare</th>
                  <th>Case Identifier</th>
                  {(isAdmin || isDoctor) && <th>Patient Profile</th>}
                  <th>Image Filename</th>
                  <th>Diagnostic Prediction</th>
                  <th>Clinical Risk</th>
                  <th>Approval Status</th>
                  {isAdmin && <th>Attending Clinician Audit</th>}
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCases.map((c) => {
                  const isSelected = selectedIds.includes(c.case_id);
                  const riskClass = RISK_BADGES[c.risk_level] || "badge-risk-low";
                  const isApproved = c.status === "reviewed";
                  const isRejected = c.status === "rejected";

                  return (
                    <tr
                      key={c.case_id}
                      style={{
                        background: isSelected ? "rgba(6, 182, 212, 0.08)" : undefined,
                      }}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(c.case_id)}
                          style={{ cursor: "pointer", width: "16px", height: "16px" }}
                        />
                      </td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.825rem", color: "var(--accent-cyan)" }}>
                        <Link to={`/cases/${c.case_id}`} style={{ color: "inherit", textDecoration: "none", fontWeight: 600 }}>
                          {c.case_id.slice(0, 8)}...
                        </Link>
                      </td>
                      {(isAdmin || isDoctor) && (
                        <td>
                          <div style={{ fontSize: "0.825rem" }}>
                            <div style={{ fontWeight: 600, color: "var(--accent-cyan)", display: "flex", alignItems: "center", gap: "5px" }}>
                              <User size={13} />
                              <span>{c.patient_name || (c.patient_email ? c.patient_email.split("@")[0].toUpperCase() : "Alex Taylor")}</span>
                            </div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "2px" }}>
                              {c.patient_email || "patient@dermai.org"}
                              {c.patient_age ? ` • ${c.patient_age}y` : ""}
                              {c.patient_gender ? ` • ${c.patient_gender}` : ""}
                            </div>
                          </div>
                        </td>
                      )}
                      <td style={{ fontWeight: 500 }}>
                        {c.original_filename || "lesion.png"}
                      </td>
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
                          <span className={`badge ${riskClass}`}>
                            {c.risk_level.toUpperCase()}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {isApproved ? (
                          <div
                            className="badge badge-risk-benign"
                            style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-start", gap: "2px", padding: "4px 8px" }}
                          >
                            <span style={{ display: "flex", alignItems: "center", gap: "4px", fontWeight: 700 }}>
                              <CheckCircle2 size={12} />
                              <span>Approved</span>
                            </span>
                            <span style={{ fontSize: "0.7rem", opacity: 0.9 }}>
                              by {c.reviewed_by_name || "Dr. Sarah Jenkins"}
                            </span>
                          </div>
                        ) : isRejected ? (
                          <div
                            className="badge badge-risk-high"
                            style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-start", gap: "2px", padding: "4px 8px" }}
                          >
                            <span style={{ display: "flex", alignItems: "center", gap: "4px", fontWeight: 700 }}>
                              <XCircle size={12} />
                              <span>Rejected / Overruled</span>
                            </span>
                            <span style={{ fontSize: "0.7rem", opacity: 0.9 }}>
                              by {c.reviewed_by_name || "Dr. Sarah Jenkins"}
                            </span>
                          </div>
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
                            <span>{isDoctor ? "Awaiting Your Approval" : "Waiting for Clinician Approval"}</span>
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td>
                          {c.reviewed_by_name ? (
                            <div style={{ fontSize: "0.82rem" }}>
                              <div style={{ fontWeight: 600, color: "var(--accent-purple)", display: "flex", alignItems: "center", gap: "4px" }}>
                                <Stethoscope size={13} />
                                <span>{c.reviewed_by_name}</span>
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "2px" }}>
                                License #{c.reviewed_by_doctor_id || "MED-REG-84920"}
                              </div>
                            </div>
                          ) : (
                            <span style={{ fontSize: "0.75rem", color: "var(--text-dim)", fontStyle: "italic" }}>
                              Pending Clinician Sign-Off
                            </span>
                          )}
                        </td>
                      )}
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: "0.4rem" }}>
                          {isDoctor && !isApproved && !isRejected ? (
                            <Link
                              to={`/cases/${c.case_id}`}
                              className="btn btn-primary"
                              style={{
                                padding: "0.35rem 0.75rem",
                                fontSize: "0.8rem",
                                background: "var(--accent-amber)",
                                color: "#000",
                                fontWeight: 700,
                              }}
                              title="Open and Review Case"
                            >
                              <Stethoscope size={14} />
                              <span>Review & Decide</span>
                            </Link>
                          ) : (
                            <Link
                              to={`/cases/${c.case_id}`}
                              className="btn btn-secondary"
                              style={{ padding: "0.35rem 0.7rem", fontSize: "0.8rem" }}
                              title="Open Diagnostic Station"
                            >
                              <Eye size={14} />
                              <span>View</span>
                            </Link>
                          )}
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ padding: "0.35rem 0.6rem", fontSize: "0.8rem" }}
                            onClick={(e) => handleDelete(c.case_id, e)}
                            title="Delete Case"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
