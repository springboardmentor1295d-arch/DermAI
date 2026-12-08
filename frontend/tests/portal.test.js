import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import * as api from "../src/api/client.js";

let calls;
let nextResponse;

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  calls = [];
  nextResponse = () => jsonResponse(200, {});
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return nextResponse();
  };
  api.configureApi({ getToken: () => "doctor-token-123", onUnauthorized: () => {} });
});

test("getClinicianStats calls GET /api/v1/clinician/stats with auth token", async () => {
  nextResponse = () => jsonResponse(200, { total_cases: 5, high_risk_cases: 2, average_confidence: 85.5 });
  const data = await api.getClinicianStats();
  assert.equal(data.total_cases, 5);
  assert.match(calls[0].url, /\/api\/v1\/clinician\/stats$/);
  assert.equal(calls[0].options.headers.Authorization, "Bearer doctor-token-123");
});

test("listClinicianCases formats urgency, search and pagination params", async () => {
  nextResponse = () => jsonResponse(200, { total: 1, cases: [] });
  await api.listClinicianCases({ urgency: "high", search: "mel", limit: 25, offset: 0 });
  assert.match(calls[0].url, /\/api\/v1\/clinician\/cases\?urgency=high&search=mel&limit=25&offset=0$/);
  assert.equal(calls[0].options.headers.Authorization, "Bearer doctor-token-123");
});

test("saveClinicianNotes posts notes and verdict to case endpoint", async () => {
  nextResponse = () => jsonResponse(200, { status: "ok", message: "Saved" });
  await api.saveClinicianNotes("case-abc", { notes: "Atypical nevus", verdict: "Biopsy Recommended" });
  const { url, options } = calls[0];
  assert.match(url, /\/api\/v1\/clinician\/cases\/case-abc\/notes$/);
  assert.equal(options.method, "POST");
  assert.deepEqual(JSON.parse(options.body), { notes: "Atypical nevus", verdict: "Biopsy Recommended" });
});

test("getAdminStats calls GET /api/v1/admin/stats", async () => {
  nextResponse = () => jsonResponse(200, { health: { status: "ok" } });
  await api.getAdminStats();
  assert.match(calls[0].url, /\/api\/v1\/admin\/stats$/);
});

test("listAdminUsers formats query params and fetches users", async () => {
  nextResponse = () => jsonResponse(200, { total: 3, users: [] });
  await api.listAdminUsers({ role: "clinician", limit: 50 });
  assert.match(calls[0].url, /\/api\/v1\/admin\/users\?role=clinician&limit=50&offset=0$/);
});

test("updateUserRole patches user role", async () => {
  nextResponse = () => jsonResponse(200, { status: "ok", new_role: "clinician" });
  await api.updateUserRole("user-123", "clinician");
  const { url, options } = calls[0];
  assert.match(url, /\/api\/v1\/admin\/users\/user-123\/role$/);
  assert.equal(options.method, "PATCH");
  assert.deepEqual(JSON.parse(options.body), { role: "clinician" });
});

test("updateUserStatus patches user active state", async () => {
  nextResponse = () => jsonResponse(200, { status: "ok", is_active: false });
  await api.updateUserStatus("user-123", false);
  const { url, options } = calls[0];
  assert.match(url, /\/api\/v1\/admin\/users\/user-123\/status$/);
  assert.equal(options.method, "PATCH");
  assert.deepEqual(JSON.parse(options.body), { is_active: false });
});
