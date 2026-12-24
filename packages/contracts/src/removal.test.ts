import { describe, expect, it } from "vitest";
import {
  REMOVAL_PRESENTATION,
  REMOVAL_REASONS,
  REMOVAL_STATUSES,
  type RemovalStatus,
  STATUS_ACTIONS,
  removalItemSchema,
  removalOffersRebuild,
  removalStatusSchema,
  statusActionSchema,
} from "./removal.js";

describe("removal statuses", () => {
  it("maps every value to exactly one presentation", () => {
    expect(Object.keys(REMOVAL_PRESENTATION).sort()).toEqual(
      [...REMOVAL_STATUSES].sort(),
    );
  });

  it("uses the approved labels, actions and dating", () => {
    expect(REMOVAL_PRESENTATION).toEqual({
      requested: {
        label: "Removal requested — still publicly reachable",
        action: null,
        dated: false,
      },
      verified: { label: "Removed — verified", action: null, dated: true },
      failed: {
        label: "Removal failed — act now",
        action: "emergency_takedown",
        dated: false,
      },
    });
  });

  it("rejects values outside the set", () => {
    for (const status of REMOVAL_STATUSES) {
      expect(removalStatusSchema.safeParse(status).success).toBe(true);
    }
    expect(removalStatusSchema.safeParse("removed").success).toBe(false);
    // @ts-expect-error -- "removed" is not a removal status.
    const unknown: RemovalStatus = "removed";
    expect(unknown).toBe("removed");
  });
});

it("every presentation action is a known status action", () => {
  for (const { action } of Object.values(REMOVAL_PRESENTATION)) {
    if (action !== null) expect(STATUS_ACTIONS).toContain(action);
  }
});

it("statusActionSchema accepts known actions and rejects others", () => {
  expect(statusActionSchema.safeParse("emergency_takedown").success).toBe(true);
  expect(statusActionSchema.safeParse("retry_now").success).toBe(false);
});

describe("removalItemSchema (story 12.1)", () => {
  const requestedAt = "2026-12-24T10:00:00.000Z";
  const takedownUrl =
    "https://github.com/owner/repo/blob/main/docs/operations.md#emergency-takedown";
  const runUrl = "https://github.com/owner/repo/actions/runs/77";
  const parses = (item: object) =>
    removalItemSchema.safeParse({ id: "9", requestedAt, ...item }).success;

  it("accepts each status with its own details", () => {
    expect(parses({ status: "requested" })).toBe(true);
    for (const reason of REMOVAL_REASONS) {
      expect(parses({ status: "requested", reason })).toBe(true);
    }
    expect(parses({ status: "verified", verifiedAt: requestedAt })).toBe(true);
    expect(parses({ status: "failed", takedownUrl })).toBe(true);
    expect(parses({ status: "failed", takedownUrl, runUrl })).toBe(true);
  });

  it("refuses verified without its time, failed without the procedure, and details of another status", () => {
    expect(parses({ status: "verified" })).toBe(false);
    expect(parses({ status: "failed" })).toBe(false);
    expect(parses({ status: "requested", verifiedAt: requestedAt })).toBe(
      false,
    );
    expect(parses({ status: "requested", runUrl })).toBe(false);
    expect(
      parses({ status: "failed", takedownUrl, reason: "not_started" }),
    ).toBe(false);
    expect(
      parses({ status: "failed", takedownUrl: "https://example.com/#x" }),
    ).toBe(false);
  });

  it("offers Rebuild on a failure and wherever no deployment is known to run", () => {
    expect(removalOffersRebuild({ status: "failed" })).toBe(true);
    expect(removalOffersRebuild({ status: "requested" })).toBe(false);
    expect(removalOffersRebuild({ status: "verified" })).toBe(false);
    for (const reason of REMOVAL_REASONS) {
      expect(removalOffersRebuild({ status: "requested", reason })).toBe(true);
    }
  });
});
