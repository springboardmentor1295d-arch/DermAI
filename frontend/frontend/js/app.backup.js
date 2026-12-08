
"use strict";

// ============================================
// DermAI â€” Frontend Application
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
    uploadButton.textContent = "Upload Image";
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
    uploadButton.textContent = "Upload Image";
  }

  resetReport();

  setFeedback(
    "Image ready. Select Upload Image to save your case.",
    "success"
  );
}

// File picker
if (imageInput) {
  imageInput.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (file) {
      selectFile(file);
    }
  });
}

// Remove button
if (removeButton) {
  removeButton.addEventListener("click", event => {
    event.preventDefault();
    resetSelection();
  });
}

// Drag and drop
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
    const message =
      typeof data.detail === "string"
        ? data.detail
        : `Request failed with HTTP ${response.status}.`;

    throw new Error(message);
  }

  return data;
}

// ============================================
// Render saved case details
// ============================================

function renderSavedCase(data) {
  if (!reportDetails || !emptyReport) {
    setFeedback(
      "Case saved, but report elements are missing. Check index.html.",
      "error"
    );
    return;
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
      "Your image has been saved. AI analysis has not been run."
    )
  );

  reportDetails.appendChild(
    createTextElement("p", `Case ID: ${data.case_id}`)
  );

  reportDetails.appendChild(
    createTextElement("p", `Status: ${data.status}`)
  );

  if (data.width && data.height) {
    reportDetails.appendChild(
      createTextElement(
        "p",
        `Image dimensions: ${data.width} Ã— ${data.height} pixels`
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

  reportDetails.appendChild(
    createTextElement(
      "p",
      "Research prototype only. This application does not provide a medical diagnosis.",
      "medical-notice"
    )
  );
}

// ============================================
// Upload image and save case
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

  setFeedback("Uploading and validating your image...");

  try {
    const formData = new FormData();

    // The FastAPI endpoint expects the multipart field named "file".
    formData.append("image", fileToUpload);

    const response = await fetch(
      `${API_BASE_URL}/cases/upload`,
      {
        method: "POST",
        body: formData
      }
    );

    const data = await readApiResponse(response);

    if (!data.case_id) {
      throw new Error(
        "The API response did not include a case ID."
      );
    }

    renderSavedCase(data);

    setFeedback(
      "Image uploaded and case saved. AI analysis has not been run.",
      "success"
    );
  } catch (error) {
    console.error("DermAI upload error:", error);

    setFeedback(
      `${error.message || "Something went wrong."} You can retry without selecting the image again.`,
      "error"
    );
  } finally {
    isUploading = false;

    if (uploadButton) {
      uploadButton.disabled = !selectedFile;
      uploadButton.textContent = "Upload Image";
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
  uploadButton.textContent = "Upload Image";
  uploadButton.disabled = true;

  uploadButton.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    uploadImage();
  });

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

// Navigation
document.querySelectorAll(".nav-item").forEach(item => {
  item.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(nav => {
      nav.classList.remove("active");
    });

    item.classList.add("active");
  });
});

// Start backend health check.
checkBackend();

console.log("DermAI app.js loaded successfully");


