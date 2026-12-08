// All HTTP calls live here, so pages and components never build URLs or headers themselves.
// The routes and field names below follow backend/README.md (the API contract).
const defaultBaseUrl =
  typeof window !== "undefined"
    ? ""
    : "http://127.0.0.1:8000";

const BASE_URL = (import.meta.env?.VITE_API_URL || defaultBaseUrl).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "ApiError";
    this.status = status; // 0 = the server could not be reached
    this.code = code;
    this.details = details;
  }
}

let getToken = () => null;
let onUnauthorized = () => {};

export function configureApi({ getToken: tokenGetter, onUnauthorized: handler }) {
  if (tokenGetter) getToken = tokenGetter;
  if (handler) onUnauthorized = handler;
}

async function request(path, { method = "GET", headers = {}, body, auth = true, as = "json" } = {}) {
  const finalHeaders = { ...headers };
  const token = getToken();
  if (auth && token) finalHeaders.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { method, headers: finalHeaders, body });
  } catch {
    throw new ApiError(0, "network_error", "Cannot reach the server. Check that the backend is running.");
  }

  if (!response.ok) {
    let code = "http_error";
    let message = `The request failed (HTTP ${response.status}).`;
    let details;
    try {
      const text = await response.text();
      if (text) {
        const data = JSON.parse(text);
        if (data && data.error) ({ code, message, details } = data.error);
        else if (data && data.detail) message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
        else if (data && data.message) message = data.message;
      }
    } catch {
      /* the body was not the standard error JSON: keep the generic message */
    }
    if (response.status === 401 && auth) onUnauthorized(code);
    throw new ApiError(response.status, code, message, details);
  }
  if (response.status === 204 || response.headers.get("content-length") === "0") {
    return null;
  }
  if (as === "blob") {
    return response.blob();
  }
  try {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

// ---- auth ----
export const register = (email, password) =>
  request("/api/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    auth: false,
  });

// The login endpoint takes FORM fields; "username" holds the e-mail address.
export const login = (email, password) =>
  request("/api/v1/auth/login", {
    method: "POST",
    body: new URLSearchParams({ username: email, password }),
    auth: false,
  });

export const me = () => request("/api/v1/auth/me");

export const changePassword = (current_password, new_password) =>
  request("/api/v1/auth/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ current_password, new_password }),
  });

// ---- cases ----
export const createCase = () => request("/api/v1/cases", { method: "POST" });

export const listCases = ({ limit = 50, offset = 0 } = {}) =>
  request(`/api/v1/cases?limit=${limit}&offset=${offset}`);

export const getCase = (caseId) => request(`/api/v1/cases/${encodeURIComponent(caseId)}`);

export const deleteCase = (caseId) =>
  request(`/api/v1/cases/${encodeURIComponent(caseId)}`, { method: "DELETE" });

export function uploadImage(caseId, file) {
  const form = new FormData();
  form.append("file", file); // the backend expects exactly one multipart field named "file"
  return request(`/api/v1/cases/${encodeURIComponent(caseId)}/images`, { method: "POST", body: form });
}

export const fetchImageBlob = (caseId, imageId) =>
  request(`/api/v1/cases/${encodeURIComponent(caseId)}/images/${encodeURIComponent(imageId)}/content`, {
    as: "blob",
  });

// ---- analysis & explainability ----
export const analyzeImage = (caseId, imageId, topN = 3) =>
  request(`/api/v1/cases/${encodeURIComponent(caseId)}/images/${encodeURIComponent(imageId)}/analyze?top_n=${topN}`, {
    method: "POST",
  });

export const fetchHeatmapBlob = (caseId, imageId) =>
  request(`/api/v1/cases/${encodeURIComponent(caseId)}/images/${encodeURIComponent(imageId)}/heatmap`, {
    as: "blob",
  });

export const listCasePredictions = (caseId) =>
  request(`/api/v1/cases/${encodeURIComponent(caseId)}/predictions`);

export function checkImageQuality(file) {
  const form = new FormData();
  form.append("file", file);
  return request("/api/v1/images/quality-check", { method: "POST", body: form });
}

// ---- ai-powered reports & checklist ----
export const generateCaseReport = (caseId, predictionId = null) => {
  const query = predictionId ? `?prediction_id=${encodeURIComponent(predictionId)}` : "";
  return request(`/api/v1/cases/${encodeURIComponent(caseId)}/reports/generate${query}`, { method: "POST" });
};

export const saveCaseReport = (caseId, reportData) =>
  request(`/api/v1/cases/${encodeURIComponent(caseId)}/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(reportData),
  });

export const listCaseReports = (caseId) =>
  request(`/api/v1/cases/${encodeURIComponent(caseId)}/reports`);

export const listUserReports = ({ limit = 50, offset = 0 } = {}) =>
  request(`/api/v1/reports?limit=${limit}&offset=${offset}`);

export const getReport = (reportId) =>
  request(`/api/v1/reports/${encodeURIComponent(reportId)}`);

export const deleteReport = (reportId) =>
  request(`/api/v1/reports/${encodeURIComponent(reportId)}`, { method: "DELETE" });

// ---- clinician portal ----
export const getClinicianStats = () => request("/api/v1/clinician/stats");

export const listClinicianCases = ({ urgency, status, reviewed, search, limit = 50, offset = 0 } = {}) => {
  const params = new URLSearchParams();
  if (urgency && urgency !== "all") params.append("urgency", urgency);
  if (status && status !== "all") params.append("status", status);
  if (reviewed !== undefined && reviewed !== null && reviewed !== "all") params.append("reviewed", reviewed);
  if (search) params.append("search", search);
  params.append("limit", limit);
  params.append("offset", offset);
  return request(`/api/v1/clinician/cases?${params.toString()}`);
};

export const saveClinicianNotes = (caseId, { notes, verdict }) =>
  request(`/api/v1/clinician/cases/${encodeURIComponent(caseId)}/notes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ notes, verdict }),
  });

// ---- admin portal ----
export const getAdminStats = () => request("/api/v1/admin/stats");

export const listAdminUsers = ({ search, role, limit = 50, offset = 0 } = {}) => {
  const params = new URLSearchParams();
  if (search) params.append("search", search);
  if (role && role !== "all") params.append("role", role);
  params.append("limit", limit);
  params.append("offset", offset);
  return request(`/api/v1/admin/users?${params.toString()}`);
};

export const updateUserRole = (userId, role) =>
  request(`/api/v1/admin/users/${encodeURIComponent(userId)}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });

export const updateUserStatus = (userId, isActive) =>
  request(`/api/v1/admin/users/${encodeURIComponent(userId)}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_active: isActive }),
  });



