import { test } from "node:test";
import assert from "node:assert/strict";
import { EDUCATIONAL_TOPICS, QUIZ_QUESTIONS } from "./utils/learnData.js";

test("EDUCATIONAL_TOPICS contains the required 6 healthcare education cards", () => {
  assert.equal(EDUCATIONAL_TOPICS.length, 6);

  const ids = EDUCATIONAL_TOPICS.map((t) => t.id);
  assert.ok(ids.includes("skin-conditions"), "Includes Skin Conditions Library");
  assert.ok(ids.includes("abcde-guide"), "Includes ABCDE Melanoma Guide");
  assert.ok(ids.includes("photo-guide"), "Includes How to Take a Good Skin Photo");
  assert.ok(ids.includes("prevention-guide"), "Includes Skin Care & Prevention");
  assert.ok(ids.includes("dermatologist-guide"), "Includes When to Visit a Dermatologist");
  assert.ok(ids.includes("ai-predictions"), "Includes Understanding AI Predictions");

  for (const topic of EDUCATIONAL_TOPICS) {
    assert.ok(topic.title, "Topic has title");
    assert.ok(topic.category, "Topic has category");
    assert.ok(topic.sections.length > 0, "Topic has sections");
  }
});

test("QUIZ_QUESTIONS contains valid educational questions and exactly one correct answer each", () => {
  assert.ok(QUIZ_QUESTIONS.length >= 5, "Has at least 5 quiz questions");

  for (const q of QUIZ_QUESTIONS) {
    assert.ok(q.question, "Question has prompt text");
    assert.ok(q.options.length >= 4, "Question has at least 4 options");
    const correctOptions = q.options.filter((o) => o.isCorrect);
    assert.equal(correctOptions.length, 1, `Question "${q.question}" must have exactly one correct answer`);
    for (const opt of q.options) {
      assert.ok(opt.rationale, "Option has an educational rationale");
    }
  }
});
