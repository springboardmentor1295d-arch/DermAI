import { useState, useEffect } from "react";

export default function DoctorVisitModal({ isOpen, onClose, initialData, onComplete }) {
  const [currentStep, setCurrentStep] = useState(1);

  // Form State across the 4 steps
  const [formData, setFormData] = useState({
    // Step 1: Skin Concern
    firstNoticed: "",
    location: "",
    appearanceChanges: "",
    appearanceChangesDetails: "",

    // Step 2: Symptoms
    hasItching: "",
    hasPain: "",
    hasBleeding: "",
    otherSymptoms: "",

    // Step 3: Relevant History
    consultedBefore: "",
    consultedBeforeDetails: "",
    familyHistory: "",
    familyHistoryDetails: "",
    otherSkinConditions: "",

    // Step 4: Questions & Additional Notes
    questionsForDoctor: "",
    additionalNotes: "",
  });

  // Load existing data if available
  useEffect(() => {
    if (initialData) {
      setFormData((prev) => ({ ...prev, ...initialData }));
    }
  }, [initialData]);

  if (!isOpen) return null;

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleNext = () => {
    if (currentStep < 4) {
      setCurrentStep((prev) => prev + 1);
    } else {
      onComplete(formData);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const stepTitles = [
    "Skin Concern & Location",
    "Reported Symptoms",
    "Medical & Family History",
    "Questions & Notes for Doctor",
  ];

  return (
    <div className="doc-modal-backdrop no-print" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="doc-modal-content" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="doc-modal-header">
          <div className="doc-modal-title-wrap">
            <span className="doc-modal-step-tag">Step {currentStep} of 4 • {stepTitles[currentStep - 1]}</span>
            <h3 id="modal-title" className="doc-modal-title">Prepare for Your Dermatologist Visit</h3>
          </div>
          <button type="button" className="doc-modal-close-btn" onClick={onClose} aria-label="Close preparation modal">
            ✕
          </button>
        </div>

        {/* Stepper Progress Bar */}
        <div className="doc-modal-progress-bar">
          <div className="doc-modal-progress-fill" style={{ width: `${(currentStep / 4) * 100}%` }} />
        </div>

        {/* Modal Body */}
        <div className="doc-modal-body">
          {/* STEP 1: SKIN CONCERN */}
          {currentStep === 1 && (
            <div className="doc-step-pane">
              <p className="doc-step-instruction">
                Help organize basic details about this spot. You can answer or skip any question.
              </p>

              {/* Question 1.1: When noticed */}
              <div className="doc-form-group">
                <label className="doc-field-label">1. When did you first notice this spot or lesion?</label>
                <div className="doc-chip-group">
                  {["Within last 2 weeks", "1 to 6 months ago", "Over 6 months ago", "Always had it (since childhood)", "Not sure"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`doc-chip-btn ${formData.firstNoticed === opt ? "selected" : ""}`}
                      onClick={() => handleChange("firstNoticed", opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  className="form-control doc-text-input"
                  placeholder="Or enter approximate date/timeframe..."
                  value={formData.firstNoticed}
                  onChange={(e) => handleChange("firstNoticed", e.target.value)}
                />
              </div>

              {/* Question 1.2: Location */}
              <div className="doc-form-group">
                <label className="doc-field-label">2. Where is it located on your body?</label>
                <div className="doc-chip-group">
                  {["Face / Neck", "Upper Back / Shoulders", "Chest / Abdomen", "Arm / Forearm / Hand", "Leg / Foot", "Scalp", "Other"].map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      className={`doc-chip-btn ${formData.location === loc ? "selected" : ""}`}
                      onClick={() => handleChange("location", loc)}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  className="form-control doc-text-input"
                  placeholder="Specific anatomical location (e.g. left shoulder blade)..."
                  value={formData.location}
                  onChange={(e) => handleChange("location", e.target.value)}
                />
              </div>

              {/* Question 1.3: Changes in size/shape/color */}
              <div className="doc-form-group">
                <label className="doc-field-label">3. Has the lesion changed in size, shape, borders, or color?</label>
                <div className="doc-chip-group">
                  {["No noticeable change", "Grew larger in diameter", "Became darker / color varied", "Edges became irregular", "Became raised / elevated", "Not sure"].map((chg) => (
                    <button
                      key={chg}
                      type="button"
                      className={`doc-chip-btn ${formData.appearanceChanges === chg ? "selected" : ""}`}
                      onClick={() => handleChange("appearanceChanges", chg)}
                    >
                      {chg}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  className="form-control doc-text-input"
                  placeholder="Describe recent changes in detail..."
                  value={formData.appearanceChangesDetails}
                  onChange={(e) => handleChange("appearanceChangesDetails", e.target.value)}
                />
              </div>
            </div>
          )}

          {/* STEP 2: SYMPTOMS */}
          {currentStep === 2 && (
            <div className="doc-step-pane">
              <p className="doc-step-instruction">
                Document any localized sensations or physical symptoms associated with the lesion.
              </p>

              {/* Question 2.1: Itching */}
              <div className="doc-form-group">
                <label className="doc-field-label">1. Is there itching or prickling?</label>
                <div className="doc-chip-group">
                  {["No itching", "Mild / Occasional itching", "Persistent / Severe itching"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`doc-chip-btn ${formData.hasItching === opt ? "selected" : ""}`}
                      onClick={() => handleChange("hasItching", opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Question 2.2: Pain or tenderness */}
              <div className="doc-form-group">
                <label className="doc-field-label">2. Is there pain, tenderness, or sensitivity to touch?</label>
                <div className="doc-chip-group">
                  {["No pain or tenderness", "Tender when bumped or rubbed", "Persistent localized pain / burning"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`doc-chip-btn ${formData.hasPain === opt ? "selected" : ""}`}
                      onClick={() => handleChange("hasPain", opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Question 2.3: Bleeding or crusting */}
              <div className="doc-form-group">
                <label className="doc-field-label">3. Has the spot bled, crusted, oozed, or formed a sore?</label>
                <div className="doc-chip-group">
                  {["No bleeding or crusting", "Bled after scratching / friction", "Spontaneous bleeding without injury", "Crusting or non-healing sore"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`doc-chip-btn ${formData.hasBleeding === opt ? "selected" : ""}`}
                      onClick={() => handleChange("hasBleeding", opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Question 2.4: Other symptoms */}
              <div className="doc-form-group">
                <label className="doc-field-label">4. Any other physical changes or sensations?</label>
                <textarea
                  className="form-control doc-textarea"
                  rows={2}
                  placeholder="e.g. Scabs that heal and reopen, firmness under the skin, surrounding redness..."
                  value={formData.otherSymptoms}
                  onChange={(e) => handleChange("otherSymptoms", e.target.value)}
                />
              </div>
            </div>
          )}

          {/* STEP 3: RELEVANT HISTORY */}
          {currentStep === 3 && (
            <div className="doc-step-pane">
              <p className="doc-step-instruction">
                Share relevant dermatology history to give your physician a complete background.
              </p>

              {/* Question 3.1: Consulted before */}
              <div className="doc-form-group">
                <label className="doc-field-label">1. Have you previously consulted a dermatologist about this spot?</label>
                <div className="doc-chip-group">
                  {["No, this is the first time", "Yes, evaluated in the past", "Never had a skin check before"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`doc-chip-btn ${formData.consultedBefore === opt ? "selected" : ""}`}
                      onClick={() => handleChange("consultedBefore", opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  className="form-control doc-text-input"
                  placeholder="Details of previous evaluation (e.g. doctor said to monitor 1 year ago)..."
                  value={formData.consultedBeforeDetails}
                  onChange={(e) => handleChange("consultedBeforeDetails", e.target.value)}
                />
              </div>

              {/* Question 3.2: Personal or family history */}
              <div className="doc-form-group">
                <label className="doc-field-label">2. Any personal or family history of skin cancer or atypical moles?</label>
                <div className="doc-chip-group">
                  {["No known personal or family history", "Personal history of skin cancer", "Family member had melanoma", "Family member had non-melanoma skin cancer", "Multiple atypical moles (dysplastic nevi)"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`doc-chip-btn ${formData.familyHistory === opt ? "selected" : ""}`}
                      onClick={() => handleChange("familyHistory", opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  className="form-control doc-text-input"
                  placeholder="Specify family relation or cancer type if known..."
                  value={formData.familyHistoryDetails}
                  onChange={(e) => handleChange("familyHistoryDetails", e.target.value)}
                />
              </div>

              {/* Question 3.3: Other skin conditions */}
              <div className="doc-form-group">
                <label className="doc-field-label">3. Any other relevant skin conditions or sun exposure history?</label>
                <textarea
                  className="form-control doc-textarea"
                  rows={2}
                  placeholder="e.g. Severe blistering sunburns in childhood, tanning bed use, eczema, psoriasis..."
                  value={formData.otherSkinConditions}
                  onChange={(e) => handleChange("otherSkinConditions", e.target.value)}
                />
              </div>
            </div>
          )}

          {/* STEP 4: QUESTIONS & NOTES */}
          {currentStep === 4 && (
            <div className="doc-step-pane">
              <p className="doc-step-instruction">
                List the key questions you want answered during your appointment and any additional notes.
              </p>

              {/* Question 4.1: Questions for doctor */}
              <div className="doc-form-group">
                <label className="doc-field-label">Questions you want to discuss with your dermatologist:</label>
                <textarea
                  className="form-control doc-textarea"
                  rows={3}
                  placeholder="e.g.:&#10;• Does this mole show atypical pigment patterns under dermoscopy?&#10;• Do you recommend an excisional biopsy or routine observation?&#10;• How often should I have full-body skin checks?"
                  value={formData.questionsForDoctor}
                  onChange={(e) => handleChange("questionsForDoctor", e.target.value)}
                />
              </div>

              {/* Question 4.2: Additional notes */}
              <div className="doc-form-group">
                <label className="doc-field-label">Additional notes or observations:</label>
                <textarea
                  className="form-control doc-textarea"
                  rows={3}
                  placeholder="Any other observations, medications, allergies, or concerns you want documented in your preparation summary..."
                  value={formData.additionalNotes}
                  onChange={(e) => handleChange("additionalNotes", e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="doc-modal-footer">
          <div className="doc-footer-left">
            {currentStep > 1 && (
              <button type="button" className="btn btn-secondary doc-btn doc-btn-back" onClick={handleBack}>
                Previous
              </button>
            )}
          </div>
          <div className="doc-footer-right">
            <button type="button" className="btn btn-secondary doc-btn doc-btn-cancel" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary doc-btn doc-btn-next" onClick={handleNext}>
              <span className="doc-btn-label-desktop">{currentStep < 4 ? "Next Step" : "Generate Doctor Visit Summary"}</span>
              <span className="doc-btn-label-mobile">{currentStep < 4 ? "Next" : "Finish"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
