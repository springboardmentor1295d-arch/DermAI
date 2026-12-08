import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_SIZE_BYTES, validateImageFile } from "../src/utils/imageValidation.js";
import { describeError } from "../src/utils/errors.js";
import { formatBytes, shortId } from "../src/utils/format.js";

const fakeFile = (type, size) => ({ type, size, name: "x" });

test("accepts JPEG and PNG within the limit", () => {
  assert.equal(validateImageFile(fakeFile("image/jpeg", 1000)).ok, true);
  assert.equal(validateImageFile(fakeFile("image/png", MAX_SIZE_BYTES)).ok, true);
});

test("rejects unsupported types with a clear message", () => {
  for (const type of ["image/gif", "text/plain", "application/pdf", ""]) {
    const r = validateImageFile(fakeFile(type, 1000));
    assert.equal(r.ok, false);
    assert.equal(r.code, "unsupported_type");
    assert.match(r.message, /JPEG and PNG/);
  }
});

test("explains HEIC separately", () => {
  const r = validateImageFile(fakeFile("image/heic", 1000));
  assert.equal(r.code, "heic");
});

test("rejects empty and oversized files", () => {
  assert.equal(validateImageFile(fakeFile("image/png", 0)).code, "empty_file");
  const big = validateImageFile(fakeFile("image/png", MAX_SIZE_BYTES + 1));
  assert.equal(big.code, "file_too_large");
  assert.match(big.message, /limit/);
});

test("rejects a missing file", () => {
  assert.equal(validateImageFile(null).code, "no_file");
});

test("describeError shows the message and field problems only", () => {
  const out = describeError({ message: "Bad", details: [{ field: "body.password", problem: "too short" }] });
  assert.equal(out.message, "Bad");
  assert.deepEqual(out.lines, ["password: too short"]);
  assert.deepEqual(describeError(null), { message: "", lines: [] });
});

test("format helpers", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.equal(formatBytes(5 * 1024 * 1024), "5.0 MB");
  assert.equal(shortId("3f2b8c1e-5d4a"), "3f2b8c1e");
});
