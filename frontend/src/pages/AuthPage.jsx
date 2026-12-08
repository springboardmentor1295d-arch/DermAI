import { useState } from "react";
import { API_BASE_URL, loginAccount, registerAccount } from "../services/api.js";

export default function AuthPage({ onAuthenticated, apiStatus }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const result = mode === "login"
        ? await loginAccount(email, password)
        : await registerAccount(email, password);
      onAuthenticated(result);
    } catch (err) {
      setError(err.message || "The account request could not be completed.");
    } finally { setBusy(false); }
  }

  return <main className="auth-page">
    <section className="auth-card">
      <div className="auth-brand"><span>D<span>.</span></span><div><strong>DermAI</strong><small>RESEARCH WORKSPACE</small></div></div>
      <p className="section-kicker">SECURE CASE MANAGEMENT</p>
      <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p className="auth-copy">Sign in to manage your private research cases. New accounts receive the patient role and can access only their own cases.</p>
      {apiStatus.status !== "online" && <div className="auth-error" role="status">
        {apiStatus.status === "incompatible"
          ? apiStatus.message
          : `Backend is unavailable at ${API_BASE_URL}. Start the FastAPI service, then refresh this page.`}
      </div>}
      <form onSubmit={submit}>
        <label>Email address<input type="email" value={email} autoComplete="email" required onChange={e=>setEmail(e.target.value)} /></label>
        <label>Password<input type="password" value={password} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={10} required onChange={e=>setPassword(e.target.value)} />
          {mode === "register" && <small>Use at least 10 characters.</small>}</label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="primary-button auth-submit" disabled={busy || apiStatus.status !== "online"}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
      </form>
      <button className="auth-switch" type="button" onClick={()=>{setMode(mode === "login" ? "register" : "login");setError("");}}>
        {mode === "login" ? "New to DermAI? Create an account" : "Already have an account? Sign in"}
      </button>
      <p className="auth-footnote">Local research prototype · Not a diagnostic service</p>
    </section>
  </main>;
}
