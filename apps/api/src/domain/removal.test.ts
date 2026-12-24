// The removal status (story 12.1): every outcome of the covering attempt, and
// that only a recorded verification is ever `verified`.
import { describe, expect, it } from "vitest";
import { deriveRemoval, removalNeedsRun } from "./removal.js";
import type {
  DispatchAttempt,
  DispatchOutcome,
  RunState,
} from "./visibility.js";

const R = 5n;
const removal = { contentVersion: R, verifiedAt: null };
const verified = { ...removal, verifiedAt: "2026-12-24T11:00:00.000Z" };

const attempt = (
  outcome: DispatchOutcome,
  more: Partial<DispatchAttempt> = {},
): DispatchAttempt => ({
  contentVersion: R,
  outcome,
  pendingExpired: false,
  sameEpoch: true,
  ...more,
});

const none: RunState = { kind: "none" };
const RUNS: RunState[] = [
  none,
  { kind: "unavailable" },
  { kind: "run", completed: false, success: false },
  { kind: "run", completed: true, success: false },
  { kind: "run", completed: true, success: true },
];
const OUTCOMES: DispatchOutcome[] = [
  "pending",
  "dispatched",
  "unknown",
  "failed",
];

describe("deriveRemoval", () => {
  it("without a recorded verification no observation is ever verified", () => {
    for (const run of RUNS) {
      for (const outcome of OUTCOMES) {
        for (const more of [
          {},
          { pendingExpired: true },
          { contentVersion: R + 9n },
          { contentVersion: R - 1n },
          { sameEpoch: false },
        ]) {
          expect(
            deriveRemoval(removal, { attempt: attempt(outcome, more), run })
              .status,
          ).not.toBe("verified");
        }
      }
      expect(deriveRemoval(removal, { attempt: null, run }).status).toBe(
        "requested",
      );
    }
  });

  it("a recorded verification stands, whatever a later attempt does", () => {
    for (const run of RUNS) {
      expect(deriveRemoval(verified, { attempt: null, run })).toEqual({
        status: "verified",
      });
      expect(
        deriveRemoval(verified, { attempt: attempt("failed"), run }),
      ).toEqual({ status: "verified" });
    }
  });

  it.each([
    ["never dispatched", null],
    ["of an earlier version", attempt("failed", { contentVersion: R - 1n })],
    ["from before a restore", attempt("failed", { sameEpoch: false })],
  ])("an attempt %s says nothing: not started", (_name, a) => {
    expect(deriveRemoval(removal, { attempt: a, run: none })).toEqual({
      status: "requested",
      reason: "not_started",
    });
  });

  it("follows the covering attempt", () => {
    const of = (a: DispatchAttempt, run: RunState = none) =>
      deriveRemoval(removal, { attempt: a, run });
    expect(of(attempt("pending"))).toEqual({ status: "requested" });
    const unconfirmed = {
      status: "requested",
      reason: "dispatch_unconfirmed",
    };
    expect(of(attempt("pending", { pendingExpired: true }))).toEqual(
      unconfirmed,
    );
    expect(of(attempt("unknown"))).toEqual(unconfirmed);
    expect(of(attempt("failed"))).toEqual({ status: "failed" });
    const [, unreadable, running, failed, succeeded] = RUNS;
    for (const run of [unreadable, running, succeeded]) {
      expect(of(attempt("dispatched"), run)).toEqual({ status: "requested" });
    }
    expect(of(attempt("dispatched"), failed)).toEqual({
      status: "failed",
      failedRun: true,
    });
  });
});

it("removalNeedsRun: only an unverified removal with a covering, dispatched attempt", () => {
  expect(removalNeedsRun(removal, attempt("dispatched"))).toBe(true);
  expect(removalNeedsRun(verified, attempt("dispatched"))).toBe(false);
  expect(removalNeedsRun(removal, null)).toBe(false);
  expect(removalNeedsRun(removal, attempt("unknown"))).toBe(false);
  expect(
    removalNeedsRun(removal, attempt("dispatched", { contentVersion: 4n })),
  ).toBe(false);
  expect(
    removalNeedsRun(removal, attempt("dispatched", { sameEpoch: false })),
  ).toBe(false);
});
