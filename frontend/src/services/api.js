const DEFAULT_API_BASE_URL = import.meta.env.DEV ? "http://127.0.0.1:8000" : "/api";
const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL || "";
const isLocalApiUrl = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::|\/|$)/i.test(configuredApiBaseUrl);
const selectedApiBaseUrl = import.meta.env.PROD && isLocalApiUrl
  ? DEFAULT_API_BASE_URL
  : configuredApiBaseUrl || DEFAULT_API_BASE_URL;
export const API_BASE_URL = selectedApiBaseUrl
  .replace(/\/$/, "");
const EXPECTED_API_CONTRACT = "dermai-auth-cases-v1";

function apiMismatchError() {
  const error = new Error(
    `A different or older API service is responding at ${API_BASE_URL}. Check ${API_BASE_URL}/health for api_contract: ${EXPECTED_API_CONTRACT}.`,
  );
  error.code = "DERMAI_API_MISMATCH";
  return error;
}

async function readResponse(response) {
  const raw = await response.text();
  let data = {};
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = { detail: raw };
    }
  }

  if (!response.ok) {
    const detail = data.detail;
    const message = typeof detail === "string"
      ? detail
      : detail
        ? JSON.stringify(detail)
        : `Request failed with status ${response.status}.`;
    throw new Error(message);
  }
  return data;
}

function authHeaders() {
  const token = window.sessionStorage.getItem("dermai_access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function getApiHealth(signal) {
  const response = await fetch(`${API_BASE_URL}/health`, { signal });
  if (response.status === 404) throw apiMismatchError();
  const data = await readResponse(response);
  if (data.service !== "DermAI API" || data.api_contract !== EXPECTED_API_CONTRACT) {
    throw apiMismatchError();
  }
  return data;
}

export async function registerAccount(email, password) {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (response.status === 404) throw apiMismatchError();
  return readResponse(response);
}

export async function loginAccount(email, password) {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (response.status === 404) throw apiMismatchError();
  return readResponse(response);
}

export async function getCurrentUser(signal) {
  const response = await fetch(`${API_BASE_URL}/auth/me`, { headers: authHeaders(), signal });
  return readResponse(response);
}

export async function uploadImage(file, signal) {
  const formData = new FormData();
  // Matches the documented FastAPI contract exactly.
  formData.append("image", file);
  const response = await fetch(`${API_BASE_URL}/cases/upload`, {
    method: "POST",
    headers: authHeaders(),
    body: formData,
    signal,
  });
  const result = await readResponse(response);

  if (!result.case_id || !result.image_id) {
    throw new Error("The API response did not include a case and image ID.");
  }
  return result;
}

export async function analyzeCase(caseId, signal) {
  const response = await fetch(`${API_BASE_URL}/cases/${encodeURIComponent(caseId)}/analyze`, {
    method: "POST", headers: authHeaders(), signal,
  });
  return readResponse(response);
}

export async function getCases(signal) {
  const response = await fetch(`${API_BASE_URL}/cases`, { headers: authHeaders(), signal });
  return readResponse(response);
}

export async function getCase(caseId, signal) {
  const response = await fetch(`${API_BASE_URL}/cases/${encodeURIComponent(caseId)}`, { headers: authHeaders(), signal });
  return readResponse(response);
}

export async function downloadCaseReport(caseId) {
  const response = await fetch(`${API_BASE_URL}/cases/${encodeURIComponent(caseId)}/report.pdf`, { headers: authHeaders() });
  if (!response.ok) return readResponse(response);
  return response.blob();
}

export async function getCaseGradcam(caseId, predictionId) {
  const response = await fetch(`${API_BASE_URL}/cases/${encodeURIComponent(caseId)}/predictions/${encodeURIComponent(predictionId)}/gradcam.png`, { headers: authHeaders() });
  if (!response.ok) return readResponse(response);
  return response.blob();
}
