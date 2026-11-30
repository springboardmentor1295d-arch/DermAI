import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart2,
  Bell,
  GitCompare,
  Layers,
  LogOut,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Upload,
  User,
} from "lucide-react";
import { listCases } from "../api/cases.js";
import { useAuth } from "../auth.jsx";

export default function Layout({ children }) {
  const navigate = useNavigate();
  const { signedIn, email, role, isDoctor, isAdmin, isPatient, doctorId, fullName, setSession } = useAuth();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    let timer;
    async function checkPending() {
      if (signedIn && (isDoctor || isAdmin)) {
        try {
          const res = await listCases();
          const pending = res.items?.filter((c) => c.status === "analyzed" || c.status === "uploaded") || [];
          setPendingCount(pending.length);
        } catch {}
      }
    }
    checkPending();
    if (signedIn && (isDoctor || isAdmin)) {
      timer = setInterval(checkPending, 8000); // live polling for clinician/admin queue
    }
    return () => clearInterval(timer);
  }, [signedIn, isDoctor, isAdmin]);

  function onLogout() {
    setSession(null);
    navigate("/login");
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-header-row">
          <Link to={signedIn ? "/dashboard" : "/login"} className="brand">
            <div className="brand-icon">
              <Activity size={18} />
            </div>
            <span>DermAI</span>
            <span className="brand-badge">Clinical AI</span>
          </Link>

          {signedIn && (
            <div
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                padding: "4px 12px",
                borderRadius: "9999px",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                letterSpacing: "0.03em",
                background: isAdmin
                  ? "rgba(245, 158, 11, 0.15)"
                  : isDoctor
                  ? "rgba(139, 92, 246, 0.15)"
                  : "rgba(6, 182, 212, 0.15)",
                color: isAdmin
                  ? "var(--accent-amber)"
                  : isDoctor
                  ? "var(--accent-purple)"
                  : "var(--accent-cyan)",
                border: `1px solid ${
                  isAdmin
                    ? "rgba(245, 158, 11, 0.4)"
                    : isDoctor
                    ? "rgba(139, 92, 246, 0.4)"
                    : "rgba(6, 182, 212, 0.4)"
                }`,
              }}
            >
              {isAdmin ? (
                <>
                  <ShieldCheck size={14} />
                  <span>ADMINISTRATOR MODE</span>
                </>
              ) : isDoctor ? (
                <>
                  <Stethoscope size={14} />
                  <span>DOCTOR MODE {doctorId ? `• ID: ${doctorId}` : "• VERIFIED"}</span>
                </>
              ) : (
                <>
                  <User size={14} />
                  <span>PATIENT MODE</span>
                </>
              )}
            </div>
          )}
        </div>

        {signedIn ? (
          <>
            <nav className="nav-links">
              <NavLink
                to="/dashboard"
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                <BarChart2 size={16} />
                <span>
                  {isAdmin
                    ? "Admin Console"
                    : isDoctor
                    ? "Doctor Station"
                    : "Dashboard"}
                </span>
              </NavLink>

              {/* Upload is ONLY for patients, NOT for clinicians or admin */}
              {isPatient && (
                <NavLink
                  to="/upload"
                  className={({ isActive }) => (isActive ? "active" : "")}
                >
                  <Upload size={16} />
                  <span>Scan Lesion</span>
                </NavLink>
              )}

              <NavLink
                to="/cases"
                className={({ isActive }) => (isActive ? "active" : "")}
                style={{ position: "relative" }}
              >
                <Layers size={16} />
                <span>
                  {isAdmin
                    ? "All Cases & Audits"
                    : isDoctor
                    ? "Approval Queue"
                    : "My Cases"}
                </span>
                {(isDoctor || isAdmin) && pendingCount > 0 && (
                  <span
                    style={{
                      background: "var(--accent-rose)",
                      color: "#fff",
                      fontSize: "0.7rem",
                      padding: "1px 6px",
                      borderRadius: "9999px",
                      fontWeight: 700,
                      marginLeft: "4px",
                    }}
                    title={`${pendingCount} cases awaiting clinician approval`}
                  >
                    {pendingCount}
                  </span>
                )}
              </NavLink>

              <NavLink
                to="/compare"
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                <GitCompare size={16} />
                <span>Compare</span>
              </NavLink>

              <NavLink
                to="/models"
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                <Activity size={16} />
                <span>AI Models</span>
              </NavLink>
            </nav>

            <div className="nav-user">
              <div className="user-pill" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                {isAdmin ? (
                  <Shield size={14} color="var(--accent-amber)" />
                ) : isDoctor ? (
                  <Stethoscope size={14} color="var(--accent-purple)" />
                ) : (
                  <User size={14} color="var(--accent-cyan)" />
                )}
                <span style={{ fontWeight: 600 }}>{fullName || email || (isAdmin ? "Admin" : isDoctor ? "Doctor" : "Patient")}</span>
              </div>

              <button
                type="button"
                className="btn-logout"
                onClick={onLogout}
                title="Log out"
              >
                <LogOut size={16} style={{ display: "inline", marginRight: "4px" }} />
                Log out
              </button>
            </div>
          </>
        ) : (
          <nav className="nav-links">
            <NavLink
              to="/login"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              Sign In Portal
            </NavLink>
          </nav>
        )}
      </header>

      <main className="content">{children}</main>

      <footer className="foot">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", marginBottom: "4px" }}>
          <ShieldAlert size={15} color="#f59e0b" />
          <strong style={{ color: "#f8fafc" }}>DermAI Integrated Clinical Decision-Support System</strong>
        </div>
        <p>
          Linked Patient Scanning & Clinician Sign-Off Workflow.
          PAD-UFES-20 Dataset (MobileNetV3-Large & EfficientNet-B0) with Grad-CAM explainability.
        </p>
      </footer>
    </div>
  );
}
