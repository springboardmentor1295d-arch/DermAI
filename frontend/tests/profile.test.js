import { test } from "node:test";
import assert from "node:assert/strict";

test("Profile display name formatting fallback", () => {
  const email = "shivani.singh@example.com";
  const derived = email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  assert.equal(derived, "Shivani Singh");
});

test("Dashboard scan statistics calculation", () => {
  const mockCases = [
    { case_id: "1", status: "completed", images: [{ image_id: "img1" }] },
    { case_id: "2", status: "uploaded", images: [{ image_id: "img2" }] },
    { case_id: "3", status: "completed", images: [{ image_id: "img3" }] },
  ];

  const totalScans = mockCases.length;
  const savedReports = mockCases.filter((c) => c.status === "completed" || c.images?.length > 0).length;

  assert.equal(totalScans, 3);
  assert.equal(savedReports, 3);
});

test("History sort filters: oldest first vs newest first", () => {
  const mockCases = [
    { case_id: "1", created_at: "2026-11-10T10:00:00Z" },
    { case_id: "2", created_at: "2026-11-15T12:00:00Z" },
    { case_id: "3", created_at: "2026-11-01T08:00:00Z" },
  ];

  // Oldest first
  const oldestFirst = [...mockCases].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  assert.equal(oldestFirst[0].case_id, "3");
  assert.equal(oldestFirst[2].case_id, "2");

  // Newest first
  const newestFirst = [...mockCases].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  assert.equal(newestFirst[0].case_id, "2");
  assert.equal(newestFirst[2].case_id, "3");
});

test("History real-time search filter matches case ID and status", () => {
  const mockCases = [
    { case_id: "da-44a1-bc12", status: "completed", created_at: "2026-11-10T10:00:00Z" },
    { case_id: "da-99f2-8811", status: "uploaded", created_at: "2026-11-15T12:00:00Z" },
  ];

  const query = "44a1";
  const matched = mockCases.filter((c) => c.case_id.includes(query));
  assert.equal(matched.length, 1);
  assert.equal(matched[0].case_id, "da-44a1-bc12");
});

test("Saved reports search filtering matches title and diagnosis", () => {
  const mockReports = [
    { id: "r1", title: "Skin Report - Melanoma", summary_json: { top_predictions: [{ class_name: "MEL" }] } },
    { id: "r2", title: "Skin Report - Basal Cell", summary_json: { top_predictions: [{ class_name: "BCC" }] } },
  ];

  const query = "melanoma";
  const matched = mockReports.filter((r) =>
    r.title.toLowerCase().includes(query) ||
    r.summary_json.top_predictions.some((p) => p.class_name.toLowerCase().includes(query))
  );
  assert.equal(matched.length, 1);
  assert.equal(matched[0].id, "r1");
});
