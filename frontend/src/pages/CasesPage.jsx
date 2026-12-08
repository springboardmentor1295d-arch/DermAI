import { useEffect, useMemo, useRef, useState } from "react";
import { downloadCaseReport, getCases, getCaseGradcam } from "../services/api.js";

function latestPrediction(item) { return item.predictions?.[0] || null; }

export default function CasesPage() {
  const [cases, setCases] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState([]);
  const [explanations, setExplanations] = useState({});
  const explanationUrls = useRef([]);
  useEffect(() => () => explanationUrls.current.forEach(url => URL.revokeObjectURL(url)), []);
  useEffect(() => {
    const controller = new AbortController();
    getCases(controller.signal).then(data => setCases(data.cases || []))
      .catch(err => { if (err.name !== "AbortError") setError(err.message); })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const diseaseClasses = useMemo(() => [...new Set(cases.flatMap(item => Object.keys(latestPrediction(item)?.scores || {})))].sort(), [cases]);
  const visible = useMemo(() => cases.filter(item => {
    const prediction = latestPrediction(item);
    return (classFilter === "all" || prediction?.predicted_class === classFilter)
      && (statusFilter === "all" || item.case.status === statusFilter);
  }), [cases, classFilter, statusFilter]);

  async function savePdf(caseId) {
    try {
      const blob = await downloadCaseReport(caseId); const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = `dermai-case-${caseId.slice(0, 10)}.pdf`;
      link.click(); URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  }

  async function showGradcam(caseId, predictionId) {
    const key = `${caseId}:${predictionId}`;
    if (explanations[key]) return;
    try {
      const blob = await getCaseGradcam(caseId, predictionId); const url = URL.createObjectURL(blob);
      explanationUrls.current.push(url); setExplanations(previous => ({ ...previous, [key]: url }));
    } catch (err) { setError(err.message); }
  }

  function toggleCompare(caseId) {
    setSelected(previous => previous.includes(caseId) ? previous.filter(id => id !== caseId) : [...previous, caseId].slice(-2));
  }
  const compared = selected.map(id => cases.find(item => item.case.case_id === id)).filter(Boolean);

  return <section className="cases-page">
    <div className="cases-intro"><div className="section-kicker"><span>02</span> YOUR RECORDS</div><h1>Case history</h1><p>Stored cases visible to your signed-in account.</p></div>
    {!loading && cases.length > 0 && <div className="case-filters">
      <label>Predicted class <select value={classFilter} onChange={event => setClassFilter(event.target.value)}><option value="all">All classes</option>{diseaseClasses.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Case status <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{[...new Set(cases.map(item => item.case.status))].map(value => <option key={value}>{value}</option>)}</select></label>
      <span>{visible.length} of {cases.length} cases · Select up to two to compare</span>
    </div>}
    {loading ? <div className="cases-empty">Loading your cases…</div> : error ? <div className="auth-error">{error}</div> : cases.length === 0 ? <div className="cases-empty"><strong>No cases yet</strong><p>Upload an image to create your first case.</p></div> : visible.length === 0 ? <div className="cases-empty">No cases match those filters.</div> :
      <div className="case-list">{visible.map(({case:record,quality,predictions,localizations})=>{
        const latest = predictions[0];
        return <article className="case-card" key={record.case_id}>
          <div className="case-card-top"><strong>Case {record.case_id.slice(0,10).toUpperCase()}</strong><span>{record.status}</span></div>
          <p>{new Date(record.created_at).toLocaleString()}</p>
          <div className="case-card-meta"><span>{record.source_width} × {record.source_height} px · {record.source_format}</span><span>{predictions.length} classification runs · {localizations.length} mask runs</span></div>
          {predictions.map(prediction=><div key={prediction.prediction_id}><p>Experimental class: <strong>{prediction.predicted_class}</strong> · {prediction.model_score == null ? "score unavailable" : `${(prediction.model_score*100).toFixed(1)}% ${prediction.confidence_calibrated ? "temperature-scaled score" : "raw score"}`} · model {prediction.model_version}</p>{prediction.explanation_id && <><button className="text-button" type="button" onClick={() => showGradcam(record.case_id,prediction.prediction_id)}>View Grad-CAM explanation</button>{explanations[`${record.case_id}:${prediction.prediction_id}`] && <img className="mask-preview" src={explanations[`${record.case_id}:${prediction.prediction_id}`]} alt="Stored Grad-CAM model sensitivity visualization" />}</>}</div>)}
          {localizations.map(run=><p key={run.localization_id}>Experimental lesion mask: {(run.lesion_fraction*100).toFixed(1)}% foreground · model {run.model_version}</p>)}
          {quality && <small>Image quality: brightness {quality.brightness_mean}, contrast {quality.contrast_stddev}, sharpness proxy {quality.sharpness_laplacian_variance}{quality.flags.length ? ` · Flags: ${quality.flags.join(", ")}` : " · No heuristic flags"}</small>}
          <div className="case-actions"><label><input type="checkbox" checked={selected.includes(record.case_id)} onChange={() => toggleCompare(record.case_id)} /> Compare visit</label><button className="secondary-button" type="button" onClick={() => savePdf(record.case_id)}>Download PDF</button></div>
          {latest && <small>Latest score output: {latest.raw_scores ? "raw and temperature-scaled scores retained" : "legacy raw scores"}.</small>}
        </article>;
      })}</div>}
    {compared.length === 2 && <section className="comparison-panel"><h2>Visit comparison</h2><div className="comparison-grid">{compared.map(item=>{const prediction=latestPrediction(item);return <article key={item.case.case_id}><strong>{new Date(item.case.created_at).toLocaleDateString()}</strong><p>{item.case.case_id.slice(0,10).toUpperCase()} · {prediction?.predicted_class || "No classifier result"}</p>{prediction && Object.entries(prediction.scores || {}).sort((a,b)=>b[1]-a[1]).map(([label,score])=><div className="score-row" key={label}><span>{label}</span><div><i style={{width:`${Math.max(2,score*100)}%`}} /></div><b>{(score*100).toFixed(1)}%</b></div>)}</article>})}</div><p className="clinical-note">Scores are experimental outputs; differences do not establish disease progression.</p></section>}
    <p className="clinical-note">Quality measurements and any model outputs are experimental and do not diagnose skin disease.</p>
  </section>;
}
