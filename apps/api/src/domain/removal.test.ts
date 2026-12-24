// The removal status (story 12.1): every outcome of the covering attempt, and
// that only a recorded check that said `removed` is ever `verified`.
import { describe, expect, it } from "vitest";
import {
  deriveRemoval,
  removalNeedsRun,
  type RecordedCheck,
  type Removal,
} from "./removal.js";
import type {
  DispatchAttempt,
  DispatchOutcome,
  RunState,
} from "./visibility.js";

const R = 5n;
const at = "2026-12-24T11:00:00.000Z";
const removal: Removal = { contentVersion: R, check: null };
const checked = (check: RecordedCheck): Removal => ({ ...removal, check });
const verified = checked({ result: "removed", at, attempt: "7" });
const cached = checked({
  result: "reachable",
  cause: "cached_copy",
  at,
  attempt: "7",
});
const unclear = checked({
  result: "inconclusive",
  cause: "server_error",
  at,
  attempt: "7",
});

const attempt = (
  outcome: DispatchOutcome,
  more: Partial<DispatchAttempt> = {},
): DispatchAttempt => ({
  number: "7",
  contentVersion: R,
  outcome,
  pendingExpired: false,
  sameEpoch: true,
  ...more,
});

const none: RunState = { kind: "none" };
const unreadable: RunState = { kind: "unavailable" };
const running: RunState = { kind: "run", completed: false, success: false };
const failed: RunState = { kind: "run", completed: true, success: false };
const succeeded: RunState = { kind: "run", completed: true, success: true };
const RUNS = [none, unreadable, running, failed, succeeded];
const OUTCOMES: DispatchOutcome[] = [
  "pending",
  "dispatched",
  "unknown",
  "failed",
];
const of = (item: Removal, a: DispatchAttempt | null, run: RunState = none) =>
  deriveRemoval(item, { attempt: a, run });

describe("deriveRemoval", () => {
  it("without a check that said removed, no observation is ever verified", () => {
    for (const item of [removal, cached, unclear]) {
      for (const run of RUNS) {
        expect(of(item, null, run).status).not.toBe("verified");
        for (const outcome of OUTCOMES) {
          for (const more of [
            {},
            { number: "8" },
            { pendingExpired: true },
            { contentVersion: R + 9n },
            { contentVersion: R - 1n },
            { sameEpoch: false },
          ]) {
            expect(of(item, attempt(outcome, more), run).status).not.toBe(
              "verified",
            );
          }
        }
      }
    }
  });

  it("a check that said removed stands, whatever a later attempt does", () => {
    for (const run of RUNS) {
      for (const a of [null, attempt("failed", { number: "8" })]) {
        expect(of(verified, a, run)).toEqual({ status: "verified" });
      }
    }
  });

  it.each([
    ["never dispatched", null],
    ["of an earlier version", attempt("failed", { contentVersion: R - 1n })],
    ["from before a restore", attempt("failed", { sameEpoch: false })],
  ])("an attempt %s says nothing: not started", (_name, a) => {
    expect(of(removal, a)).toEqual({
      status: "requested",
      reason: "not_started",
    });
  });

  it("names why, for each state of the covering deployment", () => {
    const requested = (reason: string) => ({ status: "requested", reason });
    const failure = (reason: string) => ({ status: "failed", reason });
    expect(of(removal, attempt("pending"))).toEqual(requested("deploying"));
    expect(of(removal, attempt("pending", { pendingExpired: true }))).toEqual(
      requested("dispatch_unconfirmed"),
    );
    expect(of(removal, attempt("unknown"))).toEqual(
      requested("dispatch_unconfirmed"),
    );
    expect(of(removal, attempt("failed"))).toEqual(failure("dispatch_refused"));
    const dispatched = attempt("dispatched");
    expect(of(removal, dispatched, unreadable)).toEqual(
      requested("deployment_unreadable"),
    );
    expect(of(removal, dispatched, running)).toEqual(requested("deploying"));
    expect(of(removal, dispatched, failed)).toEqual(
      failure("deployment_failed"),
    );
    expect(of(removal, dispatched, succeeded)).toEqual(requested("check_due"));
  });

  it("a check that did not pass stands for its own deployment; after a newer one a check is due again", () => {
    const same = attempt("dispatched");
    expect(of(cached, same)).toEqual({
      status: "failed",
      reason: "still_reachable",
      cause: "cached_copy",
    });
    expect(of(unclear, same)).toEqual({
      status: "requested",
      reason: "check_inconclusive",
      cause: "server_error",
    });
    const newer = attempt("dispatched", { number: "8" });
    expect(of(cached, newer, running)).toMatchObject({ reason: "deploying" });
    expect(of(cached, newer, succeeded)).toMatchObject({ reason: "check_due" });
  });
});

it("removalNeedsRun: only while the covering deployment's end is not known", () => {
  const dispatched = attempt("dispatched");
  expect(removalNeedsRun(removal, dispatched)).toBe(true);
  expect(removalNeedsRun(cached, attempt("dispatched", { number: "8" }))).toBe(
    true,
  );
  expect(removalNeedsRun(cached, dispatched)).toBe(false);
  expect(removalNeedsRun(verified, dispatched)).toBe(false);
  expect(removalNeedsRun(removal, null)).toBe(false);
  expect(removalNeedsRun(removal, attempt("unknown"))).toBe(false);
  for (const more of [{ contentVersion: 4n }, { sameEpoch: false }]) {
    expect(removalNeedsRun(removal, attempt("dispatched", more))).toBe(false);
  }
});
