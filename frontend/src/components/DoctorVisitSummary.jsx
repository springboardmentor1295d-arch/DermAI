export default function DoctorVisitSummary({
  data,
  caseId,
  scanDate,
  activePrediction,
  diseaseDetails,
  imageUrl,
  onEdit,
  onBack,
  onSave,
  isSaving,
}) {
  const analysisId = `DA-${caseId.slice(0, 8).toUpperCase()}`;
  const prepDate = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const handlePrint = () => {
    window.print();
  };

  const confidencePct = activePrediction?.confidence
    ? (activePrediction.confidence * 100).toFixed(1)
    : null;

  return (
    <div className="doctor-summary-view-container">
      {/* Top Action Bar (Screen Only) */}
      <div className="doc-summary-topbar no-print">
        <button type="button" className="btn btn-secondary doc-btn" onClick={onBack}>
          Back to Screening Report
        </button>

        <div className="doc-summary-actions-right">
          <button type="button" className="btn btn-secondary doc-btn" onClick={onEdit}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
            Edit Observations
          </button>

          {onSave && (
            <button
              type="button"
              className="btn btn-secondary doc-btn"
              onClick={onSave}
              disabled={isSaving}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" />
                <polyline points="7 3 7 8 15 8" />
              </svg>
              {isSaving ? "Saving..." : "Save Summary"}
            </button>
          )}

          <button type="button" className="btn btn-primary doc-btn" onClick={handlePrint}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download / Print Summary (PDF)
          </button>
        </div>
      </div>

      {/* Main Document Body (Printable & Screen) */}
      <article className="doctor-summary-document">
        {/* Document Header */}
        <header className="doc-summary-header">
          <div className="doc-summary-brand">
            <h1 className="doc-summary-main-title">DermAI — Dermatologist Visit Preparation Summary</h1>
            <p className="doc-summary-subtitle">
              Patient Self-Reported Clinical Observations & Preliminary Screening Baseline
            </p>
          </div>
          <div className="doc-summary-meta">
            <div><strong>Summary Date:</strong> {prepDate}</div>
            <div><strong>Screening Report ID:</strong> {analysisId}</div>
            <div><strong>Original Scan Date:</strong> {scanDate}</div>
          </div>
        </header>

        {/* Section 1: For the Reviewing Dermatologist */}
        <section className="doc-section doc-dermatologist-section" aria-labelledby="heading-dermatologist-notice">
          <div className="doc-notice-badge">Notice for the Reviewing Dermatologist</div>
          <div className="doc-notice-body">
            <p>
              This document is a <strong>patient-preparation aid</strong> compiled by the patient prior to their consultation. It is <strong>not</strong> an autonomous clinical diagnosis, referral, or pathology report.
            </p>
            <ul className="doc-notice-list">
              <li>
                <strong>Computational Classification:</strong> CNN predictions are statistical image feature classifications on PAD-UFES-20 data, not confirmed cellular pathology.
              </li>
              <li>
                <strong>Confidence Score:</strong> Model confidence reflects similarity to training patterns and must not be interpreted as malignancy probability or diagnostic certainty.
              </li>
              <li>
                <strong>Explainability:</strong> Grad-CAM heatmaps highlight computational filter attention hotspots, not anatomical tumor boundaries or surgical margins.
              </li>
              <li>
                <strong>Independent Evaluation:</strong> Please perform an independent clinical assessment and determine whether dermoscopy, biopsy, or other investigations are indicated.
              </li>
              <li>
                <strong>Verification:</strong> Independently verify the patient-reported symptoms, timelines, and medical history documented below.
              </li>
            </ul>
          </div>
        </section>

        {/* Section 2: Screening Baseline Reference */}
        <section className="doc-section doc-screening-ref-section" aria-labelledby="heading-screening-ref">
          <h2 id="heading-screening-ref" className="doc-section-title">
            1. Screening Baseline Reference
          </h2>
          <div className="doc-screening-ref-grid">
            <div className="doc-ref-image-wrap">
              {imageUrl ? (
                <img src={imageUrl} alt="Uploaded skin lesion" className="doc-ref-img" />
              ) : (
                <div className="doc-ref-no-img">No Image Available</div>
              )}
            </div>
            <div className="doc-ref-data">
              <div className="doc-data-row">
                <span className="doc-data-label">Computational Match:</span>
                <span className="doc-data-val">
                  <strong>{diseaseDetails?.name || activePrediction?.predicted_class}</strong> ({activePrediction?.predicted_class})
                </span>
              </div>
              <div className="doc-data-row">
                <span className="doc-data-label">Pattern Similarity:</span>
                <span className="doc-data-val">
                  {confidencePct ? `${confidencePct}% (PAD-UFES-20 dataset feature alignment)` : "N/A"}
                </span>
              </div>
              <div className="doc-data-row">
                <span className="doc-data-label">Triage Category:</span>
                <span className="doc-data-val" style={{ color: diseaseDetails?.urgencyColor || "inherit", fontWeight: 700 }}>
                  {diseaseDetails?.tier || "Screening Evaluation"}
                </span>
              </div>
              <div className="doc-data-row">
                <span className="doc-data-label">Recommended Action:</span>
                <span className="doc-data-val">{diseaseDetails?.recommendedAction || "In-person clinical examination"}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Patient-Reported Information */}
        <section className="doc-section doc-patient-reported-section" aria-labelledby="heading-patient-reported">
          <div className="doc-section-header-row">
            <h2 id="heading-patient-reported" className="doc-section-title">
              2. Patient-Reported Information
            </h2>
            <span className="doc-patient-badge">Patient-reported information — not clinically verified</span>
          </div>

          {/* 3.1 Skin Concern & Location */}
          <div className="doc-subsection">
            <h3 className="doc-subsection-title">A. Skin Concern & Location</h3>
            <div className="doc-info-table">
              <div className="doc-table-row">
                <span className="doc-col-label">When First Noticed:</span>
                <span className="doc-col-val">{data?.firstNoticed || "Not specified by patient"}</span>
              </div>
              <div className="doc-table-row">
                <span className="doc-col-label">Anatomical Location:</span>
                <span className="doc-col-val">{data?.location || "Not specified by patient"}</span>
              </div>
              <div className="doc-table-row">
                <span className="doc-col-label">Changes in Size / Shape / Color:</span>
                <span className="doc-col-val">
                  {data?.appearanceChanges || "Not reported"}
                  {data?.appearanceChangesDetails ? ` (${data.appearanceChangesDetails})` : ""}
                </span>
              </div>
            </div>
          </div>

          {/* 3.2 Reported Physical Symptoms */}
          <div className="doc-subsection">
            <h3 className="doc-subsection-title">B. Reported Physical Symptoms</h3>
            <div className="doc-info-table">
              <div className="doc-table-row">
                <span className="doc-col-label">Itching / Prickling:</span>
                <span className="doc-col-val">{data?.hasItching || "Not reported"}</span>
              </div>
              <div className="doc-table-row">
                <span className="doc-col-label">Pain / Tenderness:</span>
                <span className="doc-col-val">{data?.hasPain || "Not reported"}</span>
              </div>
              <div className="doc-table-row">
                <span className="doc-col-label">Bleeding / Crusting / Oozing:</span>
                <span className="doc-col-val">{data?.hasBleeding || "Not reported"}</span>
              </div>
              {data?.otherSymptoms && (
                <div className="doc-table-row">
                  <span className="doc-col-label">Other Reported Symptoms:</span>
                  <span className="doc-col-val">{data.otherSymptoms}</span>
                </div>
              )}
            </div>
          </div>

          {/* 3.3 Medical & Family History */}
          <div className="doc-subsection">
            <h3 className="doc-subsection-title">C. Relevant Medical & Family History</h3>
            <div className="doc-info-table">
              <div className="doc-table-row">
                <span className="doc-col-label">Prior Dermatology Consultation:</span>
                <span className="doc-col-val">
                  {data?.consultedBefore || "Not specified"}
                  {data?.consultedBeforeDetails ? ` — ${data.consultedBeforeDetails}` : ""}
                </span>
              </div>
              <div className="doc-table-row">
                <span className="doc-col-label">Personal / Family History of Skin Cancer:</span>
                <span className="doc-col-val">
                  {data?.familyHistory || "Not reported"}
                  {data?.familyHistoryDetails ? ` — ${data.familyHistoryDetails}` : ""}
                </span>
              </div>
              {data?.otherSkinConditions && (
                <div className="doc-table-row">
                  <span className="doc-col-label">Other Skin Conditions / Sun Exposure:</span>
                  <span className="doc-col-val">{data.otherSkinConditions}</span>
                </div>
              )}
            </div>
          </div>

          {/* 3.4 Questions for the Reviewing Dermatologist */}
          <div className="doc-subsection">
            <h3 className="doc-subsection-title">D. Patient Questions for the Dermatologist</h3>
            {data?.questionsForDoctor ? (
              <div className="doc-questions-box">
                {data.questionsForDoctor.split("\n").filter(Boolean).map((q, idx) => (
                  <div key={idx} className="doc-question-row">
                    <span className="doc-q-dot">•</span>
                    <span>{q.trim()}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="doc-empty-note">No specific questions entered by patient.</p>
            )}
          </div>

          {/* 3.5 Additional Patient Observations */}
          {data?.additionalNotes && (
            <div className="doc-subsection">
              <h3 className="doc-subsection-title">E. Additional Patient Observations</h3>
              <p className="doc-notes-text">{data.additionalNotes}</p>
            </div>
          )}
        </section>

        {/* Document Footer */}
        <footer className="doc-summary-footer">
          <div>
            <strong>DermAI Healthcare Screening System</strong> • PAD-UFES-20 Research Baseline
          </div>
          <div className="doc-footer-legal">
            This preparation summary is generated solely for patient-physician discussion. It does not replace clinical evaluation or constitute medical advice.
          </div>
        </footer>
      </article>
    </div>
  );
}
