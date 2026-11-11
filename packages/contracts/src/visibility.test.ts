import { describe, expect, it } from "vitest";
import {
  REMOVAL_PRESENTATION,
  REMOVAL_STATUSES,
  type RemovalStatus,
  STATUS_ACTIONS,
  VISIBILITY_PRESENTATION,
  VISIBILITY_STATUSES,
  type VisibilityStatus,
  removalStatusSchema,
  statusActionSchema,
  visibilityStatusSchema,
} from "./visibility.js";

describe("visibility statuses", () => {
  it("maps every value to exactly one presentation", () => {
    expect(Object.keys(VISIBILITY_PRESENTATION).sort()).toEqual(
      [...VISIBILITY_STATUSES].sort(),
    );
  });

  it("uses the approved labels and actions", () => {
    expect(VISIBILITY_PRESENTATION).toEqual({
      live: { label: "Live", action: null, dated: false },
      updating: {
        label: "Published, updating public site",
        action: null,
        dated: false,
      },
      not_confirmed: { label: "Not confirmed", action: null, dated: false },
      update_failed: {
        label: "Public site update failed",
        action: "retry_now",
        dated: false,
      },
    });
  });

  it("rejects values outside the set", () => {
    for (const status of VISIBILITY_STATUSES) {
      expect(visibilityStatusSchema.safeParse(status).success).toBe(true);
    }
    expect(visibilityStatusSchema.safeParse("published").success).toBe(false);
    // @ts-expect-error -- "published" is a Content State, not a visibility status.
    const unknown: VisibilityStatus = "published";
    expect(unknown).toBe("published");
  });
});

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
  const presentations = [
    ...Object.values(VISIBILITY_PRESENTATION),
    ...Object.values(REMOVAL_PRESENTATION),
  ];
  for (const { action } of presentations) {
    if (action !== null) expect(STATUS_ACTIONS).toContain(action);
  }
});

it("statusActionSchema accepts known actions and rejects others", () => {
  expect(statusActionSchema.safeParse("retry_now").success).toBe(true);
  expect(statusActionSchema.safeParse("view_live_page").success).toBe(false);
});
