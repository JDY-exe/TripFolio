const assert = require("node:assert/strict");
const test = require("node:test");
const { validatePollDraft, getPollWinner } = require("../utils/pollDraft");
const draft = () => ({
  question: " Dinner? ",
  startTime: "2035-01-02T18:00:00Z",
  endTime: "2035-01-02T19:00:00Z",
  expiresAt: "2035-01-01T12:00:00Z",
  options: [
    {
      title: " Cafe ",
      address: " 1 Main St ",
      eventType: "restaurant",
      referenceUrl: "https://example.com",
    },
    { title: "Bistro", address: "2 Main St", eventType: "restaurant" },
  ],
});
const trip = { startDate: "2035-01-01", endDate: "2035-01-05" };
test("event polls normalize complete proposals and preserve reference links", () => {
  const result = validatePollDraft(draft(), trip);
  assert.equal(result.question, "Dinner?");
  assert.equal(result.options[0].title, "Cafe");
  assert.equal(result.options[0].address, "1 Main St");
  assert.equal(result.options[0].referenceUrl, "https://example.com/");
  assert.equal(result.options[1].notes, "");
});
test("rejects malformed, incomplete, duplicate and booking-backed proposals", () => {
  assert.ok(validatePollDraft(undefined).error);
  for (const options of [
    [],
    ["A", "B"],
    [draft().options[0]],
    Array(7).fill(draft().options[0]),
    [draft().options[0], { ...draft().options[1], title: "cafe" }],
    [draft().options[0], { ...draft().options[1], address: "" }],
    [draft().options[0], { ...draft().options[1], eventType: "flight" }],
    [
      draft().options[0],
      { ...draft().options[1], referenceUrl: "javascript:alert(1)" },
    ],
  ]) {
    assert.ok(validatePollDraft({ ...draft(), options }).error);
  }
});
test("requires a future deadline before a valid in-trip slot", () => {
  for (const patch of [
    { expiresAt: null },
    { expiresAt: "2000-01-01" },
    { expiresAt: "2035-01-02T18:00:00Z" },
    { endTime: draft().startTime },
    { startTime: "invalid" },
    { endTime: "2035-01-06T19:00:00Z" },
  ]) {
    assert.ok(validatePollDraft({ ...draft(), ...patch }, trip).error);
  }
});
test("winner is unique, with deterministic ties and zero-vote fallback", () => {
  const poll = {
    options: [{ _id: "a" }, { _id: "b" }, { _id: "c" }],
    votes: [],
  };
  assert.equal(getPollWinner(poll)._id, "a");
  poll.votes = [{ optionId: "b" }];
  assert.equal(getPollWinner(poll)._id, "b");
  poll.votes.push({ optionId: "c" });
  assert.equal(getPollWinner(poll)._id, "b");
});

test("deadline presets are calculated by the server from publish time", () => {
  const now = Date.parse("2034-12-20T12:00:00Z");
  for (const [deadlinePreset, days] of [
    ["24hr", 1],
    ["3days", 3],
    ["week", 7],
  ]) {
    const result = validatePollDraft(
      { ...draft(), deadlinePreset, expiresAt: "invalid" },
      trip,
      now,
    );
    assert.equal(result.expiresAt.getTime(), now + days * 86400000);
  }
  assert.equal(
    validatePollDraft(
      { ...draft(), deadlinePreset: "tripStart" },
      trip,
      now,
    ).expiresAt.toISOString(),
    "2035-01-01T00:00:00.000Z",
  );
  assert.ok(
    validatePollDraft(
      { ...draft(), deadlinePreset: "week" },
      trip,
      Date.parse("2035-01-01"),
    ).error,
  );
  assert.ok(
    validatePollDraft({ ...draft(), deadlinePreset: "invalid" }, trip, now)
      .error,
  );
});
