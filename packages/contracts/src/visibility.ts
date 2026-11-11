import { z } from "zod";

/*
 * Publication visibility and removal statuses (AD-11, Consistency Conventions
 * "Visibility status"). They are derived by the API from what the public site
 * serves and are never stored: contracts defines no field or column for them.
 */

/** Visibility of a published revision. */
export const VISIBILITY_STATUSES = [
  "live",
  "updating",
  "not_confirmed",
  "update_failed",
] as const;

export type VisibilityStatus = (typeof VISIBILITY_STATUSES)[number];

export const visibilityStatusSchema = z.enum(VISIBILITY_STATUSES);

/** Removal of an unpublished item from the public site. */
export const REMOVAL_STATUSES = ["requested", "verified", "failed"] as const;

export type RemovalStatus = (typeof REMOVAL_STATUSES)[number];

export const removalStatusSchema = z.enum(REMOVAL_STATUSES);

/** The actions a status can offer in the CMS (EXPERIENCE.md, statuses). */
export const STATUS_ACTIONS = ["retry_now", "emergency_takedown"] as const;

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

export const VISIBILITY_PRESENTATION = {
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
} as const satisfies Record<VisibilityStatus, StatusPresentation>;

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
