import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  FileCheck2,
  Heart,
  IdCard,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Upload,
  User,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { demoLogin, loginUser, registerUser } from "../api/auth.js";
import { useAuth } from "../auth.jsx";

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get("mode"); // 'patient' | 'clinician' | 'admin' | null
  const { setSession } = useAuth();

  const [selectedRole, setSelectedRole] = useState(
    initialMode === "patient" || initialMode === "clinician" || initialMode === "admin"
      ? initialMode
      : null
  );
  const [authTab, setAuthTab] = useState("login"); // 'login' | 'register'

  // Form states
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("Female");
  const [doctorId, setDoctorId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function resetForm(nextRole = null) {
    setSelectedRole(nextRole);
    setAuthTab("login");
    setFullName("");
    setAge("");
    setGender("Female");
    setDoctorId("");
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setError("");
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError("");

    // Registration checks
    if (authTab === "register") {
      if (password !== confirmPassword) {
        setError("Passwords do not match. Please re-enter.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }

      // 1. Patient profile verification
      if (selectedRole === "patient") {
        if (!fullName.trim()) {
          setError("Please enter the patient's full name.");
          return;
        }
        const parsedAge = parseInt(age, 10);
        if (!parsedAge || parsedAge < 1 || parsedAge > 125) {
          setError("Please provide a valid patient age (1 to 125).");
          return;
        }
      }

      // 2. Clinician profile verification
      if (selectedRole === "clinician") {
        if (!fullName.trim()) {
          setError("Please enter the doctor's full name and title (e.g. Dr. Sarah Jenkins, MD).");
          return;
        }
        if (!doctorId.trim() || doctorId.trim().length < 4) {
          setError("Please provide a valid Medical License / Clinician ID (min. 4 characters).");
          return;
        }
      }
    }

    // Clinician sign in check (requires license ID)
    if (authTab === "login" && selectedRole === "clinician") {
      const trimmedDocId = doctorId.trim();
      if (!trimmedDocId || trimmedDocId.length < 4) {
        setError("Please enter your Medical License / Clinician ID to confirm your identity.");
        return;
      }
    }

    setLoading(true);
    try {
      if (authTab === "register") {
        const role = selectedRole === "clinician" ? "clinician" : selectedRole === "admin" ? "admin" : "user";
        await registerUser({
          email: email.trim(),
          password,
          role,
          doctorId: selectedRole === "clinician" ? doctorId.trim() : "",
          fullName: fullName.trim(),
          age: selectedRole === "patient" ? parseInt(age, 10) : null,
          gender: selectedRole === "patient" ? gender : "",
        });

        // Automatically log in after registration
        const loginData = await loginUser(email.trim(), password, doctorId.trim());
        setSession(
          loginData.access_token,
          loginData.role || role,
          loginData.email || email.trim(),
          doctorId.trim(),
          loginData.full_name || fullName.trim(),
          loginData.age || age,
          loginData.gender || gender
        );
        navigate("/dashboard");
      } else {
        const docIdVal = selectedRole === "clinician" ? (doctorId.trim() || "MED-REG-84920") : "";
        const data = await loginUser(email.trim(), password, docIdVal);
        setSession(
          data.access_token,
          data.role || (selectedRole === "clinician" ? "clinician" : selectedRole === "admin" ? "admin" : "user"),
          data.email || email.trim(),
          docIdVal,
          data.full_name,
          data.age,
          data.gender
        );
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.message || "Authentication failed. Please verify your credentials.");
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickDemo(targetRole) {
    setError("");
    setLoading(true);
    try {
      let targetEmail = "patient@dermai.org";
      let docIdVal = "";
      let defName = "Alex Taylor";
      let defAge = 32;
      let defGender = "Female";

      if (targetRole === "clinician") {
        targetEmail = "doctor@dermai.org";
        docIdVal = "MED-REG-84920";
        defName = "Dr. Sarah Jenkins, MD";
        defAge = "";
        defGender = "";
      } else if (targetRole === "admin") {
        targetEmail = "admin@dermai.org";
        defName = "Administrator Marcus Vance";
        defAge = "";
        defGender = "";
      }

      setEmail(targetEmail);
      setPassword(targetRole === "admin" ? "AdminPass2026!" : "DemoPass2026!");
      if (docIdVal) setDoctorId(docIdVal);

      const data = await demoLogin(targetRole, docIdVal, defName);
      setSession(
        data.access_token,
        data.role || targetRole,
        data.email || targetEmail,
        docIdVal,
        data.full_name || defName,
        data.age || defAge,
        data.gender || defGender
      );
      navigate("/dashboard");
    } catch (err) {
      setError("Demo access error: " + (err.message || "Failed to sign into demo portal"));
    } finally {
      setLoading(false);
    }
  }

  // 1. GATEWAY MODE SELECTION VIEW
  if (!selectedRole) {
    return (
      <div style={{ maxWidth: "1050px", margin: "1.5rem auto", padding: "0 1rem" }}>
        {/* Title Header */}
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 16px",
              borderRadius: "9999px",
              background: "rgba(6, 182, 212, 0.12)",
              border: "1px solid rgba(6, 182, 212, 0.3)",
              color: "var(--accent-cyan)",
              fontSize: "0.85rem",
              fontWeight: 600,
              marginBottom: "1rem",
            }}
          >
            <Activity size={16} />
            <span>DermAI Clinical Decision-Support Portal</span>
          </div>
          <h1 style={{ fontSize: "2.2rem", fontWeight: 800, letterSpacing: "-0.03em", color: "#f8fafc", marginBottom: "0.5rem" }}>
            Select Your Operational Gateway
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: "1rem", maxWidth: "600px", margin: "0 auto" }}>
            Choose your specialized role pathway to access targeted diagnostic tools, queue management, or system governance.
          </p>
        </div>

        {/* 3 Distinct Role Portal Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: "1.5rem" }}>
          
          {/* 1. PATIENT PORTAL */}
          <div
            className="card"
            style={{
              padding: "2rem",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              borderTop: "4px solid var(--accent-cyan)",
              transition: "transform 0.2s, box-shadow 0.2s",
              background: "linear-gradient(180deg, rgba(6, 182, 212, 0.05) 0%, rgba(17, 24, 39, 0.95) 100%)",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.25rem" }}>
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "12px",
                    background: "rgba(6, 182, 212, 0.15)",
                    color: "var(--accent-cyan)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "1px solid rgba(6, 182, 212, 0.3)",
                  }}
                >
                  <User size={24} />
                </div>
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    padding: "3px 8px",
                    borderRadius: "9999px",
                    background: "rgba(6, 182, 212, 0.15)",
                    color: "var(--accent-cyan)",
                  }}
                >
                  Personal Health Profile
                </span>
              </div>

              <h2 style={{ fontSize: "1.35rem", fontWeight: 700, marginBottom: "0.5rem", color: "#f8fafc" }}>
                Patient Mode
              </h2>
              <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", lineHeight: "1.5", marginBottom: "1.25rem" }}>
                Complete your patient profile (Name, Age, Gender) and upload skin lesion scans for AI triage and certified doctor review.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "1.5rem", fontSize: "0.82rem", color: "var(--text-main)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} color="var(--accent-cyan)" />
                  <span>Personal health profile &amp; demographic records</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} color="var(--accent-cyan)" />
                  <span>Camera lesion scan with AI cancer triage</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} color="var(--accent-cyan)" />
                  <span>Verified doctor approval status &amp; digital report</span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{
                  width: "100%",
                  padding: "0.75rem 1rem",
                  fontSize: "0.95rem",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-blue))",
                }}
                onClick={() => resetForm("patient")}
              >
                <span>Enter Patient Mode</span>
                <ArrowRight size={16} />
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: "100%", fontSize: "0.8rem", padding: "0.5rem" }}
                onClick={() => handleQuickDemo("user")}
                disabled={loading}
              >
                Quick Demo: Alex Taylor (Patient)
              </button>
            </div>
          </div>

          {/* 2. DOCTOR / CLINICIAN PORTAL */}
          <div
            className="card"
            style={{
              padding: "2rem",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              borderTop: "4px solid var(--accent-purple)",
              transition: "transform 0.2s, box-shadow 0.2s",
              background: "linear-gradient(180deg, rgba(139, 92, 246, 0.05) 0%, rgba(17, 24, 39, 0.95) 100%)",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.25rem" }}>
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "12px",
                    background: "rgba(139, 92, 246, 0.15)",
                    color: "var(--accent-purple)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "1px solid rgba(139, 92, 246, 0.3)",
                  }}
                >
                  <Stethoscope size={24} />
                </div>
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    padding: "3px 8px",
                    borderRadius: "9999px",
                    background: "rgba(139, 92, 246, 0.15)",
                    color: "var(--accent-purple)",
                  }}
                >
                  Medical Practitioner
                </span>
              </div>

              <h2 style={{ fontSize: "1.35rem", fontWeight: 700, marginBottom: "0.5rem", color: "#f8fafc" }}>
                Clinician Mode
              </h2>
              <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", lineHeight: "1.5", marginBottom: "1.25rem" }}>
                Workstation for certified doctors. Register with medical license &amp; name, or sign in with license ID to review and sign off cases.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "1.5rem", fontSize: "0.82rem", color: "var(--text-main)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <BadgeCheck size={15} color="var(--accent-purple)" />
                  <span><strong>Sign In with Medical ID &amp; Password</strong></span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} color="var(--accent-purple)" />
                  <span>Clinical sign-off linked to your doctor identity</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} color="var(--accent-purple)" />
                  <span>Grad-CAM visual explainability auditing</span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{
                  width: "100%",
                  padding: "0.75rem 1rem",
                  fontSize: "0.95rem",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  background: "linear-gradient(135deg, var(--accent-purple), var(--accent-blue))",
                }}
                onClick={() => resetForm("clinician")}
              >
                <span>Enter Clinician Mode</span>
                <ArrowRight size={16} />
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: "100%", fontSize: "0.8rem", padding: "0.5rem" }}
                onClick={() => handleQuickDemo("clinician")}
                disabled={loading}
              >
                Quick Demo: Dr. Sarah Jenkins (MED-REG-84920)
              </button>
            </div>
          </div>

          {/* 3. ADMINISTRATOR PORTAL */}
          <div
            className="card"
            style={{
              padding: "2rem",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              borderTop: "4px solid var(--accent-amber)",
              transition: "transform 0.2s, box-shadow 0.2s",
              background: "linear-gradient(180deg, rgba(245, 158, 11, 0.05) 0%, rgba(17, 24, 39, 0.95) 100%)",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.25rem" }}>
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "12px",
                    background: "rgba(245, 158, 11, 0.15)",
                    color: "var(--accent-amber)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "1px solid rgba(245, 158, 11, 0.3)",
                  }}
                >
                  <ShieldCheck size={24} />
                </div>
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    padding: "3px 8px",
                    borderRadius: "9999px",
                    background: "rgba(245, 158, 11, 0.15)",
                    color: "var(--accent-amber)",
                  }}
                >
                  System Governance
                </span>
              </div>

              <h2 style={{ fontSize: "1.35rem", fontWeight: 700, marginBottom: "0.5rem", color: "#f8fafc" }}>
                Administrator Mode
              </h2>
              <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", lineHeight: "1.5", marginBottom: "1.25rem" }}>
                Root operational supervision. Audit which doctor approved or rejected each case, inspect model calibration, and oversee hospital telemetry.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "1.5rem", fontSize: "0.82rem", color: "var(--text-main)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Shield size={15} color="var(--accent-amber)" />
                  <span><strong>Audit which doctor approved/rejected cases</strong></span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} color="var(--accent-amber)" />
                  <span>Model metrics registry &amp; ECE calibration</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} color="var(--accent-amber)" />
                  <span>Global patient case directory</span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{
                  width: "100%",
                  padding: "0.75rem 1rem",
                  fontSize: "0.95rem",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  background: "linear-gradient(135deg, var(--accent-amber), #ea580c)",
                  color: "#000",
                }}
                onClick={() => resetForm("admin")}
              >
                <span>Enter Admin Mode</span>
                <ArrowRight size={16} />
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: "100%", fontSize: "0.8rem", padding: "0.5rem" }}
                onClick={() => handleQuickDemo("admin")}
                disabled={loading}
              >
                Quick Demo: Marcus Vance (Admin)
              </button>
            </div>
          </div>

        </div>
      </div>
    );
  }

  // 2. ROLE-SPECIFIC LOGIN / REGISTER VIEW
  const isClinician = selectedRole === "clinician";
  const isAdmin = selectedRole === "admin";
  const isPatient = selectedRole === "patient";

  const themeAccent = isAdmin
    ? "var(--accent-amber)"
    : isClinician
    ? "var(--accent-purple)"
    : "var(--accent-cyan)";

  return (
    <div style={{ maxWidth: "500px", margin: "2rem auto", padding: "0 1rem" }}>
      {/* Return to Gateway Selection Button */}
      <button
        type="button"
        onClick={() => resetForm(null)}
        style={{
          background: "none",
          border: "none",
          color: "var(--text-muted)",
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          fontSize: "0.85rem",
          fontWeight: 600,
          marginBottom: "1rem",
          padding: 0,
        }}
      >
        <ArrowLeft size={16} />
        <span>Return to Portal Gateway Selection</span>
      </button>

      <div
        className="card"
        style={{
          padding: "2.25rem",
          borderTop: `4px solid ${themeAccent}`,
          boxShadow: "0 12px 30px rgba(0,0,0,0.4)",
        }}
      >
        {/* Header with Role Badge */}
        <div style={{ textAlign: "center", marginBottom: "1.75rem" }}>
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              background: `rgba(255, 255, 255, 0.05)`,
              color: themeAccent,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1rem",
              border: `1px solid ${themeAccent}`,
            }}
          >
            {isAdmin ? <ShieldCheck size={28} /> : isClinician ? <Stethoscope size={28} /> : <User size={28} />}
          </div>

          <div
            style={{
              display: "inline-block",
              fontSize: "0.75rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              padding: "3px 10px",
              borderRadius: "9999px",
              background: "rgba(255, 255, 255, 0.05)",
              color: themeAccent,
              marginBottom: "6px",
            }}
          >
            {isAdmin ? "Administrator Access" : isClinician ? "Clinician Verification Portal" : "Patient Portal"}
          </div>

          <h1 style={{ fontSize: "1.5rem", fontWeight: 700, letterSpacing: "-0.02em", color: "#f8fafc" }}>
            {authTab === "register"
              ? `Register ${isClinician ? "Doctor Profile" : isPatient ? "Patient Profile" : "Administrator"}`
              : `${isClinician ? "Doctor" : isAdmin ? "Admin" : "Patient"} Sign In`}
          </h1>

          <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginTop: "4px" }}>
            {isAdmin
              ? "Enter administrator credentials to open governance console."
              : isClinician
              ? authTab === "register"
                ? "Register your clinician profile and certified medical license."
                : "Sign in with Doctor License ID, Email, and Password."
              : authTab === "register"
              ? "Complete your personal profile with Name, Age, and Gender."
              : "Sign in to access your lesion screening records."}
          </p>
        </div>

        {/* Tab switch between Sign In and Register (for Patient and Clinician) */}
        {!isAdmin && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "4px",
              background: "rgba(255, 255, 255, 0.04)",
              padding: "4px",
              borderRadius: "var(--radius-sm)",
              marginBottom: "1.5rem",
            }}
          >
            <button
              type="button"
              onClick={() => { setAuthTab("login"); setError(""); }}
              style={{
                padding: "0.5rem",
                borderRadius: "var(--radius-sm)",
                border: "none",
                background: authTab === "login" ? themeAccent : "transparent",
                color: authTab === "login" ? (isAdmin ? "#000" : "#fff") : "var(--text-muted)",
                fontWeight: 700,
                fontSize: "0.85rem",
                cursor: "pointer",
                transition: "all 0.15s",
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setAuthTab("register"); setError(""); }}
              style={{
                padding: "0.5rem",
                borderRadius: "var(--radius-sm)",
                border: "none",
                background: authTab === "register" ? themeAccent : "transparent",
                color: authTab === "register" ? (isAdmin ? "#000" : "#fff") : "var(--text-muted)",
                fontWeight: 700,
                fontSize: "0.85rem",
                cursor: "pointer",
                transition: "all 0.15s",
              }}
            >
              {isClinician ? "Doctor Registration" : "Complete Profile & Register"}
            </button>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div
            style={{
              padding: "0.75rem 1rem",
              background: "rgba(244, 63, 94, 0.1)",
              border: "1px solid rgba(244, 63, 94, 0.3)",
              borderRadius: "var(--radius-sm)",
              marginBottom: "1.25rem",
              color: "var(--accent-rose)",
              fontSize: "0.85rem",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Login / Register Form */}
        <form onSubmit={handleFormSubmit}>
          {/* ========================================================
              PATIENT PROFILE FIELDS (ONLY ON REGISTRATION)
             ======================================================== */}
          {isPatient && authTab === "register" && (
            <div
              style={{
                background: "rgba(6, 182, 212, 0.08)",
                border: "1px solid rgba(6, 182, 212, 0.3)",
                borderRadius: "var(--radius-sm)",
                padding: "1rem",
                marginBottom: "1.25rem",
              }}
            >
              <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--accent-cyan)", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "6px" }}>
                <UserCheck size={16} />
                <span>Patient Profile Information</span>
              </div>

              <div className="form-group" style={{ marginBottom: "0.75rem" }}>
                <label className="form-label" style={{ fontSize: "0.8rem" }}>
                  Patient Full Name <span style={{ color: "var(--accent-rose)" }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Jane Doe or Alex Taylor"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: "0.8rem" }}>
                    Age (Years) <span style={{ color: "var(--accent-rose)" }}>*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    className="form-input"
                    placeholder="e.g. 32"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: "0.8rem" }}>
                    Gender <span style={{ color: "var(--accent-rose)" }}>*</span>
                  </label>
                  <select
                    className="form-input"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    required
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Non-binary / Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================
              DOCTOR PROFILE FIELDS:
              - Registration: asks for Doctor Name + Medical License ID
              - Sign In: ONLY asks for License ID (no name asked on sign in)
             ======================================================== */}
          {isClinician && authTab === "register" && (
            <div className="form-group" style={{ marginBottom: "1rem" }}>
              <label className="form-label">
                Doctor Full Name &amp; Title <span style={{ color: "var(--accent-rose)" }}>*</span>
              </label>
              <div style={{ position: "relative" }}>
                <User size={16} color="var(--text-dim)" style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }} />
                <input
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: "2.3rem" }}
                  placeholder="e.g. Dr. Sarah Jenkins, MD"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          {/* Clinician Medical ID Input (asked in both login & register) */}
          {isClinician && (
            <div className="form-group" style={{ marginBottom: "1.25rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                <label className="form-label" style={{ margin: 0 }}>
                  Doctor License / Clinician ID Number <span style={{ color: "var(--accent-rose)" }}>*</span>
                </label>
                {doctorId.trim().length >= 4 && (
                  <span style={{ fontSize: "0.7rem", color: "var(--accent-emerald)", display: "flex", alignItems: "center", gap: "3px" }}>
                    <BadgeCheck size={12} /> Format Validated
                  </span>
                )}
              </div>
              <div style={{ position: "relative" }}>
                <IdCard
                  size={16}
                  color={doctorId.trim().length >= 4 ? "var(--accent-emerald)" : "var(--accent-purple)"}
                  style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }}
                />
                <input
                  type="text"
                  className="form-input"
                  style={{
                    paddingLeft: "2.3rem",
                    borderColor: doctorId.trim().length >= 4 ? "rgba(16, 185, 129, 0.5)" : "var(--border-color)",
                  }}
                  placeholder="e.g. MED-REG-84920"
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  required
                />
              </div>
              <p style={{ margin: "4px 0 0 0", fontSize: "0.74rem", color: "var(--text-dim)" }}>
                {authTab === "login"
                  ? "Required to authenticate certified doctor status."
                  : "Certified medical practitioner registration ID."}
              </p>
            </div>
          )}

          {/* Email input */}
          <div className="form-group">
            <label className="form-label">
              {isAdmin ? "Admin Email Address" : isClinician ? "Clinician Hospital Email" : "Patient Email Address"}
            </label>
            <div style={{ position: "relative" }}>
              <Mail size={16} color="var(--text-dim)" style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }} />
              <input
                type="email"
                className="form-input"
                style={{ paddingLeft: "2.3rem" }}
                placeholder={
                  isAdmin
                    ? "admin@dermai.org"
                    : isClinician
                    ? "doctor@dermai.org"
                    : "patient@dermai.org"
                }
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Password input */}
          <div className="form-group">
            <label className="form-label">
              {isAdmin ? "Admin Security Passkey" : "Password"}
            </label>
            <div style={{ position: "relative" }}>
              <Lock size={16} color="var(--text-dim)" style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }} />
              <input
                type="password"
                className="form-input"
                style={{ paddingLeft: "2.3rem" }}
                placeholder="••••••••"
                autoComplete={authTab === "register" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Confirm Password for Registration */}
          {authTab === "register" && (
            <div className="form-group">
              <label className="form-label">Confirm Password</label>
              <div style={{ position: "relative" }}>
                <KeyRound size={16} color="var(--text-dim)" style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }} />
                <input
                  type="password"
                  className="form-input"
                  style={{ paddingLeft: "2.3rem" }}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            className="btn btn-primary"
            style={{
              width: "100%",
              marginTop: "0.75rem",
              background: themeAccent,
              color: isAdmin ? "#000" : "#fff",
              fontWeight: 700,
            }}
            disabled={loading}
          >
            {authTab === "register" ? <UserPlus size={16} /> : <LogIn size={16} />}
            <span>
              {loading
                ? "Authenticating..."
                : authTab === "register"
                ? `Create ${isClinician ? "Clinician Profile" : isPatient ? "Patient Profile" : "Account"}`
                : `Sign In to ${isClinician ? "Doctor Station" : isAdmin ? "Admin Console" : "Patient Portal"}`}
            </span>
          </button>
        </form>

        {/* Quick Demo Pre-fill Button */}
        <div style={{ marginTop: "1.5rem", paddingTop: "1.25rem", borderTop: "1px solid var(--border-color)" }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: "100%", fontSize: "0.825rem", display: "flex", justifyContent: "center", alignItems: "center", gap: "6px" }}
            onClick={() => handleQuickDemo(isAdmin ? "admin" : isClinician ? "clinician" : "user")}
            disabled={loading}
          >
            <Sparkles size={14} color={themeAccent} />
            <span>
              {isAdmin
                ? "1-Click Sign In: Administrator Marcus Vance"
                : isClinician
                ? "1-Click Sign In: Dr. Sarah Jenkins (MED-REG-84920)"
                : "1-Click Sign In: Alex Taylor (Age 32, Female)"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
