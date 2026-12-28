import { describe, expect, it } from "vitest";
import {
  REMOVAL_PRESENTATION,
  REMOVAL_REASON_STATUS,
  REMOVAL_REASONS,
  type RemovalReason,
  REMOVAL_STATUSES,
  type RemovalStatus,
  STATUS_ACTIONS,
  removalItemSchema,
  removalOffersCheck,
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
      verified: { label: "Removal check passed", action: null, dated: true },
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
  const checkedAt = "2026-12-24T11:00:00.000Z";
  const takedownUrl =
    "https://github.com/owner/repo/blob/main/docs/operations.md#emergency-takedown";
  const runUrl = "https://github.com/owner/repo/actions/runs/77";
  const parses = (item: object) =>
    removalItemSchema.safeParse({ id: "9", requestedAt, ...item }).success;
  const VALID = {
    deploying: {},
    not_started: {},
    dispatch_unconfirmed: {},
    deployment_unreadable: {},
    check_due: {},
    check_inconclusive: { cause: "server_error", checkedAt },
    dispatch_refused: { takedownUrl },
    deployment_failed: { takedownUrl, runUrl },
    still_reachable: { cause: "cached_copy", checkedAt, takedownUrl },
  } as const satisfies Record<RemovalReason, object>;

  it("accepts each reason with its own status and details, and refuses it with the other status", () => {
    expect(Object.keys(VALID).sort()).toEqual([...REMOVAL_REASONS].sort());
    for (const reason of REMOVAL_REASONS) {
      const status = REMOVAL_REASON_STATUS[reason];
      const other = status === "failed" ? "requested" : "failed";
      expect(parses({ status, reason, ...VALID[reason] }), reason).toBe(true);
      expect(parses({ status: other, reason, ...VALID[reason] })).toBe(false);
      expect(
        parses({ status: "verified", checkedAt, reason, ...VALID[reason] }),
      ).toBe(false);
    }
  });

  it("verified needs the time of its check and nothing else", () => {
    expect(parses({ status: "verified", checkedAt })).toBe(true);
    expect(parses({ status: "verified" })).toBe(false);
    expect(parses({ status: "verified", checkedAt, takedownUrl })).toBe(false);
  });

  it("requested and failed always say why", () => {
    expect(parses({ status: "requested" })).toBe(false);
    expect(parses({ status: "failed", takedownUrl })).toBe(false);
    expect(parses({ status: "requested", reason: "check_inconclusive" })).toBe(
      false,
    );
    expect(
      parses({
        status: "requested",
        reason: "check_inconclusive",
        cause: "cached_copy",
        checkedAt,
      }),
    ).toBe(false);
    expect(
      parses({
        status: "failed",
        reason: "dispatch_refused",
        takedownUrl: "https://example.com/#x",
      }),
    ).toBe(false);
  });

  it("offers Rebuild where a deployment may help, and the check where one succeeded", () => {
    const offered = (offers: typeof removalOffersRebuild) =>
      REMOVAL_REASONS.filter((reason) =>
        offers({ status: REMOVAL_REASON_STATUS[reason], reason }),
      );
    expect(offered(removalOffersRebuild)).toEqual([
      "not_started",
      "dispatch_unconfirmed",
      "dispatch_refused",
      "deployment_failed",
      "still_reachable",
    ]);
    expect(offered(removalOffersCheck)).toEqual([
      "check_due",
      "check_inconclusive",
      "still_reachable",
    ]);
    expect(removalOffersRebuild({ status: "verified" })).toBe(false);
    expect(removalOffersCheck({})).toBe(false);
  });
});
