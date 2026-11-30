const BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";

const TOKEN_KEY = "dermai_token";
const ROLE_KEY = "dermai_role";
const EMAIL_KEY = "dermai_email";
const DOCTOR_ID_KEY = "dermai_doctor_id";
const FULL_NAME_KEY = "dermai_full_name";
const AGE_KEY = "dermai_age";
const GENDER_KEY = "dermai_gender";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUserRole() {
  return localStorage.getItem(ROLE_KEY) || "user";
}

export function getUserEmail() {
  return localStorage.getItem(EMAIL_KEY) || "";
}

export function getDoctorId() {
  return localStorage.getItem(DOCTOR_ID_KEY) || "";
}

export function getFullName() {
  return localStorage.getItem(FULL_NAME_KEY) || "";
}

export function getUserAge() {
  return localStorage.getItem(AGE_KEY) || "";
}

export function getUserGender() {
  return localStorage.getItem(GENDER_KEY) || "";
}

export function setToken(token, role = "user", email = "", doctorId = "", fullName = "", age = "", gender = "") {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(ROLE_KEY, role);
    localStorage.setItem(EMAIL_KEY, email);
    if (doctorId) localStorage.setItem(DOCTOR_ID_KEY, doctorId);
    else localStorage.removeItem(DOCTOR_ID_KEY);
    if (fullName) localStorage.setItem(FULL_NAME_KEY, fullName);
    else localStorage.removeItem(FULL_NAME_KEY);
    if (age) localStorage.setItem(AGE_KEY, String(age));
    else localStorage.removeItem(AGE_KEY);
    if (gender) localStorage.setItem(GENDER_KEY, gender);
    else localStorage.removeItem(GENDER_KEY);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem(EMAIL_KEY);
    localStorage.removeItem(DOCTOR_ID_KEY);
    localStorage.removeItem(FULL_NAME_KEY);
    localStorage.removeItem(AGE_KEY);
    localStorage.removeItem(GENDER_KEY);
  }
}

export async function apiRequest(path, { method = "GET", body, token, isForm = false } = {}) {
  const headers = {};
  if (!isForm) headers["Content-Type"] = "application/json";
  const auth = token ?? getToken();
  if (auth) headers.Authorization = `Bearer ${auth}`;

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new Error(`Cannot connect to backend server at ${BASE_URL}. Please ensure the backend server is running (run_backend.bat).`);
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    if (response.status === 401) {
      setToken(null);
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    let message = response.statusText;
    if (isJson && payload?.detail) {
      message = Array.isArray(payload.detail)
        ? payload.detail.map((d) => d.msg || JSON.stringify(d)).join("; ")
        : payload.detail;
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export function apiUrl(path) {
  return `${BASE_URL}${path}`;
}
