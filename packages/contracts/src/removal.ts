import { z } from "zod";

/*
 * Removal statuses (AD-11, Consistency Conventions "Visibility status"),
 * derived by the API once Unpublish ships (story 12.1) and never stored. The
 * publication visibility statuses are in site-publication.ts (story 9.12).
 */

/** Removal of an unpublished item from the public site. */
export const REMOVAL_STATUSES = ["requested", "verified", "failed"] as const;

export type RemovalStatus = (typeof REMOVAL_STATUSES)[number];

export const removalStatusSchema = z.enum(REMOVAL_STATUSES);

/** The actions a removal status can offer in the CMS (EXPERIENCE.md, statuses). */
export const STATUS_ACTIONS = ["emergency_takedown"] as const;

export type StatusAction = (typeof STATUS_ACTIONS)[number];

export const statusActionSchema = z.enum(STATUS_ACTIONS);

/** How the CMS presents one status. Explanation copy stays in the CMS. */
export interface StatusPresentation {
  /** The approved EXPERIENCE.md label. */
  readonly label: string;
  /** The one action the status offers, or `null`. */
  readonly action: StatusAction | null;
  /** `true` when the CMS appends the date to the label. */
  readonly dated: boolean;
}

export const REMOVAL_PRESENTATION = {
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
} as const satisfies Record<RemovalStatus, StatusPresentation>;
