import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

/**
 * Reusable DermAI SaaS Footer
 * 
 * Provides the canonical 5-column healthcare SaaS footer, medical disclaimer,
 * copyright bar, and smooth navigation handlers across all pages.
 *
 * @param {boolean} showQuickStrip - Whether to render the horizontal quick-nav bar above the columns
 */
export default function Footer({ showQuickStrip = false }) {
  const location = useLocation();
  const navigate = useNavigate();

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleNav(e, anchorId) {
    e.preventDefault();
    const isHome = location.pathname === "/" || location.pathname === "/landing";
    if (isHome) {
      const el = document.getElementById(anchorId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
        window.history.pushState(null, "", `#${anchorId}`);
      }
    } else {
      navigate(`/#${anchorId}`);
      setTimeout(() => {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth" });
        }
      }, 100);
    }
  }

  function handleLearnNav(e, anchorId) {
    e.preventDefault();
    const isLearn = location.pathname === "/learn";
    if (isLearn) {
      const el = document.getElementById(anchorId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
        window.history.pushState(null, "", `#${anchorId}`);
      }
    } else {
      navigate(`/learn#${anchorId}`);
      setTimeout(() => {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth" });
        }
      }, 100);
    }
  }

  return (
    <footer className="saas-footer" id="saas-footer">
      <div className="landing-container">
        {/* Optional Secondary Quick-Nav Bar */}
        {showQuickStrip && (
          <div className="learn-quick-footer-strip">
            <div className="footer-nav-links-row">
              <a href="/#about" onClick={(e) => handleNav(e, "about")} className="footer-nav-link-item">About</a>
              <a href="/#how-it-works" onClick={(e) => handleNav(e, "how-it-works")} className="footer-nav-link-item">How It Works</a>
              <Link to="/learn" className="footer-nav-link-item">Learn Hub</Link>
              <a href="/#about" onClick={(e) => handleNav(e, "about")} className="footer-nav-link-item">Privacy Policy</a>
              <a href="/#about" onClick={(e) => handleNav(e, "about")} className="footer-nav-link-item">Terms</a>
              <a href="/#about" onClick={(e) => handleNav(e, "about")} className="footer-nav-link-item">Medical Disclaimer</a>
            </div>

            <button
              type="button"
              className="footer-back-to-top-link"
              onClick={scrollToTop}
              title="Scroll back to top"
            >
              <span>Back to Top</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="5 12 12 5 19 12" />
              </svg>
            </button>
          </div>
        )}

        {/* Primary 5-Column Grid */}
        <div className="footer-top-grid">
          {/* Col 1: Brand & Description */}
          <div className="footer-brand-col">
            <Link
              to="/#home"
              onClick={(e) => handleNav(e, "home")}
              className="footer-brand-logo-link"
              style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem", textDecoration: "none", marginBottom: "1rem" }}
            >
              <img src="/dermai-logo.png" alt="DermAI Logo" className="footer-brand-logo" style={{ height: "38px", filter: "brightness(0) invert(1)" }} />
              <span style={{ fontSize: "1.35rem", fontWeight: 800, color: "#FFFFFF", letterSpacing: "-0.02em" }}>DermAI</span>
            </Link>
            <p className="footer-brand-tagline">
              AI-assisted preliminary dermatology screening and decision support platform powered by deep learning and visual explainability.
            </p>
          </div>

          {/* Col 2: Product */}
          <div>
            <div className="footer-col-title">Product</div>
            <ul className="footer-links-list">
              <li>
                <a href="/#how-it-works" onClick={(e) => handleNav(e, "how-it-works")} className="footer-link">
                  How It Works
                </a>
              </li>
              <li>
                <a href="/#features" onClick={(e) => handleNav(e, "features")} className="footer-link">
                  Features
                </a>
              </li>
              <li>
                <Link to="/scan" className="footer-link">
                  Smart Scanner
                </Link>
              </li>
              <li>
                <Link to="/history" className="footer-link">
                  Scan History
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Education */}
          <div>
            <div className="footer-col-title">Education</div>
            <ul className="footer-links-list">
              <li>
                <a href="/learn#disease-library" onClick={(e) => handleLearnNav(e, "disease-library")} className="footer-link">
                  Disease Library
                </a>
              </li>
              <li>
                <a href="/learn#abcde-guide" onClick={(e) => handleLearnNav(e, "abcde-guide")} className="footer-link">
                  ABCDE Guide
                </a>
              </li>
              <li>
                <a href="/learn#clinical-photography" onClick={(e) => handleLearnNav(e, "clinical-photography")} className="footer-link">
                  Photography Tips
                </a>
              </li>
              <li>
                <a href="/learn#health-quiz" onClick={(e) => handleLearnNav(e, "health-quiz")} className="footer-link">
                  Skin Health Quiz
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4: Governance */}
          <div>
            <div className="footer-col-title">Governance</div>
            <ul className="footer-links-list">
              <li>
                <a href="/#about" onClick={(e) => handleNav(e, "about")} className="footer-link">
                  About DermAI
                </a>
              </li>
              <li>
                <a href="/#about" onClick={(e) => handleNav(e, "about")} className="footer-link">
                  Clinical Safety
                </a>
              </li>
              <li>
                <a href="/#about" onClick={(e) => handleNav(e, "about")} className="footer-link">
                  Model Transparency
                </a>
              </li>
              <li>
                <a href="/#about" onClick={(e) => handleNav(e, "about")} className="footer-link">
                  Privacy Policy
                </a>
              </li>
            </ul>
          </div>

          {/* Col 5: Account */}
          <div>
            <div className="footer-col-title">Account</div>
            <ul className="footer-links-list">
              <li>
                <Link to="/login" className="footer-link">
                  Log In
                </Link>
              </li>
              <li>
                <Link to="/register" className="footer-link">
                  Register
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="footer-link">
                  User Dashboard
                </Link>
              </li>
              <li>
                <Link to="/profile" className="footer-link">
                  Profile Settings
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Medical Disclaimer Banner in Footer */}
        <div className="footer-disclaimer-box">
          <strong>Medical Notice:</strong> DermAI is an artificial intelligence-assisted educational and preliminary screening software application. It does not provide medical diagnoses, treatment prescriptions, or definitive disease classifications. All users must seek evaluation from a licensed dermatologist or medical physician for any concerning skin lesion or bodily symptom.
        </div>

        {/* Bottom Copyright & Tech Stack Strip */}
        <div className="footer-bottom-bar">
          <span>&copy; {new Date().getFullYear()} DermAI Healthcare Technologies. All rights reserved.</span>
          <div style={{ display: "flex", alignItems: "center", gap: "1.5rem" }}>
            <span>PAD-UFES-20 Clinical Deep Learning Architecture</span>
            <button
              type="button"
              onClick={scrollToTop}
              style={{
                background: "transparent",
                border: "none",
                color: "#94A3B8",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
                fontSize: "0.8rem",
                fontWeight: 600,
                padding: 0,
                transition: "color 0.2s"
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = "#FFFFFF")}
              onMouseLeave={(e) => (e.currentTarget.style.color = "#94A3B8")}
              title="Scroll to top of page"
            >
              <span>Back to Top</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="5 12 12 5 19 12" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
