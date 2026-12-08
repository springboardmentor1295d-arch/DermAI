import { useState } from "react";

export default function ForgotPasswordModal({ isOpen, onClose }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    // Simulate sending reset instructions cleanly
    setTimeout(() => {
      setBusy(false);
      setSent(true);
    }, 600);
  }

  function handleReset() {
    setSent(false);
    setEmail("");
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background: "#F0EBFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--primary)",
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700, color: "var(--text)" }}>Reset Password</h3>
              <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--muted)" }}>Password recovery assistance</p>
            </div>
          </div>
          <button className="modal-close-btn" onClick={handleReset} aria-label="Close modal">
            ✕
          </button>
        </div>

        <div className="modal-body" style={{ padding: "1.5rem 1.75rem" }}>
          {sent ? (
            <div style={{ textAlign: "center", padding: "0.5rem 0" }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: "50%",
                  background: "var(--success-light)",
                  color: "var(--success)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.75rem",
                  marginBottom: "0.9rem",
                }}
              >
                ✓
              </div>
              <h4 style={{ margin: "0 0 0.4rem", color: "var(--text)" }}>Check Your Inbox</h4>
              <p style={{ color: "var(--muted)", fontSize: "0.9rem", lineHeight: 1.5, margin: "0 0 1.25rem" }}>
                If an account exists for <strong>{email}</strong>, we have sent a password reset link and verification instructions.
              </p>
              <div className="banner banner-info" style={{ textAlign: "left", fontSize: "0.82rem", marginBottom: "1.25rem" }}>
                <strong>Clinical Note:</strong> For clinical and research deployments where outbound SMTP email is restricted, your system administrator can also reset your credentials directly.
              </div>
              <button type="button" className="auth-submit-btn" onClick={handleReset}>
                Back to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <p style={{ color: "var(--muted)", fontSize: "0.9rem", lineHeight: 1.5, margin: "0 0 1.25rem" }}>
                Enter the email address associated with your DermAI account, and we'll send you a link to reset your password.
              </p>
              <div className="auth-field-group">
                <label className="auth-field-label" htmlFor="reset-email">
                  Email Address
                </label>
                <div className="auth-input-container">
                  <span className="auth-input-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                  </span>
                  <input
                    id="reset-email"
                    type="email"
                    className="auth-input"
                    placeholder="Enter your email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>
              <button
                type="submit"
                className="auth-submit-btn"
                disabled={busy || !email.trim()}
                style={{ marginTop: "1rem" }}
              >
                {busy ? "Sending Instructions..." : "Send Reset Link"}
              </button>
              <div style={{ textAlign: "center", marginTop: "1rem" }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--muted)",
                    fontSize: "0.88rem",
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
