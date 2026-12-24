// Every row of the story 9.12 I/O matrix (plan), on the pure mapping.
import { describe, expect, it } from "vitest";
import {
  deriveVisibility,
  needsRun,
  type DispatchAttempt,
  type DispatchOutcome,
  type Observation,
  type RunState,
} from "./visibility.js";

const L = 5n;

const attempt = (
  outcome: DispatchOutcome,
  contentVersion = L,
  pendingExpired = false,
): DispatchAttempt => ({
  number: "1",
  contentVersion,
  outcome,
  pendingExpired,
  sameEpoch: true,
});

const queued: RunState = { kind: "run", completed: false, success: false };
const failed: RunState = { kind: "run", completed: true, success: false };
const succeeded: RunState = { kind: "run", completed: true, success: true };
const none: RunState = { kind: "none" };
const unreadable: RunState = { kind: "unavailable" };

const derive = (observation: Observation) => deriveVisibility(L, observation);

describe("deriveVisibility", () => {
  it("is Live when the site serves L or later, whatever GitHub says", () => {
    for (const observed of [L, L + 3n]) {
      for (const run of [none, unreadable, queued, failed, succeeded]) {
        for (const a of [
          null,
          attempt("failed"),
          attempt("unknown"),
          attempt("pending", L, true),
          attempt("dispatched"),
          attempt("dispatched", L - 1n),
        ]) {
          expect(derive({ observed, attempt: a, run })).toEqual({
            status: "live",
          });
        }
      }
    }
  });

  it("is Deploying while the attempt's run is not completed", () => {
    expect(
      derive({ observed: 4n, attempt: attempt("dispatched"), run: queued }),
    ).toEqual({ status: "deploying" });
    // A later attempt covers older items too.
    expect(
      derive({ observed: 1n, attempt: attempt("dispatched", 9n), run: queued }),
    ).toEqual({ status: "deploying" });
  });

  it("is Deploying while a dispatch request is still running (< 30 s)", () => {
    expect(
      derive({ observed: 4n, attempt: attempt("pending"), run: none }),
    ).toEqual({ status: "deploying" });
  });

  it("is Deployment failed when the run completed without success", () => {
    expect(
      derive({ observed: 4n, attempt: attempt("dispatched"), run: failed }),
    ).toEqual({ status: "deployment_failed" });
  });

  it("is Status unavailable when a successful run contradicts the site (D4)", () => {
    expect(
      derive({ observed: 4n, attempt: attempt("dispatched"), run: succeeded }),
    ).toEqual({ status: "status_unavailable" });
  });

  it("is Not yet deployed without an attempt for L, or after a refusal", () => {
    for (const a of [
      null,
      attempt("dispatched", L - 1n),
      attempt("unknown", L - 1n),
      attempt("pending", L - 1n),
      attempt("failed"),
      attempt("failed", L + 1n),
    ]) {
      for (const run of [none, unreadable, queued, failed, succeeded]) {
        expect(derive({ observed: 4n, attempt: a, run })).toEqual({
          status: "not_yet_deployed",
        });
      }
    }
  });

  it("is an unconfirmed dispatch for an unknown outcome or an expired pending (D6)", () => {
    for (const a of [attempt("unknown"), attempt("pending", L, true)]) {
      for (const observed of [4n, null]) {
        expect(derive({ observed, attempt: a, run: none })).toEqual({
          status: "status_unavailable",
          reason: "dispatch_unconfirmed",
        });
      }
    }
  });

  it("follows the run when the site is unreadable, otherwise is unavailable", () => {
    const observed = null;
    expect(
      derive({ observed, attempt: attempt("dispatched"), run: queued }),
    ).toEqual({ status: "deploying" });
    expect(
      derive({ observed, attempt: attempt("dispatched"), run: failed }),
    ).toEqual({ status: "deployment_failed" });
    expect(
      derive({ observed, attempt: attempt("dispatched"), run: succeeded }),
    ).toEqual({ status: "status_unavailable" });
    for (const a of [null, attempt("failed"), attempt("dispatched", L - 1n)]) {
      expect(derive({ observed, attempt: a, run: none })).toEqual({
        status: "status_unavailable",
      });
    }
    expect(
      derive({ observed, attempt: attempt("dispatched"), run: unreadable }),
    ).toEqual({ status: "status_unavailable" });
  });

  it("is never failed or Live when GitHub is unreadable and the site behind", () => {
    expect(
      derive({ observed: 4n, attempt: attempt("dispatched"), run: unreadable }),
    ).toEqual({ status: "status_unavailable" });
  });
});

describe("needsRun", () => {
  it("reads the run only for a dispatched attempt covering an item the site lacks", () => {
    expect(needsRun(L, 4n, attempt("dispatched"))).toBe(true);
    expect(needsRun(L, null, attempt("dispatched"))).toBe(true);
    expect(needsRun(L, L, attempt("dispatched"))).toBe(false);
    expect(needsRun(L, 4n, attempt("dispatched", L - 1n))).toBe(false);
    expect(needsRun(L, 4n, attempt("unknown"))).toBe(false);
    expect(needsRun(L, 4n, attempt("pending"))).toBe(false);
    expect(needsRun(L, 4n, null)).toBe(false);
  });
});
