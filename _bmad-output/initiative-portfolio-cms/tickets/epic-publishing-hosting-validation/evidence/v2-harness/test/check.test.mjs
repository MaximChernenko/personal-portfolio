import assert from "node:assert/strict";
import { test } from "node:test";
import { ancestryFromCompare, commitMessage, decide, parseIdentity, prePromotion } from "../lib/check.mjs";

const A = "a".repeat(40);
const B = "b".repeat(40);
const project = (metadata) => ({
  status: 200,
  body: { success: true, result: { canonical_deployment: metadata === null ? null : { deployment_trigger: { metadata } } } },
});

test("identity: parsed from canonical_deployment metadata", () => {
  assert.deepEqual(parseIdentity(project({ commit_message: "cv=12", commit_hash: A })), { readable: true, version: 12, commit: A });
  assert.deepEqual(parseIdentity(project(null)), { readable: true, empty: true });
  assert.equal(commitMessage(12), "cv=12");
  assert.throws(() => commitMessage(-1), RangeError);
});

test("identity: unreadable on HTTP errors, network errors and foreign metadata", () => {
  assert.deepEqual(parseIdentity({ status: 401, body: { success: false } }), { readable: false, reason: "HTTP 401" });
  assert.deepEqual(parseIdentity({ status: 403, body: null }), { readable: false, reason: "HTTP 403" });
  assert.deepEqual(parseIdentity(null), { readable: false, reason: "network error" });
  assert.equal(parseIdentity(project({ commit_message: "manual deploy", commit_hash: A })).readable, false);
  assert.equal(parseIdentity(project({ commit_message: "cv=3", commit_hash: "abc" })).readable, false);
  assert.equal(parseIdentity(project({ commit_message: "cv=3 extra", commit_hash: A })).readable, false);
});

test("decide: build when behind or empty, in-sync when equal, not-confirmed when unreadable", () => {
  assert.equal(decide({ version: 5 }, { readable: true, version: 4, commit: A }).action, "build");
  assert.equal(decide({ version: 5 }, { readable: true, empty: true }).action, "build");
  assert.equal(decide({ version: 5 }, { readable: true, version: 5, commit: A }).action, "in-sync"); // duplicate run
  assert.equal(decide({ version: 5 }, { readable: true, version: 6, commit: B }).action, "in-sync");
  assert.equal(decide({ version: 5 }, { readable: false, reason: "HTTP 401" }).action, "not-confirmed"); // invalid token
});

test("pre-promotion: promotes when production version <= ours and its commit is ancestor-or-equal", () => {
  assert.equal(prePromotion({ version: 5, commit: B }, { readable: true, version: 4, commit: A }, true).outcome, "promote");
  assert.equal(prePromotion({ version: 5, commit: A }, { readable: true, version: 5, commit: A }, null).outcome, "promote");
  assert.equal(prePromotion({ version: 5, commit: B }, { readable: true, version: 5, commit: A }, true).outcome, "promote");
  assert.equal(prePromotion({ version: 1, commit: A }, { readable: true, empty: true }, null).outcome, "promote");
});

test("pre-promotion: refuses a delayed or re-run old run (production newer)", () => {
  const r = prePromotion({ version: 5, commit: A }, { readable: true, version: 6, commit: B }, false);
  assert.deepEqual([r.promote, r.outcome], [false, "refuse"]);
  // Version check alone refuses, whatever ancestry says.
  assert.equal(prePromotion({ version: 5, commit: A }, { readable: true, version: 6, commit: B }, true).outcome, "refuse");
});

test("pre-promotion: refuses a non-ancestor commit and is not-confirmed when ancestry or production is unknown", () => {
  assert.equal(prePromotion({ version: 6, commit: A }, { readable: true, version: 5, commit: B }, false).outcome, "refuse");
  assert.equal(prePromotion({ version: 6, commit: A }, { readable: true, version: 5, commit: B }, null).outcome, "not-confirmed");
  const u = prePromotion({ version: 6, commit: A }, { readable: false, reason: "HTTP 403" }, true);
  assert.deepEqual([u.promote, u.outcome], [false, "not-confirmed"]);
});

test("ancestry from the GitHub compare status (base = production, head = ours)", () => {
  assert.equal(ancestryFromCompare("identical"), true);
  assert.equal(ancestryFromCompare("ahead"), true);
  assert.equal(ancestryFromCompare("behind"), false);
  assert.equal(ancestryFromCompare("diverged"), false);
  assert.equal(ancestryFromCompare(undefined), null);
});
