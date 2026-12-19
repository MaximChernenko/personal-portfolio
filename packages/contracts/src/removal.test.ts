import { describe, expect, it } from "vitest";
import {
  REMOVAL_PRESENTATION,
  REMOVAL_STATUSES,
  type RemovalStatus,
  STATUS_ACTIONS,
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
