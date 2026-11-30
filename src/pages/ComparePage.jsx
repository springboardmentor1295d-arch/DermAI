import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  GitCompare,
  Layers,
  Sparkles,
} from "lucide-react";
import { fetchOwnedImage, getCase, listCases } from "../api/cases.js";

export default function ComparePage() {
  const [searchParams] = useSearchParams();
  const [allCases, setAllCases] = useState([]);

  const [id1, setId1] = useState(searchParams.get("case1") || "");
  const [id2, setId2] = useState(searchParams.get("case2") || "");

  const [case1, setCase1] = useState(null);
  const [case2, setCase2] = useState(null);

  const [img1, setImg1] = useState(null);
  const [img2, setImg2] = useState(null);

  const [grad1, setGrad1] = useState(null);
  const [grad2, setGrad2] = useState(null);

  const [showGradcam, setShowGradcam] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function init() {
      try {
        const list = await listCases();
        setAllCases(list.items || []);
        if (!id1 && list.items?.[0]) setId1(list.items[0].case_id);
        if (!id2 && list.items?.[1]) setId2(list.items[1].case_id);
      } catch (e) {
        console.warn("Could not list cases:", e);
      }
    }
    init();
  }, []);

  useEffect(() => {
    if (id1) loadFirst(id1);
  }, [id1]);

  useEffect(() => {
    if (id2) loadSecond(id2);
  }, [id2]);

  async function loadFirst(id) {
    try {
      setLoading(true);
      const data = await getCase(id);
      setCase1(data);
      try {
        setImg1(await fetchOwnedImage(`/cases/${id}/original`));
      } catch {}
      if (data.prediction?.gradcam?.available) {
        try {
          setGrad1(await fetchOwnedImage(`/cases/${id}/gradcam`));
        } catch {}
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadSecond(id) {
    try {
      setLoading(true);
      const data = await getCase(id);
      setCase2(data);
      try {
        setImg2(await fetchOwnedImage(`/cases/${id}/original`));
      } catch {}
      if (data.prediction?.gradcam?.available) {
        try {
          setGrad2(await fetchOwnedImage(`/cases/${id}/gradcam`));
        } catch {}
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      {/* HEADER SECTION */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.75rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 700, letterSpacing: "-0.02em" }}>
            Side-by-Side Clinical Case Comparison
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>
            Compare differential diagnoses, Grad-CAM attention regions, and progression across two cases.
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          <button
            type="button"
            className={`btn ${showGradcam ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setShowGradcam(!showGradcam)}
          >
            <Sparkles size={16} />
            <span>{showGradcam ? "Grad-CAM Overlays Active" : "Original Images Only"}</span>
          </button>

          <Link to="/cases" className="btn btn-secondary">
            <Layers size={16} />
            <span>Browse All Cases</span>
          </Link>
        </div>
      </div>

      {/* CASE SELECTORS */}
      <div className="card" style={{ marginBottom: "1.5rem", padding: "1rem" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
          <div>
            <label className="form-label">Case A (Reference)</label>
            <select
              className="form-select"
              value={id1}
              onChange={(e) => setId1(e.target.value)}
            >
              <option value="">Select Case A...</option>
              {allCases.map((c) => (
                <option key={c.case_id} value={c.case_id}>
                  {c.case_id.slice(0, 8)} - {c.predicted_label || "Pending"} ({c.original_filename})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Case B (Comparison / Follow-up)</label>
            <select
              className="form-select"
              value={id2}
              onChange={(e) => setId2(e.target.value)}
            >
              <option value="">Select Case B...</option>
              {allCases.map((c) => (
                <option key={c.case_id} value={c.case_id}>
                  {c.case_id.slice(0, 8)} - {c.predicted_label || "Pending"} ({c.original_filename})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* COMPARISON GRID */}
      {case1 && case2 ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
          {/* CASE A COLUMN */}
          <div className="card">
            <div className="card-header">
              <div>
                <span style={{ fontSize: "0.8rem", color: "var(--accent-cyan)", textTransform: "uppercase", fontWeight: 700 }}>
                  Case A
                </span>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700 }}>
                  {case1.case_id.slice(0, 8)}
                </h3>
              </div>
              <Link to={`/cases/${case1.case_id}`} className="btn btn-secondary" style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem" }}>
                <Eye size={13} />
                <span>Station</span>
              </Link>
            </div>

            <div className="image-viewer" style={{ minHeight: "260px", marginBottom: "1rem" }}>
              {showGradcam && grad1 ? (
                <img src={grad1} alt="Grad-CAM A" />
              ) : img1 ? (
                <img src={img1} alt="Original A" />
              ) : (
                <p>No image</p>
              )}
            </div>

            <div style={{ padding: "1rem", background: "var(--bg-card-subtle)", borderRadius: "var(--radius-sm)", marginBottom: "1rem" }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Primary Diagnosis</div>
              <div style={{ fontSize: "1.3rem", fontWeight: 800, color: "var(--accent-cyan)" }}>
                {case1.prediction?.label || "None"} — {case1.prediction?.disease_name}
              </div>
              <div style={{ fontSize: "0.9rem", color: "var(--text-muted)", marginTop: "2px" }}>
                Confidence: <strong>{case1.prediction ? `${case1.prediction.confidence_pct}%` : "—"}</strong>
              </div>
              <div style={{ marginTop: "6px" }}>
                <span className={`badge badge-risk-${case1.prediction?.risk_assessment?.risk_level || "low"}`}>
                  {case1.prediction?.risk_assessment?.risk_level?.toUpperCase() || "UNKNOWN"} RISK
                </span>
              </div>
            </div>

            <div style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              <strong>Clinician Verdict:</strong>
              <p style={{ color: "var(--text-main)", marginTop: "2px" }}>
                {case1.clinician_verdict || "Pending doctor sign-off"}
              </p>
            </div>
          </div>

          {/* CASE B COLUMN */}
          <div className="card">
            <div className="card-header">
              <div>
                <span style={{ fontSize: "0.8rem", color: "var(--accent-blue)", textTransform: "uppercase", fontWeight: 700 }}>
                  Case B
                </span>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700 }}>
                  {case2.case_id.slice(0, 8)}
                </h3>
              </div>
              <Link to={`/cases/${case2.case_id}`} className="btn btn-secondary" style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem" }}>
                <Eye size={13} />
                <span>Station</span>
              </Link>
            </div>

            <div className="image-viewer" style={{ minHeight: "260px", marginBottom: "1rem" }}>
              {showGradcam && grad2 ? (
                <img src={grad2} alt="Grad-CAM B" />
              ) : img2 ? (
                <img src={img2} alt="Original B" />
              ) : (
                <p>No image</p>
              )}
            </div>

            <div style={{ padding: "1rem", background: "var(--bg-card-subtle)", borderRadius: "var(--radius-sm)", marginBottom: "1rem" }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", textTransform: "uppercase" }}>Primary Diagnosis</div>
              <div style={{ fontSize: "1.3rem", fontWeight: 800, color: "var(--accent-blue)" }}>
                {case2.prediction?.label || "None"} — {case2.prediction?.disease_name}
              </div>
              <div style={{ fontSize: "0.9rem", color: "var(--text-muted)", marginTop: "2px" }}>
                Confidence: <strong>{case2.prediction ? `${case2.prediction.confidence_pct}%` : "—"}</strong>
              </div>
              <div style={{ marginTop: "6px" }}>
                <span className={`badge badge-risk-${case2.prediction?.risk_assessment?.risk_level || "low"}`}>
                  {case2.prediction?.risk_assessment?.risk_level?.toUpperCase() || "UNKNOWN"} RISK
                </span>
              </div>
            </div>

            <div style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              <strong>Clinician Verdict:</strong>
              <p style={{ color: "var(--text-main)", marginTop: "2px" }}>
                {case2.clinician_verdict || "Pending doctor sign-off"}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>
          <GitCompare size={36} color="var(--text-dim)" style={{ marginBottom: "0.5rem" }} />
          <p style={{ color: "var(--text-muted)" }}>Select two cases above to begin clinical comparison.</p>
        </div>
      )}
    </div>
  );
}
