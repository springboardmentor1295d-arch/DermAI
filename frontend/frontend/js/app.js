
"use strict";

// ============================================
// DermAI - Frontend Application
// FastAPI + experimental skin-image model
// ============================================

const API_BASE_URL = "http://127.0.0.1:8001";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

const CLASS_NAMES = {
  ACK: "Actinic keratosis",
  BCC: "Basal cell carcinoma",
  MEL: "Melanoma",
  NEV: "Melanocytic nevus",
  SCC: "Squamous cell carcinoma",
  SEK: "Seborrheic keratosis"
};

// ============================================
// HTML elements
// ============================================

const imageInput = document.getElementById("image-input");
const dropZone = document.getElementById("drop-zone");
const uploadButton = document.getElementById("upload-button");
const removeButton = document.getElementById("remove-button");
const uploadFeedback = document.getElementById("upload-feedback");

const uploadPlaceholder = document.getElementById("upload-placeholder");
const previewContent = document.getElementById("preview-content");
const imagePreview = document.getElementById("image-preview");
const previewCaption = document.getElementById("preview-caption");

const emptyReport = document.getElementById("empty-report");
const reportDetails = document.getElementById("report-details");

const apiStatus = document.getElementById("api-status");
const apiDescription = document.getElementById("api-description");
const apiDot = document.getElementById("api-dot");

// ============================================
// Application state
// ============================================

let selectedFile = null;
let previewUrl = null;
let isUploading = false;

// ============================================
// Feedback and API status
// ============================================

function setFeedback(message, type = "") {
  if (!uploadFeedback) return;

  uploadFeedback.textContent = message;
  uploadFeedback.className = `feedback ${type}`.trim();
}

function setApiStatus(isOnline) {
  if (apiStatus) {
    apiStatus.textContent = isOnline ? "Online" : "Offline";
  }

  if (apiDescription) {
    apiDescription.textContent = isOnline
      ? "DermAI API is responding on port 8001"
      : "Cannot reach the backend on port 8001";
  }

  if (apiDot) {
    apiDot.classList.toggle("online", isOnline);
  }
}

async function checkBackend() {
  try {
    const response = await fetch(`${API_BASE_URL}/health`);

    if (!response.ok) {
      throw new Error(`Health check failed: HTTP ${response.status}`);
    }

    const data = await response.json();
    setApiStatus(data.status === "healthy");
  } catch (error) {
    setApiStatus(false);
    console.error("DermAI health check failed:", error);
  }
}

// ============================================
// Report reset
// ============================================

function resetReport() {
  if (reportDetails) {
    reportDetails.replaceChildren();
    reportDetails.hidden = true;
  }

  if (emptyReport) {
    emptyReport.hidden = false;
  }
}

// ============================================
// Reset image selection
// ============================================

function resetSelection() {
  if (isUploading) return;

  selectedFile = null;

  if (imageInput) {
    imageInput.value = "";
  }

  if (uploadButton) {
    uploadButton.disabled = true;
    uploadButton.textContent = "Predict";
  }

  if (removeButton) {
    removeButton.hidden = true;
    removeButton.disabled = false;
  }

  if (uploadPlaceholder) {
    uploadPlaceholder.hidden = false;
  }

  if (previewContent) {
    previewContent.hidden = true;
  }

  if (imagePreview) {
    imagePreview.removeAttribute("src");
  }

  if (previewCaption) {
    previewCaption.textContent = "";
  }

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  resetReport();
  setFeedback("");
}

// ============================================
// Validate and preview image
// ============================================

function selectFile(file) {
  if (isUploading || !file) return;

  if (!ALLOWED_TYPES.includes(file.type)) {
    setFeedback(
      "Unsupported format. Choose a JPEG, PNG, or WebP image.",
      "error"
    );
    return;
  }

  if (file.size === 0) {
    setFeedback("The selected image is empty.", "error");
    return;
  }

  if (file.size > MAX_FILE_SIZE) {
    setFeedback("The maximum image size is 10 MB.", "error");
    return;
  }

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  selectedFile = file;
  previewUrl = URL.createObjectURL(file);

  if (imagePreview) {
    imagePreview.src = previewUrl;
    imagePreview.alt = "Selected skin image preview";
  }

  if (previewCaption) {
    previewCaption.textContent = file.name;
  }

  if (uploadPlaceholder) {
    uploadPlaceholder.hidden = true;
  }

  if (previewContent) {
    previewContent.hidden = false;
  }

  if (removeButton) {
    removeButton.hidden = false;
    removeButton.disabled = false;
  }

  if (uploadButton) {
    uploadButton.disabled = false;
    uploadButton.textContent = "Predict";
  }

  resetReport();

  setFeedback(
    "Image ready. Select Predict to upload and analyze the image.",
    "success"
  );
}

// ============================================
// File picker
// ============================================

if (imageInput) {
  imageInput.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (file) {
      selectFile(file);
    }
  });
}

// ============================================
// Remove button
// ============================================

if (removeButton) {
  removeButton.addEventListener("click", event => {
    event.preventDefault();
    resetSelection();
  });
}

// ============================================
// Drag and drop
// ============================================

if (dropZone) {
  dropZone.addEventListener("dragover", event => {
    event.preventDefault();

    if (!isUploading) {
      dropZone.classList.add("drag-over");
    }
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
  });

  dropZone.addEventListener("drop", event => {
    event.preventDefault();
    dropZone.classList.remove("drag-over");

    if (isUploading) return;

    const file = event.dataTransfer?.files?.[0];

    if (file) {
      selectFile(file);
    }
  });
}

// ============================================
// Safe text helper
// ============================================

function createTextElement(tag, text, className = "") {
  const element = document.createElement(tag);

  // Use textContent to avoid interpreting API data as HTML.
  element.textContent = String(text ?? "");

  if (className) {
    element.className = className;
  }

  return element;
}

// ============================================
// Read API response
// ============================================

async function readApiResponse(response) {
  const text = await response.text();

  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    let message;

    if (typeof data.detail === "string") {
      message = data.detail;
    } else if (data.detail !== undefined) {
      message = JSON.stringify(data.detail);
    } else {
      message = `Request failed with HTTP ${response.status}.`;
    }

    throw new Error(message);
  }

  return data;
}

// ============================================
// Render saved case details
// ============================================

function renderSavedCase(data) {
  if (!reportDetails || !emptyReport) {
    throw new Error(
      "Report elements are missing. Check index.html."
    );
  }

  reportDetails.replaceChildren();
  emptyReport.hidden = true;
  reportDetails.hidden = false;

  reportDetails.appendChild(
    createTextElement("h3", "Image uploaded successfully")
  );

  reportDetails.appendChild(
    createTextElement(
      "p",
      "Your image has been saved. Running experimental AI analysis..."
    )
  );

  reportDetails.appendChild(
    createTextElement("p", `Case ID: ${data.case_id}`)
  );

  reportDetails.appendChild(
    createTextElement("p", `Status: ${data.status || "uploaded"}`)
  );

  if (data.width && data.height) {
    reportDetails.appendChild(
      createTextElement(
        "p",
        `Image dimensions: ${data.width} × ${data.height} pixels`
      )
    );
  }

  if (data.format) {
    reportDetails.appendChild(
      createTextElement("p", `Original format: ${data.format}`)
    );
  }

  if (data.created_at) {
    reportDetails.appendChild(
      createTextElement(
        "p",
        `Created at: ${new Date(data.created_at).toLocaleString()}`
      )
    );
  }
}

// ============================================
// Render prediction results
// ============================================

function renderPrediction(prediction) {
  if (!reportDetails || !emptyReport) {
    throw new Error(
      "Report elements are missing. Check index.html."
    );
  }

  if (!prediction || !prediction.predicted_class) {
    throw new Error(
      "The prediction response has no predicted class."
    );
  }

  reportDetails.replaceChildren();
  emptyReport.hidden = true;
  reportDetails.hidden = false;

  const classCode = prediction.predicted_class;
  const readableClass = CLASS_NAMES[classCode] || classCode;
  const score = Number(prediction.model_score_percent);

  reportDetails.appendChild(
    createTextElement("h3", "Experimental AI result")
  );

  reportDetails.appendChild(
    createTextElement(
      "p",
      `Predicted class: ${readableClass}`
    )
  );

  reportDetails.appendChild(
    createTextElement("p", `Class code: ${classCode}`)
  );

  reportDetails.appendChild(
    createTextElement(
      "p",
      `Model score: ${
        Number.isFinite(score)
          ? score.toFixed(2) + "%"
          : "Unavailable"
      }`
    )
  );

  reportDetails.appendChild(
    createTextElement(
      "p",
      `Case ID: ${prediction.case_id || "Unavailable"}`
    )
  );

  reportDetails.appendChild(
    createTextElement(
      "p",
      `Prediction ID: ${prediction.prediction_id || "Unavailable"}`
    )
  );

  reportDetails.appendChild(
    createTextElement("h4", "Class scores")
  );

  const probabilities = prediction.class_probabilities;

  if (
    probabilities &&
    typeof probabilities === "object" &&
    !Array.isArray(probabilities)
  ) {
    for (const [code, value] of Object.entries(probabilities)) {
      const numericValue = Number(value);
      const readableName = CLASS_NAMES[code] || code;

      reportDetails.appendChild(
        createTextElement(
          "p",
          `${readableName} (${code}): ${
            Number.isFinite(numericValue)
              ? numericValue.toFixed(2) + "%"
              : "Unavailable"
          }`
        )
      );
    }
  } else {
    reportDetails.appendChild(
      createTextElement(
        "p",
        "Class scores are unavailable."
      )
    );
  }

  // Medical notice: pass the class to createTextElement,
  // not as an extra argument to appendChild.
  reportDetails.appendChild(
    createTextElement(
      "p",
      prediction.medical_notice ||
        "This experimental model is not validated for diagnosis. Consult a qualified dermatologist.",
      "medical-notice"
    )
  );

  reportDetails.appendChild(
    createTextElement(
      "p",
      "Research prototype only. This result is not a medical diagnosis.",
      "medical-notice"
    )
  );

  if (prediction.created_at) {
    reportDetails.appendChild(
      createTextElement(
        "p",
        `Prediction time: ${new Date(
          prediction.created_at
        ).toLocaleString()}`
      )
    );
  }
}

// ============================================
// Upload image and run prediction
// ============================================

async function uploadImage() {
  if (isUploading) return;

  if (!selectedFile) {
    setFeedback("Please choose an image first.", "error");
    return;
  }

  const fileToUpload = selectedFile;
  isUploading = true;

  if (uploadButton) {
    uploadButton.disabled = true;
    uploadButton.textContent = "Uploading...";
  }

  if (removeButton) {
    removeButton.disabled = true;
  }

  if (imageInput) {
    imageInput.disabled = true;
  }

  try {
    // Step 1: Upload image and save the case.
    setFeedback(
      "Step 1 of 2: Uploading and validating your image..."
    );

    console.log("DermAI: Starting image upload.");

    const formData = new FormData();
    formData.append("image", fileToUpload);

    const uploadResponse = await fetch(
      `${API_BASE_URL}/cases/upload`,
      {
        method: "POST",
        body: formData
      }
    );

    const caseData = await readApiResponse(uploadResponse);

    if (!caseData.case_id) {
      throw new Error(
        "The upload response did not include a case ID."
      );
    }

    console.log("DermAI: Upload succeeded.", caseData);

    renderSavedCase(caseData);

    // Step 2: Request prediction for the uploaded case.
    if (uploadButton) {
      uploadButton.textContent = "Predicting...";
    }

    setFeedback(
      "Step 2 of 2: Running the experimental AI model..."
    );

    console.log(
      "DermAI: Requesting prediction for case:",
      caseData.case_id
    );

    const predictionResponse = await fetch(
      `${API_BASE_URL}/cases/${encodeURIComponent(
        caseData.case_id
      )}/predict`,
      {
        method: "POST"
      }
    );

    const prediction = await readApiResponse(
      predictionResponse
    );

    console.log("DermAI: Prediction response received.", prediction);

    renderPrediction(prediction);

    setFeedback(
      "Image uploaded and experimental AI analysis completed.",
      "success"
    );

    console.log("DermAI: Upload and prediction completed.");

  } catch (error) {
    console.error(
      "DermAI upload/prediction error:",
      error
    );

    setFeedback(
      `Processing failed: ${
        error.message || "Unknown error"
      }. Check the browser console for details.`,
      "error"
    );

    // Preserve saved case details if upload succeeded
    // but the prediction request failed.

  } finally {
    isUploading = false;

    if (uploadButton) {
      uploadButton.disabled = !selectedFile;
      uploadButton.textContent = "Predict";
    }

    if (removeButton) {
      removeButton.disabled = false;
    }

    if (imageInput) {
      imageInput.disabled = false;
    }

    checkBackend();
  }
}

// ============================================
// Button and form initialization
// ============================================

if (uploadButton) {
  uploadButton.textContent = "Predict";
  uploadButton.disabled = true;

  uploadButton.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();

    uploadImage();
  });

  // Prevent a surrounding form from submitting and
  // refreshing the page during prediction.
  const parentForm = uploadButton.closest("form");

  if (parentForm) {
    parentForm.addEventListener("submit", event => {
      event.preventDefault();
    });
  }
} else {
  console.error(
    'DermAI: Could not find the button with id="upload-button".'
  );
}

// ============================================
// Navigation
// ============================================

document.querySelectorAll(".nav-item").forEach(item => {
  item.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(nav => {
      nav.classList.remove("active");
    });

    item.classList.add("active");
  });
});

// ============================================
// Start backend health check
// ============================================

checkBackend();

console.log("DermAI app.js loaded successfully");
