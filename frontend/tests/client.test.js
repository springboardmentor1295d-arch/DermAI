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
  api.configureApi({ getToken: () => null, onUnauthorized: () => {} });
});

test("login sends form fields username/password and no auth header", async () => {
  nextResponse = () => jsonResponse(200, { access_token: "t", token_type: "bearer", expires_in: 3600 });
  api.configureApi({ getToken: () => "stale-token" });
  const out = await api.login("me@example.com", "secret-pass");
  assert.equal(out.access_token, "t");
  const { url, options } = calls[0];
  assert.match(url, /\/api\/v1\/auth\/login$/);
  assert.equal(options.method, "POST");
  assert.equal(options.body.get("username"), "me@example.com");
  assert.equal(options.body.get("password"), "secret-pass");
  assert.equal(options.headers.Authorization, undefined);
});

test("register sends JSON", async () => {
  nextResponse = () => jsonResponse(201, { user_id: "u", email: "a@b.co", role: "patient" });
  await api.register("a@b.co", "long-enough-pass");
  const { options } = calls[0];
  assert.equal(options.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(options.body), { email: "a@b.co", password: "long-enough-pass" });
});

test("protected calls carry the bearer token", async () => {
  api.configureApi({ getToken: () => "abc" });
  await api.listCases({ limit: 10, offset: 5 });
  assert.match(calls[0].url, /\/api\/v1\/cases\?limit=10&offset=5$/);
  assert.equal(calls[0].options.headers.Authorization, "Bearer abc");
});

test("upload posts one multipart field named file", async () => {
  nextResponse = () => jsonResponse(201, { case_id: "c", case_status: "uploaded", image: {} });
  const file = new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" });
  api.configureApi({ getToken: () => "abc" });
  await api.uploadImage("case-1", file);
  const { url, options } = calls[0];
  assert.match(url, /\/api\/v1\/cases\/case-1\/images$/);
  assert.equal(options.method, "POST");
  assert.ok(options.body instanceof FormData);
  assert.equal(options.body.get("file").name, "a.png");
  assert.equal(options.headers["Content-Type"], undefined); // the browser must set the multipart boundary itself
});

test("backend error JSON becomes an ApiError with code, message, details", async () => {
  nextResponse = () =>
    jsonResponse(422, { error: { code: "corrupted_image", message: "The image file is corrupted or incomplete." } });
  await assert.rejects(api.getCase("x"), (err) => {
    assert.ok(err instanceof api.ApiError);
    assert.equal(err.status, 422);
    assert.equal(err.code, "corrupted_image");
    assert.equal(err.message, "The image file is corrupted or incomplete.");
    return true;
  });
});

test("a non-JSON error body gives a generic message", async () => {
  nextResponse = () => new Response("<html>Bad gateway</html>", { status: 502 });
  await assert.rejects(api.getCase("x"), (err) => err.status === 502 && /HTTP 502/.test(err.message));
});

test("network failure becomes a friendly ApiError with status 0", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  await assert.rejects(api.getCase("x"), (err) => err.status === 0 && err.code === "network_error");
});

test("401 on a protected call notifies the app; 401 on login does not", async () => {
  let notified = [];
  api.configureApi({ getToken: () => "abc", onUnauthorized: (code) => notified.push(code) });
  nextResponse = () => jsonResponse(401, { error: { code: "token_expired", message: "expired" } });
  await assert.rejects(api.me());
  assert.deepEqual(notified, ["token_expired"]);

  notified = [];
  nextResponse = () => jsonResponse(401, { error: { code: "invalid_credentials", message: "Incorrect" } });
  await assert.rejects(api.login("a@b.co", "wrong"));
  assert.deepEqual(notified, []);
});

test("image content is returned as a Blob", async () => {
  nextResponse = () => new Response(new Uint8Array([9, 8, 7]), { status: 200, headers: { "Content-Type": "image/png" } });
  const blob = await api.fetchImageBlob("c1", "i1");
  assert.ok(blob instanceof Blob);
  assert.equal(blob.size, 3);
  assert.match(calls[0].url, /\/cases\/c1\/images\/i1\/content$/);
});

test("deleteCase succeeds with 204 No Content without throwing unexpected end of JSON", async () => {
  nextResponse = () => new Response(null, { status: 204 });
  const result = await api.deleteCase("case-to-delete-123");
  assert.equal(result, null);
  const { url, options } = calls[0];
  assert.match(url, /\/cases\/case-to-delete-123$/);
  assert.equal(options.method, "DELETE");
});

test("deleteCase succeeds with 200 JSON response", async () => {
  nextResponse = () => jsonResponse(200, { message: "Case deleted successfully" });
  const result = await api.deleteCase("case-to-delete-456");
  assert.deepEqual(result, { message: "Case deleted successfully" });
  const { url, options } = calls[0];
  assert.match(url, /\/cases\/case-to-delete-456$/);
  assert.equal(options.method, "DELETE");
});
