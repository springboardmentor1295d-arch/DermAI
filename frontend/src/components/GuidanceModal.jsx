export default function GuidanceModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                background: "var(--primary-light)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--primary)",
              }}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700, color: "var(--text)" }}>
                Skin Health Guidance & Care
              </h3>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--muted)" }}>
                Best practices for skin self-checks & clinical preparation
              </p>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Close guidance">
            ✕
          </button>
        </div>

        <div className="modal-body" style={{ maxHeight: "72vh", overflowY: "auto", padding: "1.75rem" }}>
          {/* Priority Alert */}
          <div className="banner banner-warning" style={{ marginBottom: "1.5rem" }}>
            <strong>When to consult a doctor urgently:</strong> If a skin lesion exhibits rapid size increase, jagged borders, spontaneous bleeding, oozing, or persistent itching.
          </div>

          {/* Section 1: ABCDE Guide */}
          <h4 style={{ margin: "0 0 0.75rem", color: "var(--text)", fontSize: "1.05rem" }}>
            The Dermatologist's ABCDE Rule
          </h4>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "1.5rem" }}>
            <div style={{ background: "#F9F7FF", border: "1px solid #ECE4FA", borderRadius: "12px", padding: "0.85rem" }}>
              <strong style={{ color: "var(--primary)" }}>A — Asymmetry</strong>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "var(--muted)" }}>One half does not match the other half.</p>
            </div>
            <div style={{ background: "#F9F7FF", border: "1px solid #ECE4FA", borderRadius: "12px", padding: "0.85rem" }}>
              <strong style={{ color: "var(--primary)" }}>B — Border</strong>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "var(--muted)" }}>Edges are irregular, scalloped, or poorly defined.</p>
            </div>
            <div style={{ background: "#F9F7FF", border: "1px solid #ECE4FA", borderRadius: "12px", padding: "0.85rem" }}>
              <strong style={{ color: "var(--primary)" }}>C — Color</strong>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "var(--muted)" }}>Varying shades of tan, brown, black, white, or red.</p>
            </div>
            <div style={{ background: "#F9F7FF", border: "1px solid #ECE4FA", borderRadius: "12px", padding: "0.85rem" }}>
              <strong style={{ color: "var(--primary)" }}>D — Diameter</strong>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "var(--muted)" }}>Usually larger than 6mm (pencil eraser size).</p>
            </div>
            <div style={{ gridColumn: "1 / -1", background: "#F9F7FF", border: "1px solid #ECE4FA", borderRadius: "12px", padding: "0.85rem" }}>
              <strong style={{ color: "var(--primary)" }}>E — Evolving</strong>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "var(--muted)" }}>The lesion looks different from other moles or changes in size, shape, elevation, or symptom profile.</p>
            </div>
          </div>

          {/* Section 2: Preparation Checklist */}
          <h4 style={{ margin: "0 0 0.75rem", color: "var(--text)", fontSize: "1.05rem" }}>
            Preparing for a Clinical Visit
          </h4>
          <ul style={{ margin: "0 0 1.5rem", paddingLeft: "1.25rem", color: "#4B4468", fontSize: "0.9rem", lineHeight: 1.6 }}>
            <li><strong>Photograph monthly:</strong> Take standardized photos in identical lighting to track progression.</li>
            <li><strong>Export DermAI reports:</strong> Download the structured JSON / summary report from DermAI to share with your clinician.</li>
            <li><strong>Note exact sensations:</strong> Write down when the spot appeared, if it itches, bleeds, hurts, or feels tender.</li>
            <li><strong>Avoid cosmetic coverage:</strong> Do not apply foundation, concealer, or self-tanner to the lesion before an exam.</li>
          </ul>

          <div style={{ textAlign: "right" }}>
            <button type="button" className="btn" onClick={onClose}>
              Got It
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
