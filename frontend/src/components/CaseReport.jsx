function FileIcon() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="9" y="7" width="30" height="34" rx="5" />
      <path d="M17 18h14M17 25h14M17 32h8" />
      <circle cx="34" cy="34" r="7" className="report-check" />
      <path d="m31 34 2 2 4-4" className="report-check-path" />
    </svg>
  );
}

function Detail({ label, value, mono = false }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong className={mono ? "mono" : ""}>{value}</strong>
    </div>
  );
}

export default function CaseReport({ result, error, onDownloadReport }) {
  const analysis = result?.analysis;
  return (
    <section className="panel report-panel" aria-labelledby="report-heading">
      <div className="panel-heading report-heading">
        <div>
          <div className="section-kicker"><span>02</span> CASE DETAILS</div>
          <h2 id="report-heading">Image report</h2>
          <p>Saved case status and experimental model results.</p>
        </div>
        {result && <span className="complete-mark" aria-label="Upload complete">✓</span>}
      </div>

      {result ? (
        <div className="report-success" aria-live="polite">
          <div className="success-banner">
            <span className="success-check">✓</span>
            <div>
              <strong>Image stored successfully</strong>
              <p>The API accepted the image and created this case.</p>
            </div>
          </div>
          <div className="report-details">
            <Detail label="Case ID" value={result.case_id} mono />
            <button type="button" className="secondary-button" onClick={() => onDownloadReport?.(result.case_id)}>Download PDF report</button>
            <Detail label="Image ID" value={result.image_id} mono />
            <Detail label="Status" value={analysis?.case_status || result.status || "validated"} />
            <Detail label="Original image" value={`${result.width} × ${result.height} px · ${result.format}`} />
            {result.processed_width && (
              <Detail label="Stored image" value={`${result.processed_width} × ${result.processed_height} px`} />
            )}
            {result.created_at && (
              <Detail label="Uploaded at" value={new Date(result.created_at).toLocaleString()} />
            )}
          </div>
          {analysis?.quality && <div className="analysis-block">
            <h3>Image quality analysis</h3>
            <div className="report-details">
              <Detail label="Brightness mean" value={analysis.quality.brightness_mean} />
              <Detail label="Contrast" value={analysis.quality.contrast_stddev} />
              <Detail label="Sharpness proxy" value={analysis.quality.sharpness_laplacian_variance} />
              <Detail label="Capture flags" value={analysis.quality.flags?.length ? analysis.quality.flags.join(", ") : "None"} />
            </div>
          </div>}
          {analysis?.classification && <div className="analysis-block">
            <h3>Top 5 experimental class scores</h3>
            <div className="prediction-highlight">Top class: <strong>{analysis.classification.predicted_class}</strong> · {(analysis.classification.scores[analysis.classification.predicted_class] * 100).toFixed(1)}% {analysis.classification.confidence_calibrated ? "temperature-scaled score" : "raw score"}</div>
            {(analysis.classification.top_5_predictions || analysis.classification.top_3_predictions || Object.entries(analysis.classification.scores).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([class_name,score])=>({class_name,score}))).map(({class_name,score})=><div className="score-row" key={class_name}><span>{class_name}</span><div><i style={{width:`${Math.max(2,score*100)}%`}} /></div><b>{(score*100).toFixed(1)}%</b></div>)}
            {analysis.classification.gradcam_png_base64 && <><h4>Grad-CAM model attention (experimental)</h4><img className="mask-preview" src={`data:image/png;base64,${analysis.classification.gradcam_png_base64}`} alt="Grad-CAM visualization of image regions influencing the model score" /></>}
            <small>{analysis.classification.confidence_calibrated ? `Temperature scaling fitted on validation data (T=${analysis.classification.calibration_temperature.toFixed(3)}). ` : "Raw model scores. "}Scores are not diagnosis probabilities. Grad-CAM highlights model sensitivity, not validated lesion boundaries.</small>
          </div>}
          {analysis?.segmentation && <div className="analysis-block">
            <h3>Experimental lesion localization</h3>
            <p>Predicted foreground coverage: {(analysis.segmentation.lesion_fraction*100).toFixed(1)}% · Model {analysis.segmentation.model_version}</p>
            <img className="mask-preview" src={`data:image/png;base64,${analysis.segmentation.mask_png_base64}`} alt="Experimental predicted lesion mask" />
            <small>Segmentation prototype trained on a tiny ISIC dermoscopy sample; unreliable and not validated for diagnosis.</small>
          </div>}
          {analysis?.status === "quality_complete_model_unavailable" && <div className="no-prediction-note"><span>✳</span><p>Quality analysis ran. No diagnostic classifier is configured, so no disease prediction was generated.</p></div>}
          {result.analysisError && <div className="no-prediction-note"><span>!</span><p>Image stored, but analysis returned an error: {result.analysisError}</p></div>}
          {analysis?.medical_notice && <p className="medical-notice">{analysis.medical_notice}</p>}
        </div>
      ) : error ? (
        <div className="report-error" role="alert">
          <span className="error-symbol">!</span>
          <strong>Upload could not be completed</strong>
          <p>{error}</p>
          <small>Your image has not been reported as saved.</small>
        </div>
      ) : (
        <div className="empty-report">
          <div className="empty-illustration"><FileIcon /></div>
          <strong>Awaiting image input</strong>
          <p>Select an image and click Predict to begin the analysis workflow.</p>
          <div className="report-steps">
            <span><b>1</b> Select</span>
            <i />
            <span><b>2</b> Validate</span>
            <i />
            <span><b>3</b> Store</span>
          </div>
        </div>
      )}

      <div className="report-footer">
        <span className="footer-shield">✓</span>
        <span>Research prototype · Not a medical diagnosis</span>
      </div>
    </section>
  );
}
