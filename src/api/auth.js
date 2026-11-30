import { apiRequest } from "./client.js";

export async function registerUser({ email, password, role = "user", doctorId = "", fullName = "", age = null, gender = "" }) {
  return apiRequest("/auth/register", {
    method: "POST",
    body: {
      email,
      password,
      role,
      doctor_id: doctorId || undefined,
      full_name: fullName || undefined,
      age: age ? Number(age) : undefined,
      gender: gender || undefined,
    },
  });
}

export async function loginUser(email, password, doctorId = "") {
  return apiRequest("/auth/login", {
    method: "POST",
    body: { email, password, doctor_id: doctorId || undefined },
  });
}

export async function demoLogin(role = "clinician", doctorId = "", fullName = "") {
  return apiRequest("/auth/demo-login", {
    method: "POST",
    body: { role, doctor_id: doctorId || undefined, full_name: fullName || undefined },
  });
}

export async function fetchMe() {
  return apiRequest("/auth/me");
}
