import { useState, useRef, useEffect } from "react";
import { Link, NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import UserAvatar from "./UserAvatar.jsx";

export default function Layout() {
  const { status, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const signedIn = status === "authenticated";
  const isFullBleedPage =
    location.pathname === "/" ||
    location.pathname === "/landing" ||
    location.pathname === "/learn" ||
    location.pathname === "/dashboard" ||
    location.pathname === "/profile";

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [avatarData, setAvatarData] = useState({ avatarType: "unisex", customAvatarUrl: null, fullName: "" });

  const userMenuRef = useRef(null);

  // Active navigation tracking for clean SaaS state highlights
  const isHomeActive =
    (location.pathname === "/" || location.pathname === "/landing") &&
    (!location.hash || location.hash === "#home");
  const isHowItWorksActive =
    (location.pathname === "/" || location.pathname === "/landing") &&
    location.hash === "#how-it-works";
  const isFeaturesActive =
    (location.pathname === "/" || location.pathname === "/landing") &&
    location.hash === "#features";
  const isLearnActive = location.pathname === "/learn";
  const isDashboardActive = location.pathname === "/dashboard" || location.pathname === "/profile";
  const isScanActive = location.pathname === "/scan";

  // Close modals/drawers on Escape key
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        setUserMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Prevent background scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  // Sync avatar and profile name from localStorage
  useEffect(() => {
    function loadProfile() {
      if (!user?.user_id) return;
      const defaultAvatar = user?.role === "clinician" ? "doctor" : "unisex";
      try {
        const raw = localStorage.getItem(`dermai_profile_${user.user_id}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          setAvatarData({
            avatarType: parsed.avatarType || defaultAvatar,
            customAvatarUrl: parsed.customAvatarUrl || null,
            fullName: parsed.fullName || "",
          });
          return;
        }
      } catch {
        // Fallback
      }
      setAvatarData({
        avatarType: defaultAvatar,
        customAvatarUrl: null,
        fullName: "",
      });
    }

    loadProfile();
    window.addEventListener("dermai_profile_updated", loadProfile);
    return () => window.removeEventListener("dermai_profile_updated", loadProfile);
  }, [user?.user_id, user?.role]);

  // Close profile dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  function handleNavAnchor(e, sectionId) {
    if (location.pathname === "/" || location.pathname === "/landing") {
      e.preventDefault();
      const elem = document.getElementById(sectionId);
      if (elem) {
        elem.scrollIntoView({ behavior: "smooth" });
        window.history.pushState(null, "", `#${sectionId}`);
      }
    } else {
      navigate(`/#${sectionId}`);
    }
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
  }

  const userDisplayName = user?.email ? user.email.split("@")[0] : "Shivani";

  return (
    <div className="app">
      <header className="topbar">
        {/* Brand Logo + DermAI Name */}
        <Link to="/" className="brand" title="DermAI">
          <img src="/dermai-logo.png" alt="DermAI" className="brand-logo-img" />
          <span className="brand-name-text">DermAI</span>
        </Link>

        {/* Desktop Navigation Links (Requirement 1: User Dashboard, Home, How It Works, Features, Learn) */}
        <nav className="main-nav">
          {signedIn && (
            <NavLink
              to="/dashboard"
              className={({ isActive }) => `nav-link-anchor ${isActive || isDashboardActive ? "active" : ""}`}
            >
              User Dashboard
            </NavLink>
          )}
          {signedIn && (user?.role === "clinician" || user?.role === "admin") && (
            <NavLink
              to="/clinician"
              className={({ isActive }) => `nav-link-anchor ${isActive ? "active" : ""}`}
            >
              Doctor Queue
            </NavLink>
          )}
          {signedIn && user?.role === "admin" && (
            <NavLink
              to="/admin"
              className={({ isActive }) => `nav-link-anchor ${isActive ? "active" : ""}`}
            >
              Admin Panel
            </NavLink>
          )}
          <button
            type="button"
            className={`nav-link-anchor ${isHomeActive ? "active" : ""}`}
            onClick={(e) => handleNavAnchor(e, "home")}
          >
            Home
          </button>
          <button
            type="button"
            className={`nav-link-anchor ${isHowItWorksActive ? "active" : ""}`}
            onClick={(e) => handleNavAnchor(e, "how-it-works")}
          >
            How It Works
          </button>
          <button
            type="button"
            className={`nav-link-anchor ${isFeaturesActive ? "active" : ""}`}
            onClick={(e) => handleNavAnchor(e, "features")}
          >
            Features
          </button>
          <NavLink
            to="/learn"
            className={({ isActive }) => `nav-link-anchor ${isActive || isLearnActive ? "active" : ""}`}
          >
            Learn
          </NavLink>
        </nav>

        <div className="spacer" />

        <div className="topbar-actions">
          {/* Prominent Purple Scan Button (Requirement 2) */}
          <Link
            to="/scan"
            className={`nav-scan-cta-btn ${isScanActive ? "active" : ""}`}
            title="Start Skin Analysis"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span>Scan</span>
          </Link>

          {/* Unauthenticated CTAs: Login & Get Started */}
          {!signedIn && (
            <div className="topbar-auth-group">
              <Link to="/login" className="btn-nav-login">
                Login
              </Link>
              <Link to="/register" className="btn-nav-cta">
                Get Started
              </Link>
            </div>
          )}

          {/* Authenticated: Profile Avatar Button with Dropdown (Requirement 3: Scan History, Saved Reports, Profile, About DermAI, Logout) */}
          {signedIn && (
            <div className="user-menu-wrapper" ref={userMenuRef}>
              <button
                type="button"
                className="user-profile-trigger"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                aria-expanded={userMenuOpen}
                aria-haspopup="true"
                title="Account Menu"
              >
                <UserAvatar
                  avatarUrl={avatarData.customAvatarUrl}
                  avatarType={avatarData.avatarType}
                  role={user?.role}
                  size="sm"
                />
              </button>

              {userMenuOpen && (
                <div className="user-dropdown-menu">
                  <div className="user-dropdown-header">
                    <UserAvatar
                      avatarUrl={avatarData.customAvatarUrl}
                      avatarType={avatarData.avatarType}
                      role={user?.role}
                      size="sm"
                    />
                    <div className="dropdown-user-info">
                      <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                        <span className="dropdown-user-fullname">{avatarData.fullName || userDisplayName}</span>
                        <span
                          style={{
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                            padding: "0.15rem 0.45rem",
                            borderRadius: "9999px",
                            background: user?.role === "admin" ? "#FEE2E2" : user?.role === "clinician" ? "#E0E7FF" : "#F3E8FF",
                            color: user?.role === "admin" ? "#991B1B" : user?.role === "clinician" ? "#3730A3" : "#6B21A8",
                          }}
                        >
                          {user?.role || "patient"}
                        </span>
                      </div>
                      <span className="dropdown-user-email">{user?.email}</span>
                    </div>
                  </div>

                  {/* Doctor Portal Link (Clinician & Admin) */}
                  {(user?.role === "clinician" || user?.role === "admin") && (
                    <Link
                      to="/clinician"
                      className="user-dropdown-item"
                      style={{ background: "#F5F3FF", color: "#5B21B6", fontWeight: 600 }}
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      </svg>
                      <span>Doctor Portal</span>
                    </Link>
                  )}

                  {/* Admin Portal Link (Admin) */}
                  {user?.role === "admin" && (
                    <Link
                      to="/admin"
                      className="user-dropdown-item"
                      style={{ background: "#FEF2F2", color: "#991B1B", fontWeight: 600 }}
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                      </svg>
                      <span>Admin Panel</span>
                    </Link>
                  )}

                  {/* 1. Scan History */}
                  <Link
                    to="/history"
                    className="user-dropdown-item"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    <span>Scan History</span>
                  </Link>

                  {/* 2. Saved Reports */}
                  <Link
                    to="/dashboard?tab=reports"
                    className="user-dropdown-item"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                      <polyline points="10 9 9 9 8 9" />
                    </svg>
                    <span>Saved Reports</span>
                  </Link>

                  {/* 3. Profile */}
                  <Link
                    to="/profile"
                    className="user-dropdown-item"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    <span>Profile</span>
                  </Link>

                  {/* 4. About DermAI (Dedicated platform about page) */}
                  <Link
                    to="/dashboard?tab=about"
                    className="user-dropdown-item"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="16" x2="12" y2="12" />
                      <line x1="12" y1="8" x2="12.01" y2="8" />
                    </svg>
                    <span>About DermAI</span>
                  </Link>

                  <div className="user-dropdown-divider" />

                  {/* 5. Red Highlighted Logout Button */}
                  <button
                    type="button"
                    className="user-dropdown-item logout-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      handleLogout();
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mobile Hamburger Toggle Button */}
          <button
            type="button"
            className={`hamburger-btn ${mobileMenuOpen ? "open" : ""}`}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle mobile menu"
            aria-expanded={mobileMenuOpen}
          >
            <span className="hamburger-line line-1" />
            <span className="hamburger-line line-2" />
            <span className="hamburger-line line-3" />
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer & Backdrop */}
      {mobileMenuOpen && (
        <div
          className="mobile-nav-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          role="presentation"
        />
      )}

      <div className={`mobile-nav-drawer ${mobileMenuOpen ? "open" : ""}`}>
        <div className="mobile-nav-header">
          <Link to="/" className="brand" onClick={() => setMobileMenuOpen(false)}>
            <img src="/dermai-logo.png" alt="DermAI" className="brand-logo-img" />
            <span className="brand-name-text">DermAI</span>
          </Link>
          <button
            type="button"
            className="mobile-nav-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
          >
            ✕
          </button>
        </div>

        {/* User Info Box (only shown when authenticated) */}
        {signedIn && user && (
          <div className="mobile-user-card">
            <UserAvatar
              avatarUrl={avatarData.customAvatarUrl}
              avatarType={avatarData.avatarType}
              role={user?.role}
              size="md"
            />
            <div className="mobile-user-details">
              <div className="mobile-user-name">{avatarData.fullName || userDisplayName}</div>
              <div className="mobile-user-email">{user.email}</div>
            </div>
          </div>
        )}

        {/* Navigation Links: User Dashboard, Home, How It Works, Features, Learn */}
        <div className="mobile-nav-links">
          {signedIn && (
            <NavLink
              to="/dashboard"
              end
              className="mobile-nav-link"
              onClick={() => setMobileMenuOpen(false)}
            >
              <span className="mobile-nav-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                </svg>
              </span>
              <span>User Dashboard</span>
            </NavLink>
          )}

          {signedIn && (user?.role === "clinician" || user?.role === "admin") && (
            <NavLink
              to="/clinician"
              className="mobile-nav-link"
              onClick={() => setMobileMenuOpen(false)}
            >
              <span className="mobile-nav-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </span>
              <span>Doctor Queue</span>
            </NavLink>
          )}

          {signedIn && user?.role === "admin" && (
            <NavLink
              to="/admin"
              className="mobile-nav-link"
              onClick={() => setMobileMenuOpen(false)}
            >
              <span className="mobile-nav-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </span>
              <span>Admin Panel</span>
            </NavLink>
          )}

          <a
            href="/#home"
            className="mobile-nav-link"
            onClick={(e) => handleNavAnchor(e, "home")}
          >
            <span className="mobile-nav-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
            </span>
            <span>Home</span>
          </a>

          <a
            href="/#how-it-works"
            className="mobile-nav-link"
            onClick={(e) => handleNavAnchor(e, "how-it-works")}
          >
            <span className="mobile-nav-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
            <span>How It Works</span>
          </a>

          <a
            href="/#features"
            className="mobile-nav-link"
            onClick={(e) => handleNavAnchor(e, "features")}
          >
            <span className="mobile-nav-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </span>
            <span>Features</span>
          </a>

          <NavLink
            to="/learn"
            className="mobile-nav-link"
            onClick={() => setMobileMenuOpen(false)}
          >
            <span className="mobile-nav-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
            </span>
            <span>Learn</span>
          </NavLink>

          {/* Account & Quick Action Section in Mobile Menu */}
          {signedIn ? (
            <div className="mobile-account-section">
              <div className="mobile-section-divider" />
              <div className="mobile-section-label">Account</div>

              <Link
                to="/history"
                className="mobile-nav-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="mobile-nav-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </span>
                <span>Scan History</span>
              </Link>

              <Link
                to="/dashboard?tab=reports"
                className="mobile-nav-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="mobile-nav-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                </span>
                <span>Saved Reports</span>
              </Link>

              <Link
                to="/profile"
                className="mobile-nav-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="mobile-nav-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </span>
                <span>Profile</span>
              </Link>

              <Link
                to="/dashboard?tab=about"
                className="mobile-nav-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="mobile-nav-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                </span>
                <span>About DermAI</span>
              </Link>

              <button
                type="button"
                className="mobile-nav-link logout-link"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
              >
                <span className="mobile-nav-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                </span>
                <span>Logout</span>
              </button>
            </div>
          ) : (
            <div className="mobile-auth-actions">
              <div className="mobile-section-divider" />
              <Link
                to="/login"
                className="btn btn-outline"
                style={{ width: "100%", justifyContent: "center" }}
                onClick={() => setMobileMenuOpen(false)}
              >
                Login
              </Link>
              <Link
                to="/register"
                className="btn btn-primary"
                style={{ width: "100%", justifyContent: "center" }}
                onClick={() => setMobileMenuOpen(false)}
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <main className={`content ${isFullBleedPage ? "content-full" : ""}`}>
        <Outlet />
      </main>

      {/* Standalone footer for non-landing / non-learn pages */}
      {!isFullBleedPage && (
        <footer className="footer">
          <span>Healthy Skin. Happier You.</span>
          <span>•</span>
          <span>DermAI AI-assisted preliminary screening • Not a standalone medical diagnosis</span>
        </footer>
      )}
    </div>
  );
}
