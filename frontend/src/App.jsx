import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Activity, Bell, Boxes, ChevronDown, CircleHelp, FileBarChart, FileText, Grid2X2,
  Camera, ImagePlus, LogOut, Menu, RotateCcw, Search, Settings, ShieldCheck, Sparkles, Upload, X,
} from "lucide-react";
import { adminApi, authApi, casesApi } from "./api";

const navItems = [
  ["Overview", "/clinician", Grid2X2], ["Case Management", "/cases", Boxes],
  ["Image analysis", "/upload", ImagePlus], ["Prediction history", "/history", Activity],
  ["Reports", "/reports", FileText], ["Settings", "/settings", Settings],
  ["Help & Resources", "/help", CircleHelp],
];

const diseaseInfo = {
  ACK: { name: "Actinic Keratosis", color: "#6259d8" },
  BCC: { name: "Basal Cell Carcinoma", color: "#7b72df" },
  MEL: { name: "Melanoma", color: "#8b83e6" },
  NEV: { name: "Melanocytic Nevus", color: "#9b93e9" },
  SCC: { name: "Squamous Cell Carcinoma", color: "#aaa3ec" },
  SEK: { name: "Seborrheic Keratosis", color: "#b9b3ef" },
};

function RequireAuth() {
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    if (!localStorage.getItem("dermai_token")) {
      navigate("/login", { replace: true });
      return;
    }
    authApi.me()
      .then((response) => localStorage.setItem("dermai_role", response.data.role))
      .catch(() => {
        localStorage.removeItem("dermai_token");
        localStorage.removeItem("dermai_role");
        navigate("/login", { replace: true });
      })
      .finally(() => setReady(true));
  }, [navigate]);
  return ready && localStorage.getItem("dermai_token")
    ? <Outlet />
    : <div className="loading">Loading workspaceâ€¦</div>;
}

function Shell() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  return <div className="app-shell">
    <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
      <div className="brand"><span className="brand-mark">+</span> DermAI</div>
      <div className="workspace-label">Clinical workspace</div>
      <nav>{navItems.map(([label, path, Icon]) => <Link key={path} to={path} onClick={() => setOpen(false)}
        className={location.pathname === path || (path === "/upload" && location.pathname.startsWith("/analysis")) || (path === "/reports" && location.pathname.startsWith("/clinician/reports")) || (path === "/settings" && location.pathname.startsWith("/clinician/settings")) || (path === "/help" && location.pathname.startsWith("/clinician/help")) ? "active" : ""}>
        <Icon size={18}/><span>{label}</span></Link>)}</nav>
      <div className="sidebar-bottom">
        <div className="data-note"><ShieldCheck size={18}/><span>De-identified data only<br/><b>Research workspace</b></span></div>
      </div>
    </aside>
    <main className="main">
      <header className="topbar">
        <button className="mobile-menu" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
        <div className="crumb">Workspace <b>/</b> <strong>Dermatology</strong> <span>Demo workspace</span></div>
        <div className="top-actions"><div className="search"><Search size={16}/><input placeholder="Search cases or reports"/></div><Bell size={17}/><AccountMenu label="Clinician workspace" subtitle="Dermatology team"/></div>
      </header><div className="page"><Outlet /></div>
    </main>
  </div>;
}

function LandingPage() {
  const features = [
    [ImagePlus, "AI-powered skin image analysis", "Review screening information generated from a skin image."],
    [ShieldCheck, "Image quality assessment", "Check basic image suitability before reviewing results."],
    [Activity, "Skin lesion detection", "Explore lesion-focused output alongside image and case details."],
    [FileText, "Prediction history and reports", "Return to saved analyses and access available reports."],
    [ShieldCheck, "Secure patient and clinician access", "Separate patient, clinician, and administrator workspaces."],
  ];

  return <main className="landing-page">
    <header className="landing-nav">
      <Link to="/" className="landing-brand"><span className="brand-mark">+</span> DermAI</Link>
      <nav aria-label="Main navigation">
        <a href="#features">Features</a>
        <a href="#how-it-works">How it works</a>
      </nav>
      <div className="landing-nav-actions">
        <Link className="landing-login" to="/login">Login</Link>
        <Link className="landing-cta" to="/register">Create Account <span>â†’</span></Link>
      </div>
    </header>
    <section className="landing-hero">
      <div className="landing-copy">
        <span className="landing-kicker"><ShieldCheck size={15}/> Research-focused skin image analysis</span>
        <h1>AI-Powered Skin Disease Analysis</h1>
        <p>DermAI uses deep learning to analyze skin images and organize screening information for patients and clinicians.</p>
        <div className="landing-actions">
          <Link className="landing-cta landing-cta-large" to="/register">Create Account <span>â†’</span></Link>
          <Link className="landing-secondary" to="/login">Login</Link>
        </div>
        <p className="landing-disclaimer">For research and decision support only. DermAI does not provide a medical diagnosis.</p>
      </div>
      <div className="landing-visual" aria-label="Illustration of a skin image being analyzed">
        <div className="visual-orbit orbit-one"></div>
        <div className="visual-orbit orbit-two"></div>
        <div className="skin-scan">
          <div className="scan-crosshair"></div>
          <div className="skin-lesion"></div>
          <span className="scan-point point-one"></span>
          <span className="scan-point point-two"></span>
        </div>
        <div className="scan-label"><span className="scan-pulse"></span> Image review</div>
        <div className="scan-result"><ShieldCheck size={18}/><span><b>Image quality</b><small>Review guidance available</small></span></div>
      </div>
    </section>
    <section id="features" className="landing-section">
      <div className="landing-section-heading">
        <span className="landing-eyebrow">Designed for a clear workflow</span>
        <h2>Skin image analysis, thoughtfully organized</h2>
        <p>Explore DermAIâ€™s existing analysis tools in a secure, role-based workspace.</p>
      </div>
      <div className="feature-grid">{features.map(([Icon, title, description]) =>
        <article className="feature-card" key={title}>
          <span className="feature-icon"><Icon size={20}/></span>
          <h3>{title}</h3><p>{description}</p>
        </article>
      )}</div>
    </section>
    <section id="how-it-works" className="landing-how">
      <div className="landing-section-heading">
        <span className="landing-eyebrow">How DermAI works</span>
        <h2>From image to useful information</h2>
        <p>A simple workflow keeps each step visible to the person using it.</p>
      </div>
      <div className="how-steps">
        {[["01", "Create an account", "Choose a patient or clinician workspace."],
          ["02", "Upload a skin image", "Submit a supported image for quality checks and analysis."],
          ["03", "Review the results", "View model output, history, and available reports."]].map(([number, title, description]) =>
          <article className="how-step" key={number}>
            <span>{number}</span><div><h3>{title}</h3><p>{description}</p></div>
          </article>
        )}
      </div>
    </section>
    <section className="landing-bottom">
      <div><h2>Start with a secure DermAI account</h2><p>Patients and clinicians have separate access and workflows.</p></div>
      <Link className="landing-cta landing-cta-large" to="/register">Create Account <span>â†’</span></Link>
    </section>
    <footer className="landing-footer">
      <Link to="/" className="landing-brand"><span className="brand-mark">+</span> DermAI</Link>
      <span>Research prototype Â· Not a substitute for professional medical assessment</span>
      <Link to="/login">Login</Link>
    </footer>
  </main>;
}

function AuthPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await authApi.login(form);
      const profile = response.data.user || (await authApi.me()).data;
      localStorage.setItem("dermai_token", response.data.access_token);
      localStorage.setItem("dermai_role", profile.role);
      navigate(profile.role === "admin" ? "/admin" : profile.role === "patient" ? "/patient" : "/clinician");
    } catch (err) {
      setError(err.response?.data?.detail || (
        err.request
          ? "The DermAI API is not reachable. Start the FastAPI server on port 8000 and try again."
          : "Unable to complete this request."
      ));
    } finally {
      setLoading(false);
    }
  }

  return <div className="auth-page">
    <div className="auth-card auth-card-blue">
      <Link to="/" className="landing-brand auth-home"><span className="brand-mark">+</span> DermAI</Link>
      <p className="eyebrow">Secure account access</p><h1>Welcome back</h1>
      <p className="muted">Sign in to continue to your DermAI workspace.</p>
      <form onSubmit={submit}>
        <label>Email address<input type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })}/></label>
        <label>Password<input type="password" autoComplete="current-password" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })}/></label>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="primary full" disabled={loading}>{loading ? "Signing inâ€¦" : "Login"} <span>â†’</span></button>
      </form>
      <p className="switch-auth">New to DermAI? <Link to="/register">Create an account</Link></p>
    </div>
  </div>;
}

function RegistrationPage() {
  const [role, setRole] = useState("");
  const [form, setForm] = useState({ display_name: "", email: "", password: "", confirmPassword: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const passwordChecks = [
    form.password.length >= 8,
    /[a-z]/.test(form.password),
    /[A-Z]/.test(form.password),
    /\d/.test(form.password),
  ];
  const strength = passwordChecks.filter(Boolean).length;

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!role) {
      setError("Choose Patient or Clinician to continue.");
      return;
    }
    if (!form.display_name.trim()) {
      setError("Enter your full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (strength !== passwordChecks.length) {
      setError("Use at least 8 characters, including uppercase, lowercase, and a number.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const response = await authApi.register({
        display_name: form.display_name.trim(),
        email: form.email.trim(),
        password: form.password,
        role,
      });
      setSuccess(response.data.message);
      setForm({ display_name: "", email: "", password: "", confirmPassword: "" });
    } catch (requestError) {
      setError(requestError.response?.data?.detail || (
        requestError.request
          ? "The DermAI API is not reachable. Start the FastAPI server on port 8000 and try again."
          : "Unable to create your account."
      ));
    } finally {
      setLoading(false);
    }
  }

  return <main className="registration-page">
    <header className="landing-nav registration-nav">
      <Link to="/" className="landing-brand"><span className="brand-mark">+</span> DermAI</Link>
      <Link className="landing-login" to="/login">Already have an account? <b>Login</b></Link>
    </header>
    <section className="registration-wrap">
      <div className="registration-heading">
        <span className="landing-eyebrow">Create your secure account</span>
        <h1>Choose your DermAI workspace</h1>
        <p>Select the account type that describes how youâ€™ll use DermAI.</p>
      </div>
      <div className="role-cards" role="group" aria-label="Select account type">
        <button type="button" className={`role-card ${role === "patient" ? "selected" : ""}`} aria-pressed={role === "patient"} onClick={() => { setRole("patient"); setError(""); setSuccess(""); }}>
          <span className="role-icon"><Activity size={21}/></span>
          <span className="role-card-title">Patient</span>
          <span className="role-card-description">Upload skin images and view your analysis history and reports.</span>
          <span className="role-choice">{role === "patient" ? "Selected" : "Select Patient"}</span>
        </button>
        <button type="button" className={`role-card ${role === "clinician" ? "selected" : ""}`} aria-pressed={role === "clinician"} onClick={() => { setRole("clinician"); setError(""); setSuccess(""); }}>
          <span className="role-icon"><ShieldCheck size={21}/></span>
          <span className="role-card-title">Clinician</span>
          <span className="role-card-description">Review patient cases, analyze images, and access clinical reports.</span>
          <span className="role-choice">{role === "clinician" ? "Selected" : "Select Clinician"}</span>
        </button>
      </div>
      {role && <form className="registration-form" onSubmit={submit}>
        <div className="registration-form-heading">
          <div><h2>{role === "patient" ? "Patient registration" : "Clinician registration"}</h2><p>{role === "clinician" ? "Clinician access requires administrator approval." : "Your account provides access to your private analysis history."}</p></div>
          <span className="role-pill">{role === "patient" ? "Patient account" : "Clinician account"}</span>
        </div>
        <label>Full name<input autoComplete="name" required maxLength="120" value={form.display_name} onChange={(event) => setForm({ ...form, display_name: event.target.value })} placeholder="Your full name"/></label>
        <label>Email address<input type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@example.com"/></label>
        <label>Password
          <span className="password-input"><input type={showPassword ? "text" : "password"} autoComplete="new-password" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="At least 8 characters"/><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></span>
        </label>
        <div className="password-strength" aria-live="polite">
          <div className="strength-bars">{passwordChecks.map((passed, index) => <span className={index < strength ? "filled" : ""} key={index}/>)}</div>
          <small>Password strength: {strength < 2 ? "Weak" : strength < 4 ? "Fair" : "Strong"}</small>
          <small>8+ characters, uppercase, lowercase, and a number</small>
        </div>
        <label>Confirm password<input type={showPassword ? "text" : "password"} autoComplete="new-password" required value={form.confirmPassword} onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })} placeholder="Re-enter your password"/></label>
        {error && <div className="error" role="alert">{error}</div>}
        {success && <div className="success registration-success" role="status">{success} <Link to="/login">Go to Login</Link></div>}
        {role === "clinician" && <p className="approval-note"><ShieldCheck size={16}/> Clinician accounts remain pending until an administrator approves them.</p>}
        <button className="landing-cta registration-submit" disabled={loading}>{loading ? "Creating accountâ€¦" : "Create account"} <span>â†’</span></button>
        <p className="registration-login">Already have an account? <Link to="/login">Login</Link></p>
      </form>}
      {!role && <p className="role-hint">Choose an account type to view the matching registration form.</p>}
    </section>
  </main>;
}

function AccountMenu({ label, subtitle }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  async function logout() {
    if (!window.confirm("Are you sure you want to log out?")) return;
    try {
      await authApi.logout();
    } catch (logoutError) {
      console.error("Logout audit request failed.", logoutError);
    } finally {
      localStorage.removeItem("dermai_token");
      localStorage.removeItem("dermai_role");
      setOpen(false);
      navigate("/login", { replace: true });
      window.history.replaceState(null, "", "/login");
    }
  }

  return <div className="account-menu">
    <button className="account-trigger" type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
      <span className="clinician"><b>{label}</b><small>{subtitle}</small></span>
      <ChevronDown size={14}/>
    </button>
    {open && <div className="account-dropdown">
      <button type="button" onClick={logout}><LogOut size={15}/> Log out</button>
    </div>}
  </div>;
}

function Notice() { return <div className="notice"><Sparkles size={16}/><b>AI-assisted screening, not a diagnosis.</b><span>Review predictions alongside clinical findings. All data shown is illustrative.</span></div>; }

function useReportDownload(id) {
  const [reportStatus, setReportStatus] = useState("");
  const [reportError, setReportError] = useState("");

  async function downloadReport() {
    setReportStatus("Generating PDFâ€¦");
    setReportError("");
    try {
      const response = await casesApi.report(id);
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `DermAI_Report_${id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setReportStatus("PDF downloaded");
    } catch (error) {
      setReportStatus("");
      setReportError(
        error.response?.data?.detail || "Unable to generate the PDF report."
      );
    }
  }

  return { downloadReport, reportStatus, reportError };
}

function Dashboard() {
  const [cases, setCases] = useState([]);
  useEffect(() => { casesApi.list().then((r) => setCases(r.data)).catch(() => setCases([])); }, []);
  const values = useMemo(() => {
    const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const thisWeek = cases.filter((item) => new Date(item.created_at).getTime() >= weekStart).length;
    return [["Analyses this week", thisWeek, "Uploaded in the last 7 days", "blue"], ["Awaiting review", cases.filter((c) => c.status === "UPLOADED").length, "Current uploaded cases", "cream"], ["Image quality pass rate", "â€”", "Available after assessment", "ice"], ["Reports generated", "â€”", "No report endpoint available", "lilac"]];
  }, [cases]);
  return <><div className="title-row"><div><p className="eyebrow">Workspace / Dermatology</p><h1>Clinical overview</h1><p className="subtitle">A clear view of your cases, analyses, and clinical review queue.</p></div><div className="actions"><button className="secondary">â†“ Export overview</button><Link className="primary" to="/upload">+ New analysis</Link></div></div><Notice/>
    <section className="metrics">{values.map(([title,value,detail,color]) => <div className={`metric ${color}`} key={title}><span>{title}</span><b>{value}</b><small>{detail}</small><i>â†—</i></div>)}</section>
    <div className="dashboard-grid"><ActivityChart cases={cases}/><UploadCard/></div><CasesTable cases={cases}/><Footer/>
  </>;
}

function ActivityChart({ cases }) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const counts = days.map((_, index) => cases.filter((item) => {
    const date = new Date(item.created_at);
    return (date.getDay() || 7) - 1 === index;
  }).length);
  const max = Math.max(...counts, 1);
  return <div className="card chart-card"><div className="card-heading"><div><h2>Analysis activity</h2><p>Uploaded cases by weekday</p></div><span className="select">Available data</span></div><div className="chart">{[max, Math.ceil(max / 2), 0].map((n) => <div className="grid-line" style={{bottom:`${n/max*100}%`}} key={n}><small>{n}</small></div>)}{counts.map((value,i)=><div className="bar-wrap" key={i}><div className="bar" style={{height:`${value/max*100}%`}}/><small>{days[i]}</small></div>)}</div></div>;
}
function UploadCard() { const navigate = useNavigate(); return <div className="upload-card"><h2>From image to insight</h2><p>Upload a skin image to start a new case.</p><div className="dropzone" onClick={() => navigate("/upload")}><Upload size={27}/><b>Drag an image here, or browse</b><small>JPG or PNG Â· up to 5 MB</small></div><button className="upload-button" onClick={() => navigate("/upload")}>+ &nbsp;Upload image</button></div>; }
function CasesTable({ cases }) { return <div className="card cases-card"><div className="card-heading"><div><h2>Recent cases</h2><p>Your latest image analyses and review status</p></div><Link to="/cases">View all cases&nbsp; â†’</Link></div><div className="table-wrap"><table><thead><tr><th>Case ID</th><th>Image</th><th>Top model prediction</th><th>Confidence</th><th>Status</th><th>Analyzed</th></tr></thead><tbody>{(cases.length ? cases.slice(0,5) : []).map((c) => <tr key={c.case_id}><td><Link to={`/analysis/${c.case_id}`}>{c.case_id.slice(0,8).toUpperCase()}</Link></td><td>{c.width} Ã— {c.height}</td><td>Not analyzed</td><td>â€”</td><td><span className="pill pending">{c.status === "UPLOADED" ? "Awaiting review" : c.status}</span></td><td>{new Date(c.created_at).toLocaleDateString()}</td></tr>)}</tbody></table>{!cases.length && <div className="empty">No cases yet. Upload an image to begin.</div>}</div></div>; }
function Footer() { return <footer>Research & decision support only. A qualified clinician must interpret all findings.</footer>; }

function UploadPage() {
  return <><div className="title-row"><div><p className="eyebrow">Clinical workspace / New case</p><h1>Image analysis</h1><p className="subtitle">Upload a skin image for quality screening and analysis.</p></div></div><Notice/><ImageUpload clinician /></>;
}


function AnalysisPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [quality, setQuality] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [lesion, setLesion] = useState(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState("");
  const [activeView, setActiveView] = useState("Compare");
  const [gradcamUrl, setGradcamUrl] = useState("");
  const [gradcamLoading, setGradcamLoading] = useState(false);
  const [gradcamError, setGradcamError] = useState("");
  const [error, setError] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const { downloadReport, reportStatus, reportError } = useReportDownload(id);

  async function markReviewed() {
    setReviewing(true);
    setReviewError("");
    try {
      const response = await casesApi.review(id);
      setData((current) => ({ ...current, ...response.data }));
      setReviewMessage("Case marked as reviewed.");
    } catch (reviewException) {
      setReviewError(
        reviewException.response?.data?.detail ||
        "Unable to mark this case as reviewed."
      );
    } finally {
      setReviewing(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      casesApi.get(id),
      casesApi.quality(id),
      casesApi.prediction(id),
    ])
      .then(([a, q, p]) => {
        if (cancelled) return;
        setData(a.data);
        setQuality(q.data);
        setPrediction(p.data);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e.response?.data?.detail || "Unable to load case.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    Promise.allSettled([casesApi.image(id), casesApi.lesion(id)]).then(([imageResult, lesionResult]) => {
      if (cancelled) return;
      if (imageResult.status === "fulfilled") {
        objectUrl = URL.createObjectURL(imageResult.value.data);
        setUploadedImageUrl(objectUrl);
      }
      if (lesionResult.status === "fulfilled") setLesion(lesionResult.value.data);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  useEffect(() => {
    if (activeView !== "Attention map") return;

    let cancelled = false;
    let objectUrl = "";

    setGradcamLoading(true);
    setGradcamError("");
    setGradcamUrl("");

    casesApi.gradcam(id)
      .then((response) => {
        const url = URL.createObjectURL(response.data);

        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }

        objectUrl = url;
        setGradcamUrl(url);
      })
      .catch((e) => {
        if (!cancelled) {
          setGradcamError(
            e.response?.data?.detail ||
            "Unable to generate the attention map."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setGradcamLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, activeView]);

  if (error) return <div className="error-panel">{error}</div>;
  if (!data || !prediction) {
    return <div className="loading">Loading analysisâ€¦</div>;
  }

  const tabs = ["Compare", "Preprocessed", "Attention map"];

  return (
    <>
      <div className="title-row">
        <div>
          <p className="eyebrow">
            Cases / {id.slice(0, 8)} / Image analysis
          </p>
          <h1>
            Image analysis{" "}
            <span className={`pill ${data.status === "REVIEWED" ? "good" : "pending"}`}>
              {data.status === "REVIEWED" ? "Reviewed" : "Awaiting clinical review"}
            </span>
          </h1>
        </div>
        <div className="actions">
          <button className="secondary" onClick={downloadReport} disabled={Boolean(reportStatus && reportStatus.endsWith("â€¦"))}>
            â†“ {reportStatus || "Download PDF report"}
          </button>
          <button className="primary" onClick={markReviewed} disabled={reviewing || data.status === "REVIEWED"}>
            âœ“ {reviewing ? "Savingâ€¦" : data.status === "REVIEWED" ? "Reviewed" : "Mark reviewed"}
          </button>
        </div>
        {reportError && <div className="error">{reportError}</div>}
        {reviewError && <div className="error">{reviewError}</div>}
        {reviewMessage && <div className="success">{reviewMessage}</div>}
      </div>

      <Notice />

      <div className="analysis-grid">
        <div className="card workspace-card">
          <div className="card-heading">
            <h2>Image workspace</h2>
            <span className="tag">
              {data.width} Ã— {data.height}
            </span>
          </div>

          <div className="tabs">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                className={activeView === tab ? "selected" : ""}
                onClick={() => setActiveView(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          {activeView === "Compare" && (
            <div className="image-pair single-image">
              <div>
                <small>Original image</small>
                {uploadedImageUrl ? <img src={uploadedImageUrl} alt="Uploaded skin image" /> : <div className="loading">Loading uploaded imageâ€¦</div>}
              </div>
            </div>
          )}

          {activeView === "Preprocessed" && (
            <div className="empty">
              Preprocessed image preview is not currently available through
              the backend API. Model input resizing and normalization are
              performed during inference.
            </div>
          )}

          {activeView === "Attention map" && (
            <div className="gradcam-panel">
              {gradcamLoading && (
                <div className="loading">
                  Generating Grad-CAM attention mapâ€¦
                </div>
              )}

              {gradcamError && (
                <div className="error">{gradcamError}</div>
              )}

              {gradcamUrl && (
                <>
                  <small className="caption">
                    Grad-CAM visualization for the predicted class
                  </small>
                  <img
                    className="gradcam-image"
                    src={gradcamUrl}
                    alt="Grad-CAM attention map overlay"
                  />
                  <p className="caption">
                    Highlighted regions indicate areas that influenced the
                    model output. This is an experimental visualization,
                    not a clinical explanation.
                  </p>
                </>
              )}
            </div>
          )}

          <span className="pill good">âœ“ Quality check completed</span>
        </div>

        <div className="card result-card">
          <div className="card-heading">
            <h2>Analysis result</h2>
            <span className="pill good">Completed</span>
          </div>
          <small>TOP MODEL PREDICTION</small>
          <h2 className="prediction">{prediction.predicted_class}</h2>
          <div className="confidence">
            {(prediction.confidence * 100).toFixed(1)}%
            <small>Model confidence Â· {prediction.model_name}</small>
          </div>
          <div className="progress">
            <span style={{ width: `${prediction.confidence * 100}%` }} />
          </div>
          <p className="caption">
            AI-assisted screening output; not a medical diagnosis.
          </p>
          <h3>Clinical risk Â· Not assigned</h3>
          <div className="risk">
            This result is for research and decision support only.
          </div>
        </div>
      </div>

      <ConfidenceBars prediction={prediction} />

      <div className="bottom-grid">
        <div className="card">
          <h3>
            Image quality <span className="pill good">Screened</span>
          </h3>
          {quality && <Quality data={quality} />}
        </div>

        <div className="card">
          <h3>Lesion detection</h3>
          <p className="muted">
            {lesion?.message || "The existing lesion-detection result is not available for this image."}
          </p>
          {lesion?.bbox && <div className="lesion-details">
            <p><span>Candidate box</span><b>{lesion.bbox.join(", ")}</b></p>
            <p><span>Area fraction</span><b>{lesion.candidate_area_fraction ?? "â€”"}</b></p>
          </div>}
        </div>

        <div className="card">
          <h3>Analysis details</h3>
          <p className="detail-row">
            <span>Case ID</span><b>{id.slice(0, 8)}</b>
          </p>
          <p className="detail-row">
            <span>Format</span><b>{data.format}</b>
          </p>
          <p className="detail-row">
            <span>Created</span>
            <b>{new Date(data.created_at).toLocaleString()}</b>
          </p>
        </div>
      </div>
    </>
  );
}

function Quality({data}) { return <div className="quality">{[["Dimensions",`${data.width} Ã— ${data.height}`],["Brightness",data.brightness],["Contrast",data.contrast],["Blur score",data.blur_score]].map(([a,b])=><p key={a}><span>{a}</span><b>{b ?? "â€”"}</b></p>)}</div>; }
function Placeholder({title}) { return <><div className="title-row"><div><p className="eyebrow">Clinical workspace</p><h1>{title}</h1><p className="subtitle">This workspace is ready for the connected backend data.</p></div></div><div className="card empty-page"><Sparkles/><h2>No data available yet</h2><p>The current backend does not expose this collection yet.</p></div></>; }
const adminNav = [
  ["Overview", "/admin", Grid2X2], ["User Management", "/admin/users", Boxes],
  ["Clinician Management", "/admin/clinicians", ShieldCheck],
  ["Patient Management", "/admin/patients", Activity], ["Case Management", "/admin/cases", ImagePlus],
  ["Model Performance", "/admin/models", Sparkles], ["Reports & Analytics", "/admin/reports", FileBarChart],
  ["Audit Logs", "/admin/audit", FileText], ["Settings", "/admin/settings", Settings],
];

function AdminShell() {
  const location = useLocation();
  return <div className="app-shell admin-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark">+</span> DermAI</div><div className="workspace-label">Admin workspace</div><nav>{adminNav.map(([label, path, Icon]) => <Link key={path} to={path} className={location.pathname === path ? "active" : ""}><Icon size={18}/><span>{label}</span></Link>)}</nav><div className="sidebar-bottom"><div className="data-note"><ShieldCheck size={18}/><span>Platform administration<br/><b>Restricted workspace</b></span></div></div></aside><main className="main"><header className="topbar"><div className="crumb">Workspace <b>/</b> <strong>Administration</strong> <span>Admin workspace</span></div><div className="top-actions"><div className="search"><Search size={16}/><input placeholder="Search users or cases"/></div><Bell size={17}/><AccountMenu label="Administrator" subtitle="Platform team"/></div></header><div className="page"><Outlet/></div></main></div>;
}

const patientNav = [
  ["My Dashboard", "/patient", Grid2X2], ["New Skin Analysis", "/patient/new-analysis", ImagePlus],
  ["My Analysis History", "/patient/history", Activity],
  ["My Reports", "/patient/reports", FileText], ["Notifications", "/patient/notifications", Bell],
  ["My Profile", "/patient/profile", Settings], ["Help and Support", "/patient/help", CircleHelp],
  ["Settings", "/patient/settings", Settings],
];

function PatientShell() {
  const location = useLocation();
  return <div className="app-shell patient-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark">+</span> DermAI</div><div className="workspace-label">Personal workspace</div><nav>{patientNav.map(([label,path,Icon]) => <Link key={path} to={path} className={location.pathname === path ? "active" : ""}><Icon size={18}/><span>{label}</span></Link>)}</nav><div className="sidebar-bottom"><div className="data-note"><ShieldCheck size={18}/><span>Private health workspace<br/><b>Your data stays protected</b></span></div></div></aside><main className="main"><header className="topbar"><div className="crumb">Workspace <b>/</b> <strong>My DermAI</strong> <span>Patient workspace</span></div><div className="top-actions"><Bell size={17}/><AccountMenu label="Personal account" subtitle="Private workspace"/></div></header><div className="page"><Outlet/></div></main></div>;
}

function PatientDashboard() {
  const [cases, setCases] = useState([]);
  useEffect(() => { casesApi.list().then((response) => setCases(response.data)).catch(() => setCases([])); }, []);
  const latest = cases[0];
  return <><div className="title-row"><div><p className="eyebrow">My DermAI workspace</p><h1>Welcome back</h1><p className="subtitle">Review your skin analysis history and start a new screening.</p></div><Link className="primary" to="/patient/new-analysis">+ New skin analysis</Link></div><div className="patient-disclaimer"><ShieldCheck size={18}/><span>DermAI provides AI-assisted skin screening for educational and research purposes. It is not a medical diagnosis and cannot replace professional medical evaluation. Consult a qualified dermatologist for diagnosis and treatment.</span></div><section className="metrics patient-metrics"><div className="metric blue"><span>Total analyses</span><b>{cases.length}</b><small>Your uploaded images</small></div><div className="metric ice"><span>Latest analysis</span><b>{latest ? new Date(latest.created_at).toLocaleDateString() : "â€”"}</b><small>{latest ? latest.status : "No analysis yet"}</small></div><div className="metric cream"><span>Current status</span><b>{latest ? "In review" : "Ready"}</b><small>Clinical review status</small></div></section><div className="patient-grid"><div className="card patient-welcome"><h2>How DermAI works</h2><p>Upload a clear photo of a skin area, review the image quality feedback, and view the available screening information.</p><div className="patient-steps"><span><b>1</b>Upload a clear image</span><span><b>2</b>Check image quality</span><span><b>3</b>Review your results</span></div></div><div className="upload-card"><h2>Start a new analysis</h2><p>Use a well-lit, focused JPG or PNG image.</p><Link className="upload-button" to="/patient/new-analysis">Upload skin image â†’</Link></div></div><div className="card cases-card"><div className="card-heading"><div><h2>Recent analyses</h2><p>Your private analysis history</p></div><Link to="/patient/history">View history â†’</Link></div><div className="table-wrap"><table><thead><tr><th>Case ID</th><th>Date</th><th>Status</th><th>Details</th></tr></thead><tbody>{cases.slice(0,5).map((item)=><tr key={item.case_id}><td>{item.case_id.slice(0,8).toUpperCase()}</td><td>{new Date(item.created_at).toLocaleDateString()}</td><td><span className="pill pending">{item.status}</span></td><td><Link to={`/patient/results/${item.case_id}`}>View result</Link></td></tr>)}</tbody></table>{!cases.length&&<div className="empty">No analyses yet. Start your first skin analysis above.</div>}</div></div></>;
}

function ImageUpload({ clinician = false }) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [cameraMode, setCameraMode] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const navigate = useNavigate();

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  useEffect(() => () => {
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (!cameraMode || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    videoRef.current.play().catch(() => {
      setCameraError("Unable to start the camera preview.");
      stopCamera();
      setCameraMode(false);
    });
  }, [cameraMode]);

  function selectFile(nextFile) {
    if (!nextFile) return;
    if (!["image/jpeg", "image/png"].includes(nextFile.type)) {
      setError("Choose a JPEG or PNG image.");
      return;
    }
    if (nextFile.size > 5 * 1024 * 1024) {
      setError("Image exceeds the 5 MB upload limit.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
    setError("");
  }

  function handleDrop(event) {
    event.preventDefault();
    selectFile(event.dataTransfer.files[0]);
  }

  async function openCamera() {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not supported by this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraMode(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (cameraException) {
      stopCamera();
      setCameraError(cameraException.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access or choose a file instead."
        : "No usable camera was found. Choose a file instead.");
    }
  }

  function closeCamera() {
    stopCamera();
    setCameraMode(false);
    setCameraError("");
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("The camera is not ready yet. Try again in a moment.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError("Unable to capture an image from the camera.");
        return;
      }
      selectFile(new File([blob], `camera-capture-${Date.now()}.jpg`, { type: "image/jpeg" }));
      closeCamera();
    }, "image/jpeg", 0.92);
  }

  async function submit(event) {
    event.preventDefault();
    if (!file) return;
    setError(""); setStatus("Uploadingâ€¦");
    try {
      const response = await casesApi.upload(file);
      setStatus("Running modelâ€¦");
      await casesApi.predict(response.data.case_id);
      navigate(`${clinician ? "/analysis" : "/patient/results"}/${response.data.case_id}`);
    } catch (err) {
      setStatus("");
      setError(err.response?.data?.detail || "Unable to upload or analyze this image.");
    }
  }

  return <><div className="patient-grid"><form className="card upload-page patient-upload" onSubmit={submit}><h2>{clinician ? "Upload skin image" : "Choose a skin image"}</h2><p className="muted">Use JPG or PNG files up to 5 MB. Avoid filters, glare, and blurry images.</p>{cameraMode ? <div className="camera-panel"><video ref={videoRef} className="camera-preview" autoPlay playsInline muted /><div className="camera-actions"><button type="button" className="primary" onClick={capturePhoto}><Camera size={16}/> Capture Photo</button><button type="button" className="secondary" onClick={closeCamera}><X size={16}/> Cancel</button></div>{cameraError && <div className="error">{cameraError}</div>}</div> : <><div className="upload-options"><label className="large-dropzone" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}><Upload size={34}/><b>{file ? file.name : "Browse Files or drop an image"}</b><small>JPEG or PNG Â· up to 5 MB</small><input type="file" accept="image/jpeg,image/png" onChange={(event) => selectFile(event.target.files[0])}/></label><button type="button" className="camera-option" onClick={openCamera}><Camera size={28}/><b>Use Camera</b><small>Capture a new photo</small></button></div>{previewUrl && <div className="selected-preview"><img src={previewUrl} alt="Selected skin image preview" /><button type="button" className="secondary" onClick={() => { if (previewUrl) URL.revokeObjectURL(previewUrl); setFile(null); setPreviewUrl(""); }}><RotateCcw size={15}/> Retake / choose another</button></div>}</>}{cameraError && !cameraMode && <div className="error">{cameraError}</div>}{error&&<div className="error">{error}</div>}<button className="primary" disabled={!file||status}>{status||"Submit image"} {!status&&"â†’"}</button></form><div className="card patient-tips"><h2>Tips for a useful photo</h2><p>Use natural or bright even lighting.</p><p>Keep the camera steady and focus on the area.</p><p>Include only the skin area needed for screening.</p><p className="muted">Camera access works on localhost. Deployed sites must use HTTPS.</p><p className="muted">This tool is for education and research support, not diagnosis.</p></div></div></>;
}

function PatientUpload() {
  return <><div className="title-row"><div><p className="eyebrow">My workspace / New analysis</p><h1>New skin analysis</h1><p className="subtitle">Upload a clear photo to begin an AI-assisted screening.</p></div></div><ImageUpload /></>;
}

function PatientHistory() {
  const [cases,setCases] = useState([]); const [query,setQuery] = useState("");
  useEffect(()=>{casesApi.list().then((response)=>setCases(response.data)).catch(()=>setCases([]));},[]);
  const filtered = cases.filter((item)=>item.case_id.toLowerCase().includes(query.toLowerCase()));
  return <><div className="title-row"><div><p className="eyebrow">My workspace</p><h1>My analysis history</h1><p className="subtitle">Only your own uploaded analyses are shown here.</p></div></div><div className="card cases-card"><div className="filters"><input placeholder="Search by case ID" value={query} onChange={(event)=>setQuery(event.target.value)}/></div><div className="table-wrap"><table><thead><tr><th>Case ID</th><th>Uploaded</th><th>Image</th><th>Status</th><th></th></tr></thead><tbody>{filtered.map((item)=><tr key={item.case_id}><td>{item.case_id.slice(0,8).toUpperCase()}</td><td>{new Date(item.created_at).toLocaleString()}</td><td>{item.width} Ã— {item.height}</td><td><span className="pill pending">{item.status}</span></td><td><Link to={`/patient/results/${item.case_id}`}>Open</Link></td></tr>)}</tbody></table>{!filtered.length&&<div className="empty">No matching analyses.</div>}</div></div></>;
}

function PatientReports() {
  const [predictions, setPredictions] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => { casesApi.predictions().then((response) => setPredictions(response.data)).catch(() => setPredictions([])); }, []);
  async function download(caseId) {
    setError("");
    try {
      const response = await casesApi.report(caseId);
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url; link.download = `DermAI_Report_${caseId}.pdf`;
      link.click(); URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to download this report.");
    }
  }
  return <><div className="title-row"><div><p className="eyebrow">My workspace</p><h1>My reports</h1><p className="subtitle">Download reports generated from your completed analyses.</p></div></div>{error && <div className="error">{error}</div>}<div className="card cases-card"><div className="table-wrap"><table><thead><tr><th>Case ID</th><th>Result</th><th>Created</th><th></th></tr></thead><tbody>{predictions.map((item) => <tr key={item.prediction_id}><td>{item.case_id.slice(0, 8).toUpperCase()}</td><td>{diseaseInfo[item.predicted_class]?.name || item.predicted_class}</td><td>{new Date(item.created_at).toLocaleString()}</td><td><button className="text-button" onClick={() => download(item.case_id)}>Download PDF</button></td></tr>)}</tbody></table>{!predictions.length && <div className="empty">No reports are available yet. Complete an analysis to generate one.</div>}</div></div></>;
}

function PatientNotifications() {
  return <><div className="title-row"><div><p className="eyebrow">My workspace</p><h1>Notifications</h1><p className="subtitle">Updates about your DermAI account and analyses.</p></div></div><div className="card notification-list"><div className="notification unread"><Bell size={18}/><div><b>Welcome to your private DermAI workspace</b><p>Upload a clear image when you are ready to begin an analysis.</p></div></div><div className="notification"><ShieldCheck size={18}/><div><b>Research and education use</b><p>DermAI results are not medical diagnoses and should be reviewed with a qualified clinician.</p></div></div></div></>;
}

function PatientProfile() {
  const [profile, setProfile] = useState(null);
  useEffect(() => { authApi.me().then((response) => setProfile(response.data)).catch(() => setProfile({ error: "Unable to load your profile." })); }, []);
  return <><div className="title-row"><div><p className="eyebrow">My workspace</p><h1>My profile</h1><p className="subtitle">Your authenticated account information.</p></div></div><div className="card profile-card">{profile?.error ? <div className="error">{profile.error}</div> : profile ? <><p><span>Email</span><b>{profile.email}</b></p><p><span>Account type</span><b>{profile.role}</b></p><p><span>Member since</span><b>{new Date(profile.created_at).toLocaleDateString()}</b></p><p className="caption">Passwords and authentication secrets are never displayed here.</p></> : <div className="loading">Loading profileâ€¦</div>}</div></>;
}

function PatientHelp() {
  return <><div className="title-row"><div><p className="eyebrow">My workspace</p><h1>Help and support</h1><p className="subtitle">Learn how to get the most useful screening output.</p></div></div><div className="help-grid"><div className="card"><h2>Upload guidance</h2><p>Use a focused JPEG or PNG with even lighting, minimal glare, and no filters. Keep the camera steady and include the relevant skin area.</p></div><div className="card"><h2>Understanding results</h2><p>DermAI supports six PAD-UFES-20 categories. Confidence values are model outputs, not calibrated clinical probabilities.</p></div><div className="card"><h2>Quality and explanations</h2><p>Brightness, contrast, blur, and dimensions describe image quality. Grad-CAM highlights regions that influenced the model and is not a lesion boundary.</p></div><div className="card"><h2>Medical disclaimer</h2><p>Do not use DermAI to diagnose or treat a condition. Consult a qualified dermatologist for any concerning or changing lesion.</p></div></div></>;
}

function PatientSettings() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ display_name: "", email: "" });
  const [originalForm, setOriginalForm] = useState({ display_name: "", email: "" });
  const [passwords, setPasswords] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    authApi.me()
      .then((response) => {
        setProfile(response.data);
        const profileForm = {
          display_name: response.data.display_name || "",
          email: response.data.email,
        };
        setForm(profileForm);
        setOriginalForm(profileForm);
      })
      .catch((requestError) => {
        setError(requestError.response?.data?.detail || "Unable to load account settings.");
      });
  }, []);

  async function saveProfile(event) {
    event.preventDefault();
    setMessage("");
    setError("");
    try {
      const response = await authApi.updateProfile(form);
      setProfile(response.data);
      setOriginalForm(form);
      setMessage("Profile updated successfully.");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Unable to update profile.");
    }
  }

  async function submitPassword(event) {
    event.preventDefault();
    setMessage("");
    setError("");
    try {
      await authApi.changePassword(passwords);
      setPasswords({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
      setMessage("Password changed successfully.");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Unable to change password.");
    }
  }

  return <><div className="title-row"><div><p className="eyebrow">My workspace</p><h1>Settings</h1><p className="subtitle">Manage your profile, password, and authenticated session.</p></div></div>
    {message && <div className="success">{message}</div>}
    {error && <div className="error">{error}</div>}
    <div className="settings-grid">
      <form className="card settings-card" onSubmit={saveProfile}>
        <h2>My profile</h2>
        <label>Full name<input value={form.display_name} onChange={(event) => setForm({ ...form, display_name: event.target.value })} placeholder="Enter your name" /></label>
        <label>Email address<input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
        <p className="detail-row"><span>Role</span><b>{profile?.role || "â€”"}</b></p>
        <p className="detail-row"><span>Member since</span><b>{profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : "â€”"}</b></p>
        <div className="form-actions">
          <button type="button" className="secondary" onClick={() => setForm(originalForm)}>Cancel</button>
          <button type="submit" className="primary">Save changes</button>
        </div>
      </form>
      <form className="card settings-card" onSubmit={submitPassword}>
        <h2>Account security</h2>
        <label>Current password<input type="password" required value={passwords.current_password} onChange={(event) => setPasswords({ ...passwords, current_password: event.target.value })} /></label>
        <label>New password<input type="password" minLength="8" required value={passwords.new_password} onChange={(event) => setPasswords({ ...passwords, new_password: event.target.value })} /></label>
        <label>Confirm new password<input type="password" minLength="8" required value={passwords.confirm_password} onChange={(event) => setPasswords({ ...passwords, confirm_password: event.target.value })} /></label>
        <button type="submit" className="primary">Change password</button>
      </form>
      <div className="card settings-card">
        <h2>Session</h2>
        <p className="muted">Signed in as {profile?.email || "â€”"}. Your authenticated session expires after the configured API token lifetime.</p>
        <AccountMenu label="Personal account" subtitle="Logout available"/>
      </div>
    </div></>;
}

function RoleSettings({ admin = false }) {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ email: "", display_name: "" });
  const [originalForm, setOriginalForm] = useState({ email: "", display_name: "" });
  const [passwords, setPasswords] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    authApi.me().then((response) => {
      setProfile(response.data);
      const loadedForm = { email: response.data.email, display_name: response.data.display_name || "" };
      setForm(loadedForm);
      setOriginalForm(loadedForm);
    }).catch((requestError) => setError(requestError.response?.data?.detail || "Unable to load your profile."));
  }, []);

  async function saveProfile(event) {
    event.preventDefault();
    setMessage(""); setError("");
    try {
      const response = await authApi.updateProfile(form);
      setProfile(response.data);
      setOriginalForm(form);
      setMessage("Profile updated successfully.");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Unable to update your profile.");
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setMessage(""); setError("");
    try {
      await authApi.changePassword(passwords);
      setPasswords({ current_password: "", new_password: "", confirm_password: "" });
      setMessage("Password changed successfully.");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Unable to change your password.");
    }
  }

  return <><div className="title-row"><div><p className="eyebrow">{admin ? "Admin workspace" : "Clinical workspace"}</p><h1>Settings</h1><p className="subtitle">Manage your authenticated account and security settings.</p></div></div>
    {message && <div className="success">{message}</div>}{error && <div className="error">{error}</div>}
    <div className="settings-grid"><form className="card settings-card" onSubmit={saveProfile}><h2>Profile settings</h2><label>Display name<input value={form.display_name} onChange={(event) => setForm({ ...form, display_name: event.target.value })} /></label><label>Email<input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><p className="detail-row"><span>Role</span><b>{profile?.role || "â€”"}</b></p><div className="form-actions"><button type="button" className="secondary" onClick={() => setForm(originalForm)}>Cancel</button><button className="primary">Save profile</button></div></form>
      <form className="card settings-card" onSubmit={changePassword}><h2>Account security</h2><label>Current password<input type="password" required value={passwords.current_password} onChange={(event) => setPasswords({ ...passwords, current_password: event.target.value })} /></label><label>New password<input type="password" minLength="8" required value={passwords.new_password} onChange={(event) => setPasswords({ ...passwords, new_password: event.target.value })} /></label><label>Confirm new password<input type="password" minLength="8" required value={passwords.confirm_password} onChange={(event) => setPasswords({ ...passwords, confirm_password: event.target.value })} /></label><button className="primary">Change password</button></form>
      <div className="card settings-card"><h2>Session</h2><p className="muted">Authenticated as {profile?.email || "â€”"}. Session expiry is enforced by the API token.</p><AccountMenu label="Account menu" subtitle="Use the menu above to log out"/></div>
    </div>
  </>;
}

function HelpPage() {
  const [query, setQuery] = useState("");
  const [openQuestion, setOpenQuestion] = useState(null);
  const faqs = [
    ["What is DermAI?", "DermAI provides AI-assisted skin-image screening for research and decision support; it is not a definitive diagnosis."],
    ["Which image formats are supported?", "The API accepts valid JPEG and PNG images up to 5 MB."],
    ["Why is my image rejected?", "Check the format, file size, image integrity, and that the declared media type matches the actual image."],
    ["What does image quality assessment mean?", "Brightness, contrast, blur, and dimensions describe whether the uploaded image is suitable for the existing workflow."],
    ["What does prediction confidence represent?", "Confidence is the trained model output and is not a calibrated clinical probability."],
    ["How do I access previous reports?", "Open Reports from the clinician sidebar, then use View or Download on a generated report."],
    ["How do I mark a case reviewed?", "Open a case from Case management or its report, then select Mark reviewed after clinical review."],
    ["What should I do if analysis fails?", "Review the error message, confirm the model service is available, and retry with a valid, clear image."],
    ["How can I change my password?", "Open Settings, enter your current password and matching new password values, then save."],
    ["How do I contact technical support?", "No support endpoint or address is configured in this deployment; contact the project administrator through the deployment channel."],
  ];
  const visibleFaqs = faqs.filter(([question, answer]) => `${question} ${answer}`.toLowerCase().includes(query.toLowerCase()));
  return <><div className="title-row"><div><p className="eyebrow">Clinical workspace</p><h1>Help &amp; Resources</h1><p className="subtitle">Find guidance, documentation, and support to help you use DermAI effectively.</p></div></div>
    <div className="card help-search"><Search size={16}/><input placeholder="Search help articles and FAQs" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
    <div className="help-grid">
      <div className="card"><h2>Getting started</h2><p>Use the sidebar to open the overview, case queue, image analysis, prediction history, reports, settings, and help resources.</p><p>Upload a valid image, review quality and prediction information, open the generated report, and mark the case reviewed when appropriate.</p></div>
      <div className="card"><h2>Image upload guidelines</h2><p>Use a focused JPEG or PNG up to 5 MB. Use even lighting, avoid glare, shadows, filters, and blur, and keep the affected area visible. Camera capture is available where the browser permits it.</p></div>
      <div className="card"><h2>Case management and reports</h2><p>Open a case to inspect its image, quality result, model output, class probabilities, lesion localization, and PDF report. Review status is stored by the backend.</p></div>
      <div className="card"><h2>Troubleshooting</h2><p>For upload failures, verify the file constraints. For processing failures, retry with a clear image and check that the model service is available. If reports are missing, confirm analysis completed and refresh the Reports page.</p></div>
      <div className="card faq-card"><h2>Frequently asked questions</h2>{visibleFaqs.map(([question, answer]) => <div className="faq-item" key={question}><button type="button" onClick={() => setOpenQuestion(openQuestion === question ? null : question)}><b>{question}</b><span>{openQuestion === question ? "âˆ’" : "+"}</span></button>{openQuestion === question && <p>{answer}</p>}</div>)}{!visibleFaqs.length && <div className="empty">No help articles match your search.</div>}</div>
      <div className="card"><h2>Resources and support</h2><p>Use the sections on this page as the DermAI user guide, image upload guide, prediction interpretation guide, case management guide, and report interpretation guide.</p><p>No support email or contact endpoint is configured. Contact the project administrator through the configured deployment channel.</p><h2>System information</h2><p>DermAI API version 0.1.0.</p></div>
    </div>
  </>;
}

function PredictionHistory() {
  const [predictions, setPredictions] = useState([]);
  useEffect(() => { casesApi.predictions().then((response) => setPredictions(response.data)).catch(() => setPredictions([])); }, []);
  return <><div className="title-row"><div><p className="eyebrow">Clinical workspace</p><h1>Prediction history</h1><p className="subtitle">Stored model outputs for authorized cases.</p></div></div><div className="card cases-card"><div className="table-wrap"><table><thead><tr><th>Case ID</th><th>Model</th><th>Screening result</th><th>Confidence</th><th>Created</th></tr></thead><tbody>{predictions.map((item)=><tr key={item.prediction_id}><td><Link to={`/analysis/${item.case_id}`}>{item.case_id.slice(0,8).toUpperCase()}</Link></td><td>{item.model_name}</td><td>{item.predicted_class}</td><td>{(item.confidence * 100).toFixed(1)}%</td><td>{new Date(item.created_at).toLocaleString()}</td></tr>)}</tbody></table>{!predictions.length&&<div className="empty">No predictions have been stored.</div>}</div></div></>;
}

function ReportsPage() {
  const [reports, setReports] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortOrder, setSortOrder] = useState("newest");
  const [error, setError] = useState("");

  useEffect(() => {
    casesApi.reports()
      .then((response) => setReports(response.data))
      .catch((requestError) => setError(requestError.response?.data?.detail || "Unable to load reports."));
  }, []);

  async function download(caseId) {
    try {
      const response = await casesApi.report(caseId);
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `DermAI_Report_${caseId}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Unable to download this report.");
    }
  }

  const filtered = reports.filter((report) => {
    const matchesQuery = `${report.case_id} ${report.patient_email || ""}`.toLowerCase().includes(query.toLowerCase());
    const matchesCategory = category === "all" || report.predicted_class === category;
    const matchesStatus = status === "all" || report.status === status;
    const reportDate = report.created_at.slice(0, 10);
    const matchesDate = (!dateFrom || reportDate >= dateFrom) && (!dateTo || reportDate <= dateTo);
    return matchesQuery && matchesCategory && matchesStatus && matchesDate;
  });
  const categories = [...new Set(reports.map((report) => report.predicted_class))];
  const sortedReports = [...filtered].sort((a, b) => {
    const difference = new Date(a.created_at) - new Date(b.created_at);
    return sortOrder === "newest" ? -difference : difference;
  });
  const today = new Date().toISOString().slice(0, 10);
  const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const generatedToday = reports.filter((report) => report.created_at.slice(0, 10) === today).length;
  const generatedThisWeek = reports.filter((report) => new Date(report.created_at) >= weekStart).length;

  return <><div className="title-row"><div><p className="eyebrow">Clinical workspace</p><h1>Reports</h1><p className="subtitle">Previously generated analysis reports and their associated cases.</p></div></div>
    {error && <div className="error">{error}</div>}
    <section className="metrics report-metrics"><div className="metric blue"><span>Total reports</span><b>{reports.length}</b><small>Generated analyses</small></div><div className="metric ice"><span>Generated today</span><b>{generatedToday}</b><small>Reports created today</small></div><div className="metric cream"><span>This week</span><b>{generatedThisWeek}</b><small>Last seven days</small></div><div className="metric lilac"><span>Available</span><b>{filtered.length}</b><small>Matching current filters</small></div></section>
    <div className="card cases-card"><div className="filters">
      <input placeholder="Search case or patient email" value={query} onChange={(event) => setQuery(event.target.value)} />
      <select value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All predictions</option>{categories.map((item) => <option key={item} value={item}>{diseaseInfo[item]?.name || item}</option>)}</select>
      <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="UPLOADED">Awaiting review</option><option value="REVIEWED">Reviewed</option></select>
      <label>From <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label><label>To <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
      <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
    </div><div className="table-wrap"><table><thead><tr><th>Report</th><th>Patient</th><th>Prediction</th><th>Confidence</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>{sortedReports.map((report) => <tr key={report.prediction_id}><td>{report.prediction_id.slice(0, 8).toUpperCase()}<br/><small>{report.case_id.slice(0, 8)}</small></td><td>{report.patient_email || "Not associated"}</td><td>{diseaseInfo[report.predicted_class]?.name || report.predicted_class}</td><td>{(report.confidence * 100).toFixed(1)}%</td><td><span className={`pill ${report.status === "REVIEWED" ? "good" : "pending"}`}>{report.status}</span></td><td>{new Date(report.created_at).toLocaleString()}</td><td><Link to={`/analysis/${report.case_id}`}>View</Link>{" "}<button className="text-button" onClick={() => download(report.case_id)}>Download</button></td></tr>)}</tbody></table>{!sortedReports.length && <div className="empty">No matching generated reports.</div>}</div></div>
  </>;
}

function ConfidenceBars({ prediction }) {
  const probabilities = prediction.probabilities || {};
  const entries = Object.keys(diseaseInfo)
    .map((code) => ({
      code,
      value: Number(probabilities[code] || 0),
      ...diseaseInfo[code],
    }))
    .sort((a, b) => b.value - a.value);
  const hasProbabilities = entries.some((entry) => entry.value > 0);

  return <div className="confidence-card">
    <div className="card-heading">
      <div><h3>Six-class classification confidence</h3><p>Actual model probabilities, sorted highest to lowest</p></div>
    </div>
    {hasProbabilities ? entries.map((entry, index) => <div className={`confidence-row ${index === 0 ? "top-confidence" : ""}`} key={entry.code}>
      <div className="confidence-label"><span>{entry.name}</span><b>{entry.code}</b><strong>{(entry.value * 100).toFixed(1)}%</strong></div>
      <div className="confidence-track"><span style={{ width: `${entry.value * 100}%`, background: index === 0 ? "#6259d8" : entry.color }} /></div>
    </div>) : <div className="empty">Class probabilities were not stored for this case.</div>}
  </div>;
}

function PatientResult() {
  const { id } = useParams();

  const [data, setData] = useState(null);
  const [quality, setQuality] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [error, setError] = useState("");
  const [uploadedImageUrl, setUploadedImageUrl] = useState("");
  const [imageError, setImageError] = useState("");
  const { downloadReport, reportStatus, reportError } = useReportDownload(id);

  const [gradcamUrl, setGradcamUrl] = useState("");
  const [gradcamLoading, setGradcamLoading] = useState(false);
  const [gradcamError, setGradcamError] = useState("");

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      casesApi.get(id),
      casesApi.quality(id),
      casesApi.prediction(id),
    ])
      .then(([caseResponse, qualityResponse, predictionResponse]) => {
        if (cancelled) return;

        setData(caseResponse.data);
        setQuality(qualityResponse.data);
        setPrediction(predictionResponse.data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            "Unable to load this result."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);
  useEffect(() => {
  let cancelled = false;
  let objectUrl = "";

  casesApi.image(id)
    .then((response) => {
      const url = URL.createObjectURL(response.data);

      if (cancelled) {
        URL.revokeObjectURL(url);
        return;
      }

      objectUrl = url;
      setUploadedImageUrl(url);
    })
    .catch(() => {
      if (!cancelled) {
        setImageError("Unable to load the uploaded image.");
      }
    });

  return () => {
    cancelled = true;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}, [id]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";

    setGradcamLoading(true);
    setGradcamError("");

    casesApi.gradcam(id)
      .then((response) => {
        const url = URL.createObjectURL(response.data);

        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }

        objectUrl = url;
        setGradcamUrl(url);
      })
      .catch((err) => {
        if (!cancelled) {
          setGradcamError(
            err.response?.data?.detail ||
            "Unable to generate the attention map."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setGradcamLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  if (error) return <div className="error-panel">{error}</div>;

  if (!data || !prediction) {
    return <div className="loading">Loading your resultâ€¦</div>;
  }

  return (
    <>
      <div className="title-row">
        <div>
          <p className="eyebrow">My results / {id.slice(0, 8)}</p>
          <h1>Analysis result</h1>
          <p className="subtitle">
            This information is screening support, not a medical diagnosis.
          </p>
        </div>
        <div className="actions">
          <button className="primary" onClick={downloadReport} disabled={Boolean(reportStatus && reportStatus.endsWith("â€¦"))}>
            â†“ {reportStatus || "Download PDF report"}
          </button>
        </div>
      </div>
      {reportError && <div className="error">{reportError}</div>}

      <div className="patient-result-grid">
        <div className="card patient-image">
          <h2>Your uploaded image</h2>
          {uploadedImageUrl ? (
  <img
    src={uploadedImageUrl}
    alt="Your uploaded skin image"
  />
) : (
  <p className="muted">
    {imageError || "Loading uploaded imageâ€¦"}
  </p>
)}
          <p className="muted">Case ID: {id}</p>
        </div>

        <div className="card patient-result-card">
          <h2>AI screening result</h2>
          <span className="pill good">{data.status}</span>

          <h3>{diseaseInfo[prediction.predicted_class]?.name || prediction.predicted_class}</h3>
          <span className="disease-code">{prediction.predicted_class}</span>
          <p className="muted">Model: {prediction.model_name}</p>

          <p>
            <b>{(prediction.confidence * 100).toFixed(1)}%</b>
            {" "}model confidence
          </p>

          <div className="quality-block">
            <h3>Screening interpretation</h3>
            <p className="muted">This AI-assisted result is not a confirmed diagnosis. Discuss any concerning finding with a qualified dermatologist.</p>
          </div>

          <div className="quality-block">
            <h3>Image quality</h3>
            {quality && <Quality data={quality} />}
          </div>

        </div>
      </div>

      <ConfidenceBars prediction={prediction} />

      <div className="card gradcam-patient-card">
        <h2>Grad-CAM attention map</h2>
        <p className="muted">
          Visual explanation of image regions that influenced the model prediction.
        </p>

        {gradcamLoading && (
          <div className="loading">
            Generating Grad-CAM attention mapâ€¦
          </div>
        )}

        {gradcamError && (
          <div className="error">{gradcamError}</div>
        )}

        {gradcamUrl && (
          <>
            <img
              className="gradcam-image"
              src={gradcamUrl}
              alt="Grad-CAM attention map overlay"
            />
            <p className="caption">
              Highlighted regions indicate areas that influenced the model output.
              This is an experimental visualization, not a clinical explanation.
            </p>
          </>
        )}
      </div>

      <div className="patient-disclaimer">
        DermAI provides AI-assisted skin screening for educational and research
        purposes. It is not a medical diagnosis and cannot replace professional
        medical evaluation. Consult a qualified dermatologist for diagnosis
        and treatment.
      </div>
    </>
  );
}


function AdminDashboard() {
  const [data, setData] = useState(null);
  useEffect(() => { adminApi.overview().then((response) => setData(response.data)).catch(() => setData({error: "Unable to load admin metrics."})); }, []);
  if (!data) return <div className="loading">Loading platform overviewâ€¦</div>;
  if (data.error) return <div className="error-panel">{data.error}</div>;
  const metrics = [["Registered users",data.total_users,"blue"],["Clinicians",data.total_clinicians,"cream"],["Patients",data.total_patients,"ice"],["Image analyses",data.total_analyses,"lilac"],["Pending cases",data.pending_cases,"cream"],["Completed analyses",data.completed_analyses,"blue"]];
  const maxRegistration = Math.max(...data.user_registration_activity.map((item) => item.count), 1);
  return <><div className="title-row"><div><p className="eyebrow">Admin workspace</p><h1>Platform overview</h1><p className="subtitle">Monitor users, cases, and model evaluation data.</p></div></div><section className="metrics admin-metrics">{metrics.map(([title,value,color])=><div className={`metric ${color}`} key={title}><span>{title}</span><b>{value}</b><small>Live database count</small></div>)}</section><div className="admin-grid"><div className="card chart-card"><div className="card-heading"><div><h2>User registration activity</h2><p>Registrations recorded in SQLite</p></div></div><div className="admin-bars">{data.user_registration_activity.map((item)=><div key={item.day} title={`${item.day}: ${item.count}`} style={{height:`${Math.max(8,item.count / maxRegistration * 130)}px`}}/>)}</div></div><div className="card admin-list"><h2>Recent platform activity</h2>{data.recent_activity.length ? data.recent_activity.map((item)=><p key={item.case_id}><b>{item.case_id.slice(0,8)}</b><span>{item.status}</span><small>{new Date(item.created_at).toLocaleString()}</small></p>) : <div className="empty">No case activity recorded.</div>}</div></div><div className="card cases-card"><div className="card-heading"><div><h2>Recent user registrations</h2><p>Latest accounts in the platform</p></div><Link to="/admin/users">View all users â†’</Link></div><div className="table-wrap"><table><thead><tr><th>Email</th><th>Role</th><th>Registered</th></tr></thead><tbody>{data.recent_users.map((user)=><tr key={user.user_id}><td>{user.email}</td><td><span className="pill good">{user.role}</span></td><td>{new Date(user.created_at).toLocaleString()}</td></tr>)}</tbody></table></div></div></>;
}

function AdminUsers() {
  const [users, setUsers] = useState([]); const [query, setQuery] = useState(""); const [role, setRole] = useState("all");
  useEffect(() => { adminApi.users().then((response) => setUsers(response.data)); }, []);
  const filtered = users.filter((user) => (role === "all" || user.role === role) && user.email.toLowerCase().includes(query.toLowerCase()));
  return <><div className="title-row"><div><p className="eyebrow">Admin workspace</p><h1>User management</h1><p className="subtitle">View registered accounts and assigned roles.</p></div></div><div className="card cases-card"><div className="filters"><input placeholder="Search by email" value={query} onChange={(event) => setQuery(event.target.value)}/><select value={role} onChange={(event) => setRole(event.target.value)}><option value="all">All roles</option><option value="admin">Admin</option><option value="clinician">Clinician</option><option value="patient">Patient</option></select></div><div className="table-wrap"><table><thead><tr><th>Email</th><th>Role</th><th>User ID</th><th>Registered</th></tr></thead><tbody>{filtered.map((user)=><tr key={user.user_id}><td>{user.email}</td><td><span className="pill good">{user.role}</span></td><td>{user.user_id.slice(0,8)}</td><td>{new Date(user.created_at).toLocaleString()}</td></tr>)}</tbody></table></div></div></>;
}

function AdminClinicians() {
  const [clinicians, setClinicians] = useState([]);
  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    adminApi.clinicians()
      .then((response) => setClinicians(response.data))
      .catch((requestError) => setError(requestError.response?.data?.detail || "Unable to load clinician accounts."))
      .finally(() => setLoading(false));
  }, []);

  async function approve(userId) {
    setError("");
    setMessage("");
    setApproving(userId);
    try {
      const response = await adminApi.approveClinician(userId);
      setClinicians((current) => current.map((clinician) =>
        clinician.user_id === userId
          ? { ...clinician, approval_status: response.data.approval_status }
          : clinician
      ));
      setMessage("Clinician account approved.");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Unable to approve this clinician.");
    } finally {
      setApproving("");
    }
  }

  return <>
    <div className="title-row"><div><p className="eyebrow">Admin workspace</p><h1>Clinician management</h1><p className="subtitle">Review pending clinician access requests before granting workspace privileges.</p></div></div>
    {message && <div className="success" role="status">{message}</div>}
    {error && <div className="error" role="alert">{error}</div>}
    <div className="card cases-card"><div className="table-wrap"><table>
      <thead><tr><th>Clinician</th><th>Email</th><th>Approval status</th><th>Registered</th><th>Action</th></tr></thead>
      <tbody>{clinicians.map((clinician) => <tr key={clinician.user_id}>
        <td>{clinician.display_name || "â€”"}</td><td>{clinician.email}</td>
        <td><span className={`pill ${clinician.approval_status === "approved" ? "good" : "pending"}`}>{clinician.approval_status}</span></td>
        <td>{new Date(clinician.created_at).toLocaleDateString()}</td>
        <td>{clinician.approval_status === "pending"
          ? <button className="text-button" disabled={approving === clinician.user_id} onClick={() => approve(clinician.user_id)}>{approving === clinician.user_id ? "Approvingâ€¦" : "Approve access"}</button>
          : "â€”"}</td>
      </tr>)}</tbody>
    </table>{loading ? <div className="loading">Loading clinician accountsâ€¦</div> : !clinicians.length ? <div className="empty">No clinician accounts have registered.</div> : null}</div></div>
  </>;
}

function AdminModels() {
  const [models, setModels] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    adminApi.modelPerformance()
      .then((response) => setModels(response.data))
      .catch((requestError) => setError(requestError.response?.data?.detail || "Unable to load model evaluation reports."));
  }, []);
  const metrics = [
    ["Accuracy", "accuracy"],
    ["Precision", "macro_precision"],
    ["Recall / Sensitivity", "macro_recall"],
    ["Macro F1-score", "macro_f1"],
    ["AUC-ROC", "macro_auc_roc_ovr"],
  ];

  if (error) return <div className="error-panel">{error}</div>;
  if (!models) return <div className="loading">Loading model evaluation reportsâ€¦</div>;
  const selectedModel = models.find((model) => model.selected);

  return <>
    <div className="title-row"><div><p className="eyebrow">Admin workspace</p><h1>Model performance</h1><p className="subtitle">Actual metrics from the existing PAD-UFES-20 test reports.</p></div></div>
    <div className="model-summary">
      <div><span className="model-summary-label">Current inference model</span><h2>{selectedModel?.model || "Not configured"}</h2><p>{selectedModel ? `${selectedModel.architecture} model used for new image predictions.` : "The inference model could not be matched to the evaluation reports."}</p></div>
      <span className="selected-model-badge"><ShieldCheck size={16}/> Selected for inference</span>
    </div>
    <section className="card model-chart-card" aria-label="Model comparison chart">
      <div className="card-heading"><div><h2>Model comparison</h2><p>Reported test metrics; bar lengths use a 0â€“100% scale.</p></div></div>
      <div className="model-chart-legend">{models.map((model) => <span key={model.model}><i className={model.selected ? "legend-selected" : "legend-alternative"}></i>{model.model}</span>)}</div>
      <div className="model-chart">{metrics.map(([label, key]) => <div className="model-chart-row" key={key}>
        <b>{label}</b>
        <div className="model-chart-bars">{models.map((model) => {
          const value = Number(model[key]);
          return <div className="model-bar-line" key={model.model}>
            <span>{model.model}</span><div className="model-bar-track"><i className={model.selected ? "model-bar-selected" : "model-bar-alternative"} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></div>
            <b>{(value * 100).toFixed(2)}%</b>
          </div>;
        })}</div>
      </div>)}</div>
    </section>
    <div className="model-performance-grid">{models.map((model) => <article className={`model-performance-card ${model.selected ? "is-selected" : ""}`} key={model.model}>
      <div className="model-card-heading"><div><span className="landing-eyebrow">{model.architecture}{model.variant ? ` Â· ${model.variant}` : ""}</span><h2>{model.model}</h2></div>{model.selected && <span className="selected-model-badge"><ShieldCheck size={15}/> Currently selected</span>}</div>
      <div className="model-metric-grid">{metrics.map(([label, key]) => <div className="model-metric" key={key}><span>{label}</span><b>{(Number(model[key]) * 100).toFixed(2)}%</b></div>)}</div>
      <p className="model-evaluation-meta">{model.test_images} held-out test images Â· best checkpoint epoch {model.checkpoint_epoch}</p>
      {model.warning && <p className="model-report-warning">{model.warning}</p>}
      {model.confusion_matrix?.length > 1 && <details className="confusion-details">
        <summary>View confusion matrix</summary>
        <div className="table-wrap"><table className="confusion-table"><thead><tr>{model.confusion_matrix[0].map((cell, index) => <th key={`${cell}-${index}`}>{cell}</th>)}</tr></thead><tbody>{model.confusion_matrix.slice(1).map((row, rowIndex) => <tr key={`${row[0]}-${rowIndex}`}>{row.map((cell, index) => index === 0 ? <th key={`${cell}-${index}`}>{cell}</th> : <td key={`${cell}-${index}`}>{cell}</td>)}</tr>)}</tbody></table></div>
      </details>}
    </article>)}</div>
  </>;
}

function AdminReports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { adminApi.overview().then((response) => setData(response.data)).catch((requestError) => setError(requestError.response?.data?.detail || "Unable to load analytics.")); }, []);
  function exportCsv() {
    if (!data) return;
    const rows = [["Metric", "Value"], ["Registered users", data.total_users], ["Clinicians", data.total_clinicians], ["Patients", data.total_patients], ["Image analyses", data.total_analyses], ["Pending cases", data.pending_cases], ["Completed analyses", data.completed_analyses]];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a"); link.href = url; link.download = "dermai-analytics.csv"; link.click(); URL.revokeObjectURL(url);
  }
  if (error) return <div className="error-panel">{error}</div>;
  if (!data) return <div className="loading">Loading analyticsâ€¦</div>;
  const maxTrend = Math.max(...(data.analysis_activity || []).map((item) => item.count), 1);
  return <><div className="title-row"><div><p className="eyebrow">Admin workspace</p><h1>Reports &amp; Analytics</h1><p className="subtitle">Database-driven platform activity and case analytics.</p></div><button className="secondary" onClick={exportCsv}>â†“ Export CSV</button></div><section className="metrics admin-metrics">{[["Registered users", data.total_users], ["Clinicians", data.total_clinicians], ["Patients", data.total_patients], ["Image analyses", data.total_analyses], ["Pending cases", data.pending_cases], ["Completed analyses", data.completed_analyses]].map(([label, value], index) => <div className={`metric ${index % 2 ? "cream" : "ice"}`} key={label}><span>{label}</span><b>{value}</b><small>Live database count</small></div>)}</section><div className="admin-grid"><div className="card chart-card"><div className="card-heading"><div><h2>Image analysis trends</h2><p>Cases recorded by day</p></div></div><div className="admin-bars">{(data.analysis_activity || []).map((item) => <div key={item.day} title={`${item.day}: ${item.count}`} style={{ height: `${Math.max(8, item.count / maxTrend * 130)}px` }} />)}</div></div><div className="card admin-list"><h2>Case status distribution</h2>{(data.case_status_distribution || []).map((item) => <p key={item.status}><b>{item.status}</b><span>{item.count}</span></p>)}</div></div><div className="dashboard-grid"><div className="card admin-list"><h2>Prediction categories</h2>{(data.disease_distribution || []).map((item) => <p key={item.predicted_class}><b>{diseaseInfo[item.predicted_class]?.name || item.predicted_class}</b><span>{item.count}</span></p>)}</div><div className="card admin-list"><h2>Clinician activity</h2>{(data.clinician_activity || []).map((item) => <p key={item.user_id}><b>{item.email}</b><span>{item.case_count} cases</span></p>)}<h2 className="section-heading">Patient activity</h2>{(data.patient_activity || []).map((item) => <p key={item.user_id}><b>{item.email}</b><span>{item.case_count} cases</span></p>)}</div></div></>;
}

function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [filters, setFilters] = useState({ search: "", role: "", action: "" });
  const [error, setError] = useState("");
  useEffect(() => {
    adminApi.auditLogs(filters).then((response) => setLogs(response.data)).catch((requestError) => setError(requestError.response?.data?.detail || "Unable to load audit logs."));
  }, [filters]);
  return <><div className="title-row"><div><p className="eyebrow">Admin workspace</p><h1>Audit Logs</h1><p className="subtitle">Immutable platform activity records.</p></div></div>{error && <div className="error">{error}</div>}<div className="card cases-card"><div className="filters"><input placeholder="Search activity, user, or case" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} /><select value={filters.role} onChange={(event) => setFilters({ ...filters, role: event.target.value })}><option value="">All roles</option><option value="admin">Admin</option><option value="clinician">Clinician</option><option value="patient">Patient</option></select><input placeholder="Action e.g. LOGIN" value={filters.action} onChange={(event) => setFilters({ ...filters, action: event.target.value })} /></div><div className="table-wrap"><table><thead><tr><th>Activity ID</th><th>User</th><th>Role</th><th>Action</th><th>Case</th><th>Status</th><th>Timestamp</th></tr></thead><tbody>{logs.map((log) => <tr key={log.activity_id}><td>{log.activity_id.slice(0, 8)}</td><td>{log.user_id || "System"}</td><td>{log.role || "â€”"}</td><td>{log.action}</td><td>{log.case_id ? log.case_id.slice(0, 8) : "â€”"}</td><td>{log.status}</td><td>{new Date(log.created_at).toLocaleString()}</td></tr>)}</tbody></table>{!logs.length && <div className="empty">No audit activity matches these filters.</div>}</div></div></>;
}

function AdminPlaceholder({ title }) {
  if (title === "Reports & analytics") return <AdminReports />;
  if (title === "Reports") return <ReportsPage />;
  if (title === "Audit logs") return <AuditLogs />;
  if (title === "Settings") return <RoleSettings admin={localStorage.getItem("dermai_role") === "admin"} />;
  if (title === "Help & resources") return <HelpPage />;
  if (title === "Model insights") return <Navigate to="/admin/models" replace />;
  return <Placeholder title={title} />;
}

function roleHome(role) {
  if (role === "admin") return "/admin";
  if (role === "patient") return "/patient";
  if (role === "clinician") return "/clinician";
  return "/";
}

function RoleOnly({ role, children }) {
  const currentRole = localStorage.getItem("dermai_role");
  return currentRole === role ? children : <Navigate to={roleHome(currentRole)} replace/>;
}

function App() {
  return <Routes>
    <Route path="/" element={<LandingPage/>}/>
    <Route path="/login" element={<AuthPage/>}/>
    <Route path="/register" element={<RegistrationPage/>}/>
    <Route element={<RequireAuth/>}>
      <Route element={<AdminShell/>}>
        <Route path="/admin" element={<RoleOnly role="admin"><AdminDashboard/></RoleOnly>}/>
        <Route path="/admin/users" element={<RoleOnly role="admin"><AdminUsers/></RoleOnly>}/>
        <Route path="/admin/models" element={<RoleOnly role="admin"><AdminModels/></RoleOnly>}/>
        <Route path="/admin/clinicians" element={<RoleOnly role="admin"><AdminClinicians/></RoleOnly>}/>
        <Route path="/admin/patients" element={<RoleOnly role="admin"><AdminUsers/></RoleOnly>}/>
        <Route path="/admin/cases" element={<RoleOnly role="admin"><CasesPage/></RoleOnly>}/>
        <Route path="/admin/reports" element={<RoleOnly role="admin"><AdminPlaceholder title="Reports & analytics"/></RoleOnly>}/>
        <Route path="/admin/audit" element={<RoleOnly role="admin"><AdminPlaceholder title="Audit logs"/></RoleOnly>}/>
        <Route path="/admin/settings" element={<RoleOnly role="admin"><AdminPlaceholder title="Settings"/></RoleOnly>}/>
      </Route>
      <Route element={<PatientShell/>}>
        <Route path="/patient" element={<RoleOnly role="patient"><PatientDashboard/></RoleOnly>}/>
        <Route path="/patient/new-analysis" element={<RoleOnly role="patient"><PatientUpload/></RoleOnly>}/>
        <Route path="/patient/history" element={<RoleOnly role="patient"><PatientHistory/></RoleOnly>}/>
        <Route path="/patient/results/:id" element={<RoleOnly role="patient"><PatientResult/></RoleOnly>}/>
        <Route path="/patient/reports" element={<RoleOnly role="patient"><PatientReports/></RoleOnly>}/>
        <Route path="/patient/notifications" element={<RoleOnly role="patient"><PatientNotifications/></RoleOnly>}/>
        <Route path="/patient/profile" element={<RoleOnly role="patient"><PatientProfile/></RoleOnly>}/>
        <Route path="/patient/help" element={<RoleOnly role="patient"><PatientHelp/></RoleOnly>}/>
        <Route path="/patient/settings" element={<RoleOnly role="patient"><PatientSettings/></RoleOnly>}/>
      </Route>
      <Route element={<Shell/>}>
        <Route path="/clinician" element={<RoleOnly role="clinician"><Dashboard/></RoleOnly>}/>
        <Route path="/cases" element={<RoleOnly role="clinician"><CasesPage/></RoleOnly>}/>
        <Route path="/upload" element={<RoleOnly role="clinician"><UploadPage/></RoleOnly>}/>
        <Route path="/analysis/:id" element={<RoleOnly role="clinician"><AnalysisPage/></RoleOnly>}/>
        <Route path="/history" element={<RoleOnly role="clinician"><PredictionHistory/></RoleOnly>}/>
        <Route path="/reports" element={<RoleOnly role="clinician"><ReportsPage/></RoleOnly>}/>
        <Route path="/clinician/reports" element={<RoleOnly role="clinician"><ReportsPage/></RoleOnly>}/>
        <Route path="/settings" element={<RoleOnly role="clinician"><RoleSettings/></RoleOnly>}/>
        <Route path="/clinician/settings" element={<RoleOnly role="clinician"><RoleSettings/></RoleOnly>}/>
        <Route path="/help" element={<RoleOnly role="clinician"><HelpPage/></RoleOnly>}/>
        <Route path="/clinician/help" element={<RoleOnly role="clinician"><HelpPage/></RoleOnly>}/>
        <Route path="/insights" element={<Navigate to="/clinician" replace/>}/>
      </Route>
    </Route>
  </Routes>;
}
function CasesPage() { const [cases,setCases]=useState([]); useEffect(()=>{casesApi.list().then(r=>setCases(r.data));},[]); return <><div className="title-row"><div><p className="eyebrow">Clinical workspace</p><h1>Case management</h1><p className="subtitle">Review uploaded cases and open an analysis workspace.</p></div><Link className="primary" to="/upload">+ New analysis</Link></div><CasesTable cases={cases}/></>; }
export default App;
