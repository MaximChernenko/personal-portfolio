import { z } from "zod";
import { contentItemIdSchema } from "./content-item-id.js";
import { savedAtSchema } from "./content-item.js";
import { runUrlSchema } from "./run-url.js";

/*
 * Removal statuses (AD-11, Consistency Conventions "Visibility status"),
 * derived by the API (story 12.1). The publication visibility statuses are in
 * site-publication.ts (story 9.12). `verified` stands for evidence from
 * outside, recorded by the API; a finished deployment is never that evidence.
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

/**
 * Why a `requested` removal is not on its way, where the Owner can act:
 * `not_started`, no deployment was started after the Unpublish;
 * `dispatch_unconfirmed`, whether one started is unknown.
 */
export const REMOVAL_REASONS = ["not_started", "dispatch_unconfirmed"] as const;

export type RemovalReason = (typeof REMOVAL_REASONS)[number];

/** The emergency takedown procedure, as the API links it: the public runbook. */
export const takedownUrlSchema = z
  .string()
  .regex(
    /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/blob\/main\/docs\/operations\.md#emergency-takedown$/,
  );

/** The removal of one Unpublished item's public pages. */
export const removalItemSchema = z
  .strictObject({
    id: contentItemIdSchema,
    status: removalStatusSchema,
    /** Only on `requested`. */
    reason: z.enum(REMOVAL_REASONS).optional(),
    /** When it was unpublished, RFC 3339 UTC, the database's clock. */
    requestedAt: savedAtSchema,
    /** Exactly on `verified`: when the check from outside passed. */
    verifiedAt: savedAtSchema.optional(),
    /** Exactly on `failed`: the procedure that `emergency_takedown` opens. */
    takedownUrl: takedownUrlSchema.optional(),
    /** Only on `failed`: the failed run, when there was one. */
    runUrl: runUrlSchema.optional(),
  })
  .refine(
    (item) =>
      (item.reason === undefined || item.status === "requested") &&
      (item.verifiedAt !== undefined) === (item.status === "verified") &&
      (item.takedownUrl !== undefined) === (item.status === "failed") &&
      (item.runUrl === undefined || item.status === "failed"),
    { message: "each detail belongs to its status only" },
  );

export type RemovalItem = z.infer<typeof removalItemSchema>;

/** Whether a removal offers [Rebuild site], which deploys and checks again. */
export function removalOffersRebuild(
  item: Pick<RemovalItem, "status" | "reason">,
): boolean {
  return item.status === "failed" || item.reason !== undefined;
}
