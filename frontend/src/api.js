import axios from "axios";

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://127.0.0.1:8000" });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("dermai_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const authApi = {
  login: (data) => api.post("/api/v1/auth/login", data),
  register: (data) => api.post("/api/v1/auth/register", data),
  me: () => api.get("/api/v1/auth/me"),
  updateProfile: (data) => api.patch("/api/v1/auth/profile", data),
  changePassword: (data) => api.post("/api/v1/auth/change-password", data),
  logout: () => api.post("/api/v1/auth/logout"),
};
export const casesApi = {
  list: () => api.get("/api/v1/cases"),
  get: (id) => api.get(`/api/v1/cases/${id}`),
  image: (id) =>
  api.get(`/api/v1/cases/${id}/image`, {
    responseType: "blob",
  }),
  imageUrl: (id) => `${api.defaults.baseURL}/api/v1/cases/${id}/image`,
  quality: (id) => api.get(`/api/v1/cases/${id}/quality`),
  lesion: (id) => api.get(`/api/v1/cases/${id}/lesion`),
  gradcam: (id) => api.get(`/api/v1/cases/${id}/gradcam`, { responseType: "blob" }),
  prediction: (id) => api.get(`/api/v1/cases/${id}/prediction`),
  report: (id) => api.get(`/api/v1/cases/${id}/report/pdf`, { responseType: "blob" }),
  predict: (id) => api.post(`/api/v1/cases/${id}/predict`),
  predictions: () => api.get("/api/v1/predictions"),
  reports: () => api.get("/api/v1/reports"),
  review: (id) => api.post(`/api/v1/cases/${id}/review`),
  upload: (file) => {
    const form = new FormData();
    form.append("file", file);
    return api.post("/api/v1/images/upload", form);
  },
};
export const adminApi = {
  overview: () => api.get("/api/v1/admin/overview"),
  users: () => api.get("/api/v1/admin/users"),
  clinicians: () => api.get("/api/v1/admin/clinicians"),
  approveClinician: (userId) => api.post(`/api/v1/admin/clinicians/${userId}/approve`),
  auditLogs: (params) => api.get("/api/v1/admin/audit-logs", { params }),
  modelPerformance: () => api.get("/api/v1/admin/model-performance"),
};
export default api;
