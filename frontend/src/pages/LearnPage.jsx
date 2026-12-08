import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import SkinHealthQuiz from "../components/SkinHealthQuiz.jsx";
import Footer from "../components/Footer.jsx";
import "./LearnPage.css";

const TOC_NAV_ITEMS = [
  {
    id: "disease-library",
    title: "Disease Library",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      </svg>
    ),
  },
  {
    id: "abcde-guide",
    title: "ABCDE Melanoma Guide",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    id: "clinical-photography",
    title: "Clinical Photography",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
        <circle cx="12" cy="13" r="4" />
      </svg>
    ),
  },
  {
    id: "uv-sun-protection",
    title: "UV & Sun Protection",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="5" />
        <line x1="12" y1="1" x2="12" y2="3" />
        <line x1="12" y1="21" x2="12" y2="23" />
        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
        <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
        <line x1="1" y1="12" x2="3" y2="12" />
        <line x1="21" y1="12" x2="23" y2="12" />
      </svg>
    ),
  },
  {
    id: "health-quiz",
    title: "Interactive Health Quiz",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <circle cx="12" cy="10" r="1" />
        <line x1="12" y1="13" x2="12.01" y2="13" />
      </svg>
    ),
  },
  {
    id: "when-to-see-doctor",
    title: "When to See a Doctor",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
        <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
        <circle cx="20" cy="10" r="2" />
      </svg>
    ),
  },
];

export default function LearnPage() {
  const location = useLocation();

  // Active section for TOC highlight
  const [activeNavId, setActiveNavId] = useState("disease-library");

  // Show live quiz widget in Section 05
  const [quizLiveMode, setQuizLiveMode] = useState(false);

  // Scroll to anchor on hash change or mount
  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace("#", "");
      setActiveNavId(targetId);
      const elem = document.getElementById(targetId);
      if (elem) {
        elem.scrollIntoView({ behavior: "smooth" });
      }
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [location.hash]);

  function scrollToSection(e, targetId) {
    e.preventDefault();
    setActiveNavId(targetId);
    const elem = document.getElementById(targetId);
    if (elem) {
      elem.scrollIntoView({ behavior: "smooth" });
      window.history.pushState(null, "", `#${targetId}`);
    }
  }

  function handleStartQuiz() {
    setQuizLiveMode(true);
    setTimeout(() => {
      const el = document.getElementById("health-quiz");
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
      }
    }, 50);
  }

  return (
    <div className="learn-page-root">
      <div className="learn-main-container">
        {/* ====================================================================
            1. Hero Section: Learn About Your Skin
            ==================================================================== */}
        <section className="learn-hero-banner">
          <div className="learn-hero-text-wrap">
            <div className="learn-hero-badge">Learn Hub</div>
            <h1 className="learn-hero-heading">Learn About Your Skin</h1>
            <p className="learn-hero-subheading">
              Explore skin conditions, understand early warning signs, and discover evidence-based ways to protect and monitor your skin.
            </p>
          </div>

          <div className="learn-hero-image-wrap">
            <img
              src="/learn/hero-scan.jpg"
              alt="Clinical Skin Lesion Examination and Magnification"
              className="learn-hero-img"
            />
          </div>
        </section>

        {/* ====================================================================
            2. Quick Navigation Bar (6 TOC Cards)
            ==================================================================== */}
        <nav className="learn-nav-grid" aria-label="Learn Modules Navigation">
          {TOC_NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(e) => scrollToSection(e, item.id)}
              className={`learn-nav-card ${activeNavId === item.id ? "active" : ""}`}
            >
              <div className="learn-nav-card-icon">{item.icon}</div>
              <div className="learn-nav-card-title">
                <span>{item.title}</span>
              </div>
            </a>
          ))}
        </nav>

        {/* ====================================================================
            Section 01: Disease Library (#disease-library)
            ==================================================================== */}
        <section id="disease-library" className="learn-guide-card">
          <div className="guide-left-col">
            <div className="guide-header-row">
              <span className="guide-num-badge">01</span>
              <h2 className="guide-title">Disease Library</h2>
            </div>
            <p className="guide-desc">
              DermAI evaluates dermoscopic and clinical images across seven biopsy-validated diagnostic classes:
            </p>

            <div className="guide-items-grid">
              <div className="guide-item-row">
                <span className="guide-item-bullet" />
                <span><strong>Melanoma</strong> (MEL)</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-bullet" />
                <span><strong>Benign Keratosis</strong> (BKL)</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-bullet" />
                <span><strong>Melanocytic Nevus</strong> (NV)</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-bullet" />
                <span><strong>Dermatofibroma</strong> (DF)</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-bullet" />
                <span><strong>Basal Cell Carcinoma</strong> (BCC)</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-bullet" />
                <span><strong>Vascular Lesion</strong> (VASC)</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-bullet" />
                <span><strong>Actinic Keratosis</strong> (AKIEC)</span>
              </div>
            </div>

            {/* Concise In-Card Clinical Guidance */}
            <div className="card-inline-info-box">
              <div className="info-badge-row">
                <span className="info-pill-badge malignant">Malignant: Melanoma, BCC</span>
                <span className="info-pill-badge premalignant">Pre-Cancerous: AKIEC</span>
                <span className="info-pill-badge benign">Benign: Nevus, BKL, DF, VASC</span>
              </div>
              <p className="info-box-text">
                Deep learning models differentiate high-risk malignant lesions from harmless benign growths. Always seek professional dermatological evaluation for any spot that changes rapidly or exhibits irregular margins.
              </p>
            </div>
          </div>

          <div className="guide-right-col">
            <img
              src="/learn/card1-diseases.jpg"
              alt="Supported Disease Library Lesion Samples: Melanoma, Basal Cell Carcinoma, Benign Keratosis, Vascular Lesion"
              className="guide-graphic-preview"
            />
          </div>
        </section>

        {/* ====================================================================
            Section 02: ABCDE Melanoma Guide (#abcde-guide)
            ==================================================================== */}
        <section id="abcde-guide" className="learn-guide-card">
          <div className="guide-left-col">
            <div className="guide-header-row">
              <span className="guide-num-badge">02</span>
              <h2 className="guide-title">ABCDE Melanoma Guide</h2>
            </div>
            <p className="guide-desc">
              The ABCDE criteria is the standard clinical mnemonic for recognizing suspicious mole characteristics:
            </p>

            {/* Concise ABCDE List with Direct Definitions in the Card */}
            <div className="abcde-inline-list">
              <div className="abcde-inline-item">
                <span className="guide-item-letter">A</span>
                <div>
                  <strong>Asymmetry</strong>: One half does not match the other half in shape or contour.
                </div>
              </div>
              <div className="abcde-inline-item">
                <span className="guide-item-letter">B</span>
                <div>
                  <strong>Border</strong>: Edges are irregular, ragged, notched, or poorly defined.
                </div>
              </div>
              <div className="abcde-inline-item">
                <span className="guide-item-letter">C</span>
                <div>
                  <strong>Color</strong>: Non-uniform shades of tan, brown, black, red, white, or blue.
                </div>
              </div>
              <div className="abcde-inline-item">
                <span className="guide-item-letter">D</span>
                <div>
                  <strong>Diameter</strong>: Lesion is larger than 6 mm (approx. pencil eraser size).
                </div>
              </div>
              <div className="abcde-inline-item">
                <span className="guide-item-letter">E</span>
                <div>
                  <strong>Evolving</strong>: Changing in size, shape, color, elevation, or new itching/bleeding.
                </div>
              </div>
            </div>

            {/* Clinical Takeaway Box */}
            <div className="card-inline-info-box">
              <p className="info-box-text">
                <strong>Critical Rule:</strong> The <em>Evolving</em> criterion is the most critical early warning indicator. Any mole that changes over time should be examined promptly by a dermatologist.
              </p>
            </div>
          </div>

          <div className="guide-right-col">
            <img
              src="/learn/card2-abcde.jpg"
              alt="ABCDE Melanoma Visual Comparison with Letters A through E"
              className="guide-graphic-preview"
            />
          </div>
        </section>

        {/* ====================================================================
            Section 03: Clinical Photography (#clinical-photography)
            ==================================================================== */}
        <section id="clinical-photography" className="learn-guide-card">
          <div className="guide-left-col">
            <div className="guide-header-row">
              <span className="guide-num-badge">03</span>
              <h2 className="guide-title">Clinical Photography</h2>
            </div>
            <p className="guide-desc">
              Follow these simple guidelines to capture high-clarity photos for optimal AI analysis:
            </p>

            <div className="guide-items-grid">
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Use bright, diffuse lighting</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Avoid shadows across the lesion</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Keep camera steady to prevent blur</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Photograph at close range (10–15 cm)</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Ensure sharp optical focus</span>
              </div>
            </div>
          </div>

          <div className="guide-right-col">
            <img
              src="/learn/card3-photography.jpg"
              alt="Clinical Photography Good vs Poor Quality Comparison"
              className="guide-graphic-preview"
            />
          </div>
        </section>

        {/* ====================================================================
            Section 04: UV & Sun Protection (#uv-sun-protection)
            ==================================================================== */}
        <section id="uv-sun-protection" className="learn-guide-card">
          <div className="guide-left-col">
            <div className="guide-header-row">
              <span className="guide-num-badge">04</span>
              <h2 className="guide-title">UV & Sun Protection</h2>
            </div>
            <p className="guide-desc">
              Over 85% of skin cancers are linked to excess UV exposure. Follow daily protection habits:
            </p>

            <div className="guide-items-grid">
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Apply broad-spectrum SPF 30+ or 50+</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Reapply every 2 hours outdoors</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Wear UV-protective clothing and hats</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Check daily local UV index levels</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Seek shade during peak hours (10 AM–4 PM)</span>
              </div>
            </div>
          </div>

          <div className="guide-right-col">
            <img
              src="/learn/card4-sun.jpg"
              alt="Sun Protection SPF 50+ on Beach"
              className="guide-graphic-preview"
            />
          </div>
        </section>

        {/* ====================================================================
            Section 05: Interactive Health Quiz (#health-quiz)
            ==================================================================== */}
        <section id="health-quiz" className={`learn-guide-card ${quizLiveMode ? "quiz-active-mode" : ""}`}>
          {!quizLiveMode ? (
            <>
              <div className="guide-left-col">
                <div className="guide-header-row">
                  <span className="guide-num-badge">05</span>
                  <h2 className="guide-title">Interactive Health Quiz</h2>
                </div>
                <p className="guide-desc">
                  Test your understanding of skin cancer signs, clinical capture guidelines, and sun safety:
                </p>

                <div className="guide-items-grid">
                  <div className="guide-item-row">
                    <span className="guide-item-check">✓</span>
                    <span>Multiple choice questions</span>
                  </div>
                  <div className="guide-item-row">
                    <span className="guide-item-check">✓</span>
                    <span>Instant rationale explanations</span>
                  </div>
                  <div className="guide-item-row">
                    <span className="guide-item-check">✓</span>
                    <span>Track your accuracy and progress</span>
                  </div>
                  <div className="guide-item-row">
                    <span className="guide-item-check">✓</span>
                    <span>Retake anytime to build confidence</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-guide-action"
                  onClick={handleStartQuiz}
                >
                  <span>Start Quiz</span>
                </button>
              </div>

              <div className="guide-right-col">
                <img
                  src="/learn/card5-quiz.jpg"
                  alt="Interactive Skin Health Quiz Preview"
                  className="guide-graphic-preview"
                  style={{ cursor: "pointer" }}
                  onClick={handleStartQuiz}
                  title="Click to start interactive quiz"
                />
              </div>
            </>
          ) : (
            <div className="quiz-full-width-container">
              <SkinHealthQuiz
                embedded={true}
                onClose={() => setQuizLiveMode(false)}
                onBrowseGuides={() => {
                  const el = document.getElementById("disease-library");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                }}
              />
            </div>
          )}
        </section>

        {/* ====================================================================
            Section 06: When to See a Doctor (#when-to-see-doctor)
            ==================================================================== */}
        <section id="when-to-see-doctor" className="learn-guide-card">
          <div className="guide-left-col">
            <div className="guide-header-row">
              <span className="guide-num-badge">06</span>
              <h2 className="guide-title">When to See a Doctor</h2>
            </div>
            <p className="guide-desc">
              DermAI is an educational screening aid. Consult a board-certified dermatologist if you observe:
            </p>

            <div className="guide-items-grid">
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Changing moles, spots, or marks</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Unusual growths appearing after age 30</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Lesions that bleed, itch, or ooze</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>Non-healing sores lasting &gt; 4 weeks</span>
              </div>
              <div className="guide-item-row">
                <span className="guide-item-check">✓</span>
                <span>New spots that look noticeably different</span>
              </div>
            </div>
          </div>

          <div className="guide-right-col">
            <img
              src="/learn/card6-doctor.jpg"
              alt="When to See a Doctor Advice and Consultation Checklist"
              className="guide-graphic-preview"
            />
          </div>
        </section>

        {/* ====================================================================
            7. CTA Banner: Take the Next Step Towards Better Skin Awareness
            ==================================================================== */}
        <section className="learn-cta-banner-card">
          <div className="learn-cta-left">
            <img src="/dermai-logo.png" alt="DermAI" className="learn-cta-logo-flower" />
            <div>
              <h3 className="learn-cta-title">Take the Next Step Towards Better Skin Awareness</h3>
              <p className="learn-cta-sub">Explore DermAI's powerful tools and educational resources.</p>
            </div>
          </div>
          <Link to="/scan" className="btn-cta-scan">
            <span>Start Skin Analysis</span>
          </Link>
        </section>
      </div>

      {/* ====================================================================
          8. Canonical Home Page SaaS Footer
          ==================================================================== */}
      <Footer />
    </div>
  );
}
