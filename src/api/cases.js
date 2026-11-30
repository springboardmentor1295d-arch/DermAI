import { apiRequest, apiUrl, getToken } from "./client.js";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png"];

export function validateLocalFile(file) {
  if (!file) return "Select a JPEG or PNG image.";
  if (!ALLOWED.includes(file.type) && !/\.(jpe?g|png)$/i.test(file.name)) {
    return "Unsupported format. Use JPEG or PNG.";
  }
  if (file.size > MAX_BYTES) {
    return "File is larger than 10 MB.";
  }
  if (file.size === 0) {
    return "File is empty.";
  }
  return null;
}

export async function uploadCase(file, modelName = "mobilenet") {
  const form = new FormData();
  form.append("file", file);
  return apiRequest(`/cases/upload?model_name=${modelName}`, {
    method: "POST",
    body: form,
    isForm: true,
  });
}

export async function analyzeCase(caseId, modelName = "mobilenet") {
  return apiRequest(`/cases/${caseId}/analyze?model_name=${modelName}`, {
    method: "POST",
  });
}

export async function reviewCase(caseId, reviewData) {
  return apiRequest(`/cases/${caseId}/review`, {
    method: "POST",
    body: reviewData,
  });
}

export async function listCases() {
  return apiRequest("/cases");
}

export async function getCase(caseId) {
  return apiRequest(`/cases/${caseId}`);
}

export async function deleteCase(caseId) {
  return apiRequest(`/cases/${caseId}`, { method: "DELETE" });
}

export async function getDashboardAnalytics() {
  return apiRequest("/analytics/dashboard");
}

export async function getModelsAnalytics() {
  return apiRequest("/analytics/models");
}

export async function getCuratedSamples() {
  return apiRequest("/analytics/samples");
}

export async function fetchOwnedImage(path) {
  const token = getToken();
  const res = await fetch(apiUrl(path), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("Could not load image");
  return URL.createObjectURL(await res.blob());
}
