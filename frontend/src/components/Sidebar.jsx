import BrandMark from "./BrandMark.jsx";

function Icon({ name }) {
  const paths = {
    image: <><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9M9 21v-7h6v7" /></>,
    details: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    arrow: <><path d="M7 17 17 7" /><path d="M7 7h10v10" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export default function Sidebar({ active = "analysis", onNavigate = () => {} }) {
  return (
    <aside className="sidebar">
      <BrandMark />

      <div className="sidebar-label">WORKSPACE</div>
      <nav aria-label="Main navigation">
        <button aria-label="Overview" className={`nav-link ${active === "overview" ? "active" : ""}`} onClick={()=>onNavigate("overview")}>
          <Icon name="home" />
          <span>Overview</span>
        </button>
        <button aria-label="Image analysis" className={`nav-link ${active === "analysis" ? "active" : ""}`} onClick={()=>onNavigate("analysis")}>
          <Icon name="image" />
          <span>Image analysis</span>
          <span className="nav-arrow"><Icon name="arrow" /></span>
        </button>
        <button aria-label="Case details" className={`nav-link ${active === "cases" ? "active" : ""}`} onClick={()=>onNavigate("cases")}>
          <Icon name="details" /><span>Case details</span>
        </button>
      </nav>

      <div className="sidebar-bottom">
        <div className="privacy-card">
          <span className="privacy-icon"><Icon name="shield" /></span>
          <div>
            <strong>Privacy first</strong>
            <p>Images are processed by the DermAI research prototype.</p>
          </div>
        </div>
        <div className="sidebar-version">
          <span className="version-dot" />
          <span>Prototype environment</span>
          <small>DERMAI · VERSION 0.2.0</small>
        </div>
      </div>
    </aside>
  );
}
