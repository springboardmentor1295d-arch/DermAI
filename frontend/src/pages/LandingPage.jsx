import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import Footer from "../components/Footer.jsx";
import "./LandingPage.css";

export default function LandingPage() {
  const location = useLocation();
  const [activePreviewTab, setActivePreviewTab] = useState("scanner");
  const [heroHeatmapOn, setHeroHeatmapOn] = useState(false);

  // Handle in-page anchor scrolling on hash change
  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace("#", "");
      if (targetId === "home") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const elem = document.getElementById(targetId);
        if (elem) {
          elem.scrollIntoView({ behavior: "smooth" });
        }
      }
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [location.hash]);

  function handleAnchorClick(e, targetId) {
    e.preventDefault();
    if (targetId === "home") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      window.history.pushState(null, "", "#home");
    } else {
      const elem = document.getElementById(targetId);
      if (elem) {
        elem.scrollIntoView({ behavior: "smooth" });
        window.history.pushState(null, "", `#${targetId}`);
      }
    }
  }

  return (
    <div className="landing-page-root">
      {/* ====================================================================
          Section 1: Hero Section (#home)
          ==================================================================== */}
      <section id="home" className="landing-hero-section">
        <div className="landing-container">
          <div className="landing-hero-grid">
            {/* Left Column: Messaging & CTAs */}
            <div className="hero-content">
              <div className="hero-eyebrow">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                <span>Clinical-Grade AI Dermatology Assistant</span>
              </div>

              <h1 className="hero-title">
                Understand Your Skin.
                <br />
                <span className="hero-title-highlight">Make Informed Decisions.</span>
              </h1>

              <p className="hero-description">
                DermAI uses deep learning to analyze skin images, provide AI-powered classification results and help users understand their skin health.
              </p>

              <div className="hero-actions">
                <Link to="/scan" className="btn-saas-primary">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                  <span>Start Skin Analysis</span>
                </Link>

                <button
                  type="button"
                  onClick={(e) => handleAnchorClick(e, "how-it-works")}
                  className="btn-saas-secondary"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polygon points="10 8 16 12 10 16 10 8" />
                  </svg>
                  <span>Explore How It Works</span>
                </button>
              </div>

              <div className="hero-trust-row">
                <div className="trust-badge">
                  <span className="trust-badge-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span>PAD-UFES-20 Biopsy Dataset</span>
                </div>
                <div className="trust-badge">
                  <span className="trust-badge-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span>Automated Quality Triage</span>
                </div>
                <div className="trust-badge">
                  <span className="trust-badge-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span>Grad-CAM Visual Attention</span>
                </div>
              </div>
            </div>

            {/* Right Column: High-Fidelity Product Preview Card */}
            <div className="hero-preview-card">
              <div className="preview-card-header">
                <div className="preview-card-badge">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>Live AI Prediction Preview</span>
                </div>
                <span className="preview-case-id">CASE #PAD-100-393</span>
                <span className="preview-status-pill">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  Analyzed
                </span>
              </div>

              <div className="preview-card-body">
                {/* Image + Quality Metrics Row */}
                <div className="preview-image-row">
                  <div className="preview-thumbnail-box">
                    {/* Realistic Dermoscopy Lesion Rendering with SVGs */}
                    <svg viewBox="0 0 130 130" className="preview-lesion-canvas" aria-label="Sample skin lesion preview">
                      <defs>
                        <radialGradient id="skinBg" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#F9D7BD" />
                          <stop offset="100%" stopColor="#E5B292" />
                        </radialGradient>
                        <radialGradient id="lesionCore" cx="48%" cy="46%" r="42%">
                          <stop offset="0%" stopColor="#2E180E" />
                          <stop offset="45%" stopColor="#532B1A" />
                          <stop offset="75%" stopColor="#874C2E" />
                          <stop offset="100%" stopColor="#D59B78" stopOpacity="0" />
                        </radialGradient>
                        <radialGradient id="gradCamHeat" cx="48%" cy="46%" r="45%">
                          <stop offset="0%" stopColor="#EF4444" stopOpacity="0.85" />
                          <stop offset="40%" stopColor="#F59E0B" stopOpacity="0.75" />
                          <stop offset="70%" stopColor="#10B981" stopOpacity="0.45" />
                          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
                        </radialGradient>
                      </defs>
                      <rect width="130" height="130" fill="url(#skinBg)" />
                      {/* Realistic asymmetrical pigment contour */}
                      <path
                        d="M62 25 C82 23, 102 38, 106 58 C110 78, 96 100, 75 104 C54 108, 28 98, 24 78 C20 58, 42 27, 62 25 Z"
                        fill="url(#lesionCore)"
                      />
                      {/* Subtle network pigment spots */}
                      <circle cx="58" cy="52" r="6" fill="#1C0D07" opacity="0.65" />
                      <circle cx="74" cy="62" r="4.5" fill="#1C0D07" opacity="0.6" />
                      <circle cx="48" cy="68" r="5" fill="#1C0D07" opacity="0.5" />

                      {/* Grad-CAM Saliency Overlay when toggled */}
                      {heroHeatmapOn && (
                        <circle cx="60" cy="58" r="48" fill="url(#gradCamHeat)" />
                      )}
                    </svg>

                    <button
                      type="button"
                      className="preview-heatmap-toggle"
                      onClick={() => setHeroHeatmapOn(!heroHeatmapOn)}
                      title="Toggle Grad-CAM overlay"
                    >
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                      {heroHeatmapOn ? "Heatmap ON" : "Grad-CAM"}
                    </button>
                  </div>

                  <div className="preview-quality-panel">
                    <div className="quality-header-text">
                      <span>Image Quality Assessment</span>
                      <span style={{ color: "#059669", fontWeight: 700 }}>PASSED</span>
                    </div>
                    <div className="quality-metric-row">
                      <span className="quality-metric-label">Blur (Laplacian)</span>
                      <span className="quality-metric-val">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        245.2 (Clear)
                      </span>
                    </div>
                    <div className="quality-metric-row">
                      <span className="quality-metric-label">Lighting & Contrast</span>
                      <span className="quality-metric-val">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        118.0 / 68.4
                      </span>
                    </div>
                    <div className="quality-metric-row">
                      <span className="quality-metric-label">Resolution Check</span>
                      <span className="quality-metric-val">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        600 x 450 px
                      </span>
                    </div>
                  </div>
                </div>

                {/* Top-3 Differential Predictions */}
                <div className="preview-predictions-panel">
                  <div className="preview-panel-title">
                    <span>Top-3 Model Predictions</span>
                    <span style={{ fontSize: "0.72rem", color: "#5B42F3", fontWeight: 600 }}>MobileNetV3</span>
                  </div>

                  {/* Prediction 1: Melanocytic Nevus */}
                  <div className="preview-prediction-item top-rank">
                    <div className="pred-left">
                      <span className="pred-code-pill">NEV</span>
                      <div>
                        <div className="pred-name">Melanocytic Nevus</div>
                        <div style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 600 }}>Common Benign Mole (Low Risk)</div>
                      </div>
                    </div>
                    <div className="pred-right">
                      <div className="pred-bar-wrap">
                        <div className="pred-bar-fill" style={{ width: "92.5%" }} />
                      </div>
                      <span className="pred-pct">92.5%</span>
                    </div>
                  </div>

                  {/* Prediction 2: Melanoma */}
                  <div className="preview-prediction-item">
                    <div className="pred-left">
                      <span className="pred-code-pill" style={{ background: "#FEE2E2", color: "#DC2626" }}>MEL</span>
                      <div>
                        <div className="pred-name">Melanoma</div>
                        <div style={{ fontSize: "0.72rem", color: "#64748B" }}>Malignant differential</div>
                      </div>
                    </div>
                    <div className="pred-right">
                      <div className="pred-bar-wrap">
                        <div className="pred-bar-fill" style={{ width: "3.8%", background: "#DC2626" }} />
                      </div>
                      <span className="pred-pct">3.8%</span>
                    </div>
                  </div>

                  {/* Prediction 3: Benign Keratosis */}
                  <div className="preview-prediction-item">
                    <div className="pred-left">
                      <span className="pred-code-pill" style={{ background: "#F1F5F9", color: "#475569" }}>SEK</span>
                      <div>
                        <div className="pred-name">Seborrheic Keratosis</div>
                        <div style={{ fontSize: "0.72rem", color: "#64748B" }}>Benign keratotic growth</div>
                      </div>
                    </div>
                    <div className="pred-right">
                      <div className="pred-bar-wrap">
                        <div className="pred-bar-fill" style={{ width: "2.5%", background: "#64748B" }} />
                      </div>
                      <span className="pred-pct">2.5%</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="preview-card-footer">
                <div className="preview-footer-note">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <span>Sample clinical preview based on biopsy-verified research cases</span>
                </div>
                <span style={{ fontWeight: 600, color: "#5B42F3" }}>Not a diagnosis</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Section 2: How DermAI Works (#how-it-works)
          ==================================================================== */}
      <section id="how-it-works" className="landing-section">
        <div className="landing-container">
          <div className="section-header">
            <div className="section-eyebrow">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>Simple 4-Step Process</span>
            </div>
            <h2 className="section-title">From Image Capture to Actionable Insights</h2>
            <p className="section-subtitle">
              A transparent, medically grounded pipeline ensuring clinical-grade evaluation every step of the way.
            </p>
          </div>

          <div className="workflow-track">
            {/* Step 1 */}
            <div className="workflow-step">
              <div className="step-badge-wrap">
                <div className="step-num-circle">01</div>
                <div className="step-icon-box">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </div>
              </div>
              <h3 className="step-heading">Upload Image</h3>
              <p className="step-text">
                Capture skin lesions directly using device camera with framing guidance or upload dermoscopic and clinical images from your gallery.
              </p>
            </div>

            {/* Step 2 */}
            <div className="workflow-step">
              <div className="step-badge-wrap">
                <div className="step-num-circle">02</div>
                <div className="step-icon-box">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </div>
              </div>
              <h3 className="step-heading">Quality Assessment</h3>
              <p className="step-text">
                Real-time Laplacian variance, brightness, contrast, and resolution checks reject unusable photos before model evaluation.
              </p>
            </div>

            {/* Step 3 */}
            <div className="workflow-step">
              <div className="step-badge-wrap">
                <div className="step-num-circle">03</div>
                <div className="step-icon-box">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                  </svg>
                </div>
              </div>
              <h3 className="step-heading">AI Analysis & Grad-CAM</h3>
              <p className="step-text">
                MobileNetV3 CNN generates calibrated probability scores across biopsy-verified classes, paired with spatial Grad-CAM saliency heatmaps.
              </p>
            </div>

            {/* Step 4 */}
            <div className="workflow-step">
              <div className="step-badge-wrap">
                <div className="step-num-circle">04</div>
                <div className="step-icon-box">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                </div>
              </div>
              <h3 className="step-heading">Understand Results</h3>
              <p className="step-text">
                Review Top-3 predictions, read clinical explanations, check dermatologist visit preparation questions, and export reports to PDF.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Section 3: Core Features Section (#features)
          ==================================================================== */}
      <section id="features" className="landing-section landing-section-alt">
        <div className="landing-container">
          <div className="section-header">
            <div className="section-eyebrow">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              <span>Comprehensive Capabilities</span>
            </div>
            <h2 className="section-title">Built for Accuracy, Clarity, and Patient Safety</h2>
            <p className="section-subtitle">
              Every component is engineered to provide clear skin health intelligence while upholding strict clinical and ethical guardrails.
            </p>
          </div>

          <div className="features-grid">
            {/* Feature 1 */}
            <div className="feature-card">
              <div className="feature-card-header">
                <div className="feature-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </div>
                <span className="feature-tag">Capture</span>
              </div>
              <h3 className="feature-title">Smart Skin Scanning</h3>
              <p className="feature-description">
                Direct in-browser camera integration with responsive viewfinder framing, torch support, and smooth gallery image upload.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="feature-card">
              <div className="feature-card-header">
                <div className="feature-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <span className="feature-tag">Pre-Check</span>
              </div>
              <h3 className="feature-title">Image Quality Assessment</h3>
              <p className="feature-description">
                Automated OpenCV Laplacian blur detection and photometric lighting analysis protect model accuracy by rejecting low-fidelity captures.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="feature-card">
              <div className="feature-card-header">
                <div className="feature-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                  </svg>
                </div>
                <span className="feature-tag">Deep Learning</span>
              </div>
              <h3 className="feature-title">AI-Based Classification</h3>
              <p className="feature-description">
                Calibrated MobileNetV3 convolutional network trained on biopsy-verified clinical cases, delivering ordered Top-3 probability percentages.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="feature-card">
              <div className="feature-card-header">
                <div className="feature-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M3 12h1m16 0h1M12 3v1m0 16v1" />
                    <circle cx="12" cy="12" r="8" />
                  </svg>
                </div>
                <span className="feature-tag">Explainable AI</span>
              </div>
              <h3 className="feature-title">Grad-CAM Visual Heatmaps</h3>
              <p className="feature-description">
                Inspect spatial activation heatmaps to see which lesion textures and boundary patterns influenced the neural network's decision.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="feature-card">
              <div className="feature-card-header">
                <div className="feature-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                </div>
                <span className="feature-tag">Reporting</span>
              </div>
              <h3 className="feature-title">AI-Powered Structured Reports</h3>
              <p className="feature-description">
                Structured clinical summaries with educational explanations, dermatologist appointment checklists, precautions, and PDF download.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="feature-card">
              <div className="feature-card-header">
                <div className="feature-icon-wrap">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  </svg>
                </div>
                <span className="feature-tag">Education</span>
              </div>
              <h3 className="feature-title">Skin Health Learn Hub</h3>
              <p className="feature-description">
                Interactive disease library covering 7 skin conditions, clinical ABCDE melanoma rule guide, photography tutorials, and interactive quizzes.
              </p>
            </div>

            {/* Feature 7 (Wide Span Card) */}
            <div className="feature-card wide-card">
              <div className="feature-icon-wrap" style={{ width: "54px", height: "54px" }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "0.4rem" }}>
                  <h3 className="feature-title" style={{ margin: 0 }}>Analysis History & Personal Dashboard</h3>
                  <span className="feature-tag">Tracking</span>
                </div>
                <p className="feature-description" style={{ margin: 0 }}>
                  Chronological lesion tracking with search filters, date sorting, full diagnostic details, saved report archives, and profile management.
                </p>
              </div>
              <div>
                <Link to="/dashboard" className="btn-saas-secondary" style={{ padding: "0.6rem 1.25rem", fontSize: "0.88rem" }}>
                  <span>View Dashboard</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Section 4: Interactive Product Preview Showcase
          ==================================================================== */}
      <section className="landing-section">
        <div className="landing-container">
          <div className="section-header">
            <div className="section-eyebrow">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
              <span>Interface Showcase</span>
            </div>
            <h2 className="section-title">Experience the DermAI Platform</h2>
            <p className="section-subtitle">
              Explore the interfaces designed to make complex AI dermatological insights transparent and easy to navigate.
            </p>
          </div>

          <div className="preview-showcase-container">
            {/* Tabs Bar */}
            <div className="showcase-tabs-nav">
              <button
                type="button"
                className={`showcase-tab-btn ${activePreviewTab === "scanner" ? "active" : ""}`}
                onClick={() => setActivePreviewTab("scanner")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>Smart Scanner</span>
              </button>

              <button
                type="button"
                className={`showcase-tab-btn ${activePreviewTab === "results" ? "active" : ""}`}
                onClick={() => setActivePreviewTab("results")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                <span>Top-3 Results</span>
              </button>

              <button
                type="button"
                className={`showcase-tab-btn ${activePreviewTab === "gradcam" ? "active" : ""}`}
                onClick={() => setActivePreviewTab("gradcam")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <circle cx="12" cy="12" r="8" />
                </svg>
                <span>Grad-CAM Saliency</span>
              </button>

              <button
                type="button"
                className={`showcase-tab-btn ${activePreviewTab === "report" ? "active" : ""}`}
                onClick={() => setActivePreviewTab("report")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span>Clinical Report</span>
              </button>

              <button
                type="button"
                className={`showcase-tab-btn ${activePreviewTab === "dashboard" ? "active" : ""}`}
                onClick={() => setActivePreviewTab("dashboard")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                </svg>
                <span>User Dashboard</span>
              </button>
            </div>

            {/* Showcase Dynamic Content */}
            <div className="showcase-content-area">
              {/* Tab 1: Scanner */}
              {activePreviewTab === "scanner" && (
                <>
                  <div className="showcase-info-col">
                    <div className="showcase-eyebrow">Image Acquisition</div>
                    <h3 className="showcase-heading">Smart Camera Scanner with Quality Guard</h3>
                    <p className="showcase-desc">
                      Capture skin lesions directly through the browser with real-time framing targets, torch illumination control, and automated pre-inference quality checks.
                    </p>
                    <ul className="showcase-bullet-list">
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Camera framing reticle guides lesion positioning and focus distance</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Instant blur detection prevents out-of-focus photos from misguiding the AI</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Full camera permission lifecycle handling with fallback file picker</span>
                      </li>
                    </ul>
                    <div>
                      <Link to="/scan" className="btn-saas-primary" style={{ padding: "0.65rem 1.45rem", fontSize: "0.92rem" }}>
                        Try Smart Scanner
                      </Link>
                    </div>
                  </div>

                  <div className="showcase-mockup-frame">
                    <div style={{ background: "#0F172A", borderRadius: "12px", padding: "1.25rem", color: "#FFFFFF" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
                        <span style={{ fontSize: "0.75rem", color: "#94A3B8", fontWeight: 600 }}>SCANNER VIEWPORT</span>
                        <span style={{ fontSize: "0.72rem", background: "#059669", color: "#FFFFFF", padding: "0.15rem 0.5rem", borderRadius: "9999px" }}>Ready to capture</span>
                      </div>
                      <div style={{ height: "180px", border: "2px dashed #475569", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", background: "radial-gradient(circle, #1E293B 0%, #0F172A 100%)" }}>
                        <div style={{ width: "90px", height: "90px", border: "2px solid #5B42F3", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <span style={{ fontSize: "0.7rem", color: "#C4B5FD" }}>Lesion Area</span>
                        </div>
                        <div style={{ position: "absolute", bottom: "8px", left: "10px", right: "10px", display: "flex", justifyContent: "space-between", fontSize: "0.7rem", color: "#94A3B8" }}>
                          <span>Lighting: Good</span>
                          <span>Focus: Sharp</span>
                        </div>
                      </div>
                      <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem" }}>
                        <button type="button" className="btn-saas-primary" style={{ flex: 1, padding: "0.55rem", fontSize: "0.85rem" }}>
                          Capture & Check
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Tab 2: Results */}
              {activePreviewTab === "results" && (
                <>
                  <div className="showcase-info-col">
                    <div className="showcase-eyebrow">Diagnostic Support</div>
                    <h3 className="showcase-heading">Ranked Top-3 Differential Analysis</h3>
                    <p className="showcase-desc">
                      Instead of a single black-box output, DermAI provides the top 3 statistically likely conditions sorted by model confidence with clear risk stratification.
                    </p>
                    <ul className="showcase-bullet-list">
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Clinical risk tier tagging (Low, Moderate, High Priority)</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Confidence scores reflect model similarity rather than diagnostic certainty</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Biopsy-verified disease definitions based on clinical literature</span>
                      </li>
                    </ul>
                  </div>

                  <div className="showcase-mockup-frame">
                    <div style={{ background: "#FFFFFF", borderRadius: "12px", padding: "1.25rem", border: "1px solid #E2E8F0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1rem" }}>
                        <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}>Prediction Analysis</span>
                        <span style={{ fontSize: "0.75rem", background: "#ECFDF5", color: "#059669", padding: "0.2rem 0.6rem", borderRadius: "9999px", fontWeight: 600 }}>Triage Completed</span>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                        <div style={{ padding: "0.75rem", background: "#FAF5FF", borderRadius: "8px", border: "1px solid #E9D5FF" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.35rem" }}>
                            <span style={{ fontWeight: 700, fontSize: "0.9rem", color: "#1E293B" }}>1. Melanocytic Nevus (NEV)</span>
                            <span style={{ fontWeight: 800, color: "#5B42F3" }}>92.5%</span>
                          </div>
                          <div style={{ width: "100%", height: "6px", background: "#E2E8F0", borderRadius: "9999px", overflow: "hidden" }}>
                            <div style={{ width: "92.5%", height: "100%", background: "#5B42F3" }} />
                          </div>
                        </div>

                        <div style={{ padding: "0.6rem 0.75rem", background: "#F8FAFC", borderRadius: "8px", border: "1px solid #F1F5F9" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.35rem" }}>
                            <span style={{ fontWeight: 600, fontSize: "0.85rem", color: "#475569" }}>2. Melanoma (MEL)</span>
                            <span style={{ fontWeight: 700, color: "#64748B" }}>3.8%</span>
                          </div>
                          <div style={{ width: "100%", height: "5px", background: "#E2E8F0", borderRadius: "9999px", overflow: "hidden" }}>
                            <div style={{ width: "3.8%", height: "100%", background: "#DC2626" }} />
                          </div>
                        </div>

                        <div style={{ padding: "0.6rem 0.75rem", background: "#F8FAFC", borderRadius: "8px", border: "1px solid #F1F5F9" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.35rem" }}>
                            <span style={{ fontWeight: 600, fontSize: "0.85rem", color: "#475569" }}>3. Seborrheic Keratosis (SEK)</span>
                            <span style={{ fontWeight: 700, color: "#64748B" }}>2.5%</span>
                          </div>
                          <div style={{ width: "100%", height: "5px", background: "#E2E8F0", borderRadius: "9999px", overflow: "hidden" }}>
                            <div style={{ width: "2.5%", height: "100%", background: "#64748B" }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Tab 3: Grad-CAM */}
              {activePreviewTab === "gradcam" && (
                <>
                  <div className="showcase-info-col">
                    <div className="showcase-eyebrow">Explainable AI</div>
                    <h3 className="showcase-heading">Visual Grad-CAM Attention Heatmaps</h3>
                    <p className="showcase-desc">
                      Demystify deep learning with spatial gradient-weighted class activation mapping that highlights exactly where the CNN focused its attention during prediction.
                    </p>
                    <ul className="showcase-bullet-list">
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Original lesion vs. thermal activation overlay comparison</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Verifies that prediction relies on lesion biology, not image background artifacts</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Highlights model attention areas, not confirmed surgical margins</span>
                      </li>
                    </ul>
                  </div>

                  <div className="showcase-mockup-frame">
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                      <div style={{ background: "#FFFFFF", padding: "0.75rem", borderRadius: "10px", textAlign: "center", border: "1px solid #E2E8F0" }}>
                        <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B", marginBottom: "0.5rem" }}>ORIGINAL LESION</div>
                        <div style={{ height: "130px", background: "#F5D0B5", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <div style={{ width: "65px", height: "65px", background: "#3A1B10", borderRadius: "50%" }} />
                        </div>
                      </div>
                      <div style={{ background: "#FFFFFF", padding: "0.75rem", borderRadius: "10px", textAlign: "center", border: "1px solid #E2E8F0" }}>
                        <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#5B42F3", marginBottom: "0.5rem" }}>GRAD-CAM HEATMAP</div>
                        <div style={{ height: "130px", background: "radial-gradient(circle, #EF4444 20%, #F59E0B 50%, #3B82F6 90%)", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <span style={{ fontSize: "0.7rem", color: "#FFFFFF", fontWeight: 700, background: "rgba(0,0,0,0.4)", padding: "0.2rem 0.5rem", borderRadius: "4px" }}>Attention Core</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Tab 4: Report */}
              {activePreviewTab === "report" && (
                <>
                  <div className="showcase-info-col">
                    <div className="showcase-eyebrow">Clinical Documentation</div>
                    <h3 className="showcase-heading">Structured Report & Visit Checklist</h3>
                    <p className="showcase-desc">
                      Export clinical summaries complete with warning signs, sun safety precautions, dermatologist visit checklist, and one-click PDF printing.
                    </p>
                    <ul className="showcase-bullet-list">
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Clinical checklist: evolution history, bleeding, itching, and prior observations</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Conservative precautions and sun-protection guidance</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>One-click PDF download for sharing with medical providers</span>
                      </li>
                    </ul>
                  </div>

                  <div className="showcase-mockup-frame">
                    <div style={{ background: "#FFFFFF", borderRadius: "12px", padding: "1.25rem", border: "1px solid #E2E8F0" }}>
                      <div style={{ borderBottom: "1px solid #E2E8F0", paddingBottom: "0.75rem", marginBottom: "0.75rem", display: "flex", justifyContent: "space-between" }}>
                        <div>
                          <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0F172A" }}>DERMATOLOGY PRELIMINARY REPORT</div>
                          <div style={{ fontSize: "0.72rem", color: "#64748B" }}>Generated by DermAI Clinical AI Engine</div>
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "#5B42F3", fontWeight: 700 }}>PDF Ready</span>
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "#334155", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                        <div><strong>Top Finding:</strong> Melanocytic Nevus (92.5%)</div>
                        <div><strong>Risk Stratification:</strong> Low Priority</div>
                        <div><strong>Checklist Items:</strong> 4 Questions Prepared</div>
                        <div style={{ background: "#F8FAFC", padding: "0.5rem", borderRadius: "6px", border: "1px solid #F1F5F9", fontSize: "0.72rem", color: "#64748B" }}>
                          "Bring this summary to your dermatologist consultation. Do not self-treat based solely on AI outputs."
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Tab 5: Dashboard */}
              {activePreviewTab === "dashboard" && (
                <>
                  <div className="showcase-info-col">
                    <div className="showcase-eyebrow">Patient Management</div>
                    <h3 className="showcase-heading">Personal Dashboard & Scan History</h3>
                    <p className="showcase-desc">
                      Track skin lesion changes over time with a complete scan archive, quick filters, saved reports, and customizable patient profiles.
                    </p>
                    <ul className="showcase-bullet-list">
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Chronological scan history with quick status badges</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Search by case ID or disease classification</span>
                      </li>
                      <li className="showcase-bullet-item">
                        <span className="bullet-check-icon">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                        <span>Persistent report archives accessible anytime</span>
                      </li>
                    </ul>
                  </div>

                  <div className="showcase-mockup-frame">
                    <div style={{ background: "#FFFFFF", borderRadius: "12px", padding: "1.25rem", border: "1px solid #E2E8F0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.75rem", fontSize: "0.82rem", fontWeight: 700, color: "#0F172A" }}>
                        <span>Recent Scans</span>
                        <span style={{ color: "#5B42F3", fontSize: "0.75rem" }}>3 Cases</span>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0.65rem", background: "#F8FAFC", borderRadius: "6px", fontSize: "0.78rem" }}>
                          <div>
                            <span style={{ fontWeight: 600, color: "#1E293B" }}>Case #PAD-100</span>
                            <div style={{ fontSize: "0.7rem", color: "#64748B" }}>Melanocytic Nevus (92.5%)</div>
                          </div>
                          <span style={{ fontSize: "0.7rem", color: "#059669", background: "#ECFDF5", padding: "0.15rem 0.45rem", borderRadius: "4px" }}>Analyzed</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0.65rem", background: "#F8FAFC", borderRadius: "6px", fontSize: "0.78rem" }}>
                          <div>
                            <span style={{ fontWeight: 600, color: "#1E293B" }}>Case #PAD-098</span>
                            <div style={{ fontSize: "0.7rem", color: "#64748B" }}>Seborrheic Keratosis (88.1%)</div>
                          </div>
                          <span style={{ fontSize: "0.7rem", color: "#059669", background: "#ECFDF5", padding: "0.15rem 0.45rem", borderRadius: "4px" }}>Analyzed</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Section 5: Learn and Skin Awareness
          ==================================================================== */}
      <section className="landing-section landing-section-alt">
        <div className="landing-container">
          <div className="section-header">
            <div className="section-eyebrow">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
              <span>Dermatology Education</span>
            </div>
            <h2 className="section-title">Empowering You With Skin Health Knowledge</h2>
            <p className="section-subtitle">
              Early detection begins with personal awareness. Explore our medically verified guides and interactive learning tools.
            </p>
          </div>

          <div className="learn-cards-grid">
            {/* Card 1: Disease Library */}
            <Link to="/learn#disease-library" className="learn-card">
              <div className="learn-card-top">
                <div className="learn-card-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  </svg>
                </div>
                <span className="learn-card-badge">7 Conditions</span>
              </div>
              <h3 className="learn-card-title">Disease Library</h3>
              <p className="learn-card-desc">
                In-depth overviews of Melanoma, Basal Cell Carcinoma, Actinic Keratosis, Nevus, and other clinical conditions.
              </p>
              <div className="learn-card-highlight">
                <span>Explore Guide</span>
              </div>
            </Link>

            {/* Card 2: ABCDE Melanoma Guide */}
            <Link to="/learn#abcde-guide" className="learn-card">
              <div className="learn-card-top">
                <div className="learn-card-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <span className="learn-card-badge">Clinical Rule</span>
              </div>
              <h3 className="learn-card-title">ABCDE Melanoma Guide</h3>
              <p className="learn-card-desc">
                Understand the 5 critical clinical warning signs: Asymmetry, Border variation, Color, Diameter, and Evolving shape.
              </p>
              <div className="learn-card-highlight">
                <span>Explore Guide</span>
              </div>
            </Link>

            {/* Card 3: Clinical Photography */}
            <Link to="/learn#clinical-photography" className="learn-card">
              <div className="learn-card-top">
                <div className="learn-card-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </div>
                <span className="learn-card-badge">Best Practices</span>
              </div>
              <h3 className="learn-card-title">Clinical Photography</h3>
              <p className="learn-card-desc">
                Learn best practices for lighting, camera focus, lens distance, and avoiding glare or motion blur during capture.
              </p>
              <div className="learn-card-highlight">
                <span>Explore Guide</span>
              </div>
            </Link>

            {/* Card 4: UV & Sun Protection */}
            <Link to="/learn#uv-sun-protection" className="learn-card">
              <div className="learn-card-top">
                <div className="learn-card-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="5" />
                    <line x1="12" y1="1" x2="12" y2="3" />
                    <line x1="12" y1="21" x2="12" y2="23" />
                    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                    <line x1="1" y1="12" x2="3" y2="12" />
                    <line x1="21" y1="12" x2="23" y2="12" />
                  </svg>
                </div>
                <span className="learn-card-badge">Prevention</span>
              </div>
              <h3 className="learn-card-title">UV & Sun Protection</h3>
              <p className="learn-card-desc">
                Evidence-based habits: broad-spectrum SPF 30+, UV index awareness, protective clothing, and regular self-examinations.
              </p>
              <div className="learn-card-highlight">
                <span>Explore Guide</span>
              </div>
            </Link>

            {/* Card 5: Interactive Health Quiz */}
            <Link to="/learn#health-quiz" className="learn-card">
              <div className="learn-card-top">
                <div className="learn-card-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polygon points="12 8 8 12 12 16 12 8" />
                  </svg>
                </div>
                <span className="learn-card-badge">Self Check</span>
              </div>
              <h3 className="learn-card-title">Interactive Health Quiz</h3>
              <p className="learn-card-desc">
                Test your understanding of skin lesion indicators, melanoma warning signs, and proper camera acquisition techniques.
              </p>
              <div className="learn-card-highlight">
                <span>Explore Guide</span>
              </div>
            </Link>

            {/* Card 6: When to See a Doctor */}
            <Link to="/learn#when-to-see-doctor" className="learn-card">
              <div className="learn-card-top">
                <div className="learn-card-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="8.5" cy="7" r="4" />
                    <line x1="20" y1="8" x2="20" y2="14" />
                    <line x1="23" y1="11" x2="17" y2="11" />
                  </svg>
                </div>
                <span className="learn-card-badge">Guidance</span>
              </div>
              <h3 className="learn-card-title">When to See a Doctor</h3>
              <p className="learn-card-desc">
                Clear clinical criteria on when urgent dermatologist consultation is needed: bleeding, pain, rapid enlargement, or ulceration.
              </p>
              <div className="learn-card-highlight">
                <span>Explore Guide</span>
              </div>
            </Link>
          </div>

          <div className="learn-cta-banner">
            <h3 className="learn-cta-title">Explore the Complete DermAI Learn Hub</h3>
            <p className="learn-cta-desc">
              Access educational guides, clinical diagrams, and interactive self-assessment quizzes reviewed for patient health education.
            </p>
            <Link to="/learn" className="btn-saas-primary">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
              <span>Explore Skin Health Guides</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Section 6: Trust, Safety & Clinical Governance (#about)
          ==================================================================== */}
      <section id="about" className="landing-section">
        <div className="landing-container">
          <div className="section-header">
            <div className="section-eyebrow">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span>Safety & Clinical Governance</span>
            </div>
            <h2 className="section-title">Medical-First Design Principles</h2>
            <p className="section-subtitle">
              How DermAI balances cutting-edge deep learning with conservative clinical ethics and patient protection.
            </p>
          </div>

          <div className="trust-grid">
            {/* Card 1 */}
            <div className="trust-card">
              <div className="trust-card-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </div>
              <div className="trust-card-body">
                <h3>Decision Support, Not Diagnosis</h3>
                <p>
                  DermAI is explicitly built as a preliminary screening and decision-support instrument. It does not replace clinical histopathology, dermatoscopy, biopsy, or professional medical evaluation.
                </p>
              </div>
            </div>

            {/* Card 2 */}
            <div className="trust-card">
              <div className="trust-card-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              </div>
              <div className="trust-card-body">
                <h3>Calibrated Confidence Statistics</h3>
                <p>
                  Confidence percentages represent algorithmic similarity to biopsy-verified training patterns in research datasets, never clinical certainty or individual prognosis.
                </p>
              </div>
            </div>

            {/* Card 3 */}
            <div className="trust-card">
              <div className="trust-card-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 14 14" />
                </svg>
              </div>
              <div className="trust-card-body">
                <h3>Zero Fabricated Claims</h3>
                <p>
                  Every quality check and prediction score originates from executed mathematical routines (OpenCV Laplacian blur, MobileNetV3 logits, Grad-CAM backprop). No simulated or hallucinated numbers.
                </p>
              </div>
            </div>

            {/* Card 4 */}
            <div className="trust-card">
              <div className="trust-card-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <div className="trust-card-body">
                <h3>Data Privacy & User Isolation</h3>
                <p>
                  Each patient case, image upload, and generated report is stored in strictly isolated user accounts with salted password hashing and secure token-based authentication.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Section 7: Final Call to Action
          ==================================================================== */}
      <section className="final-cta-section">
        <div className="landing-container">
          <div className="final-cta-container">
            <div className="final-cta-eyebrow">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Take Control of Your Skin Health</span>
            </div>
            <h2 className="final-cta-title">Take the First Step Towards Better Skin Awareness.</h2>
            <p className="final-cta-desc">
              Experience fast, transparent, and medically informed skin lesion analysis powered by calibrated deep learning.
            </p>
            <div className="final-cta-buttons">
              <Link to="/register" className="btn-cta-white">
                Get Started
              </Link>
              <Link to="/login" className="btn-cta-ghost">
                Sign In to Account
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Section 8: Canonical Professional SaaS Footer
          ==================================================================== */}
      <Footer />
    </div>
  );
}
