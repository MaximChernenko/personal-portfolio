import { z } from "zod";
import { contentItemIdSchema } from "./content-item-id.js";
import { savedAtSchema } from "./content-item.js";
import { runUrlSchema } from "./run-url.js";

/*
 * Removal statuses (AD-11, Consistency Conventions "Visibility status"),
 * derived by the API (story 12.1). `verified` is shown as "Removal check
 * passed": one check from one place cannot say that no copy is left (story
 * 19.3). The publication visibility statuses are in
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
  verified: { label: "Removal check passed", action: null, dated: true },
  failed: {
    label: "Removal failed — act now",
    action: "emergency_takedown",
    dated: false,
  },
} as const satisfies Record<RemovalStatus, StatusPresentation>;

/**
 * Why a removal has the status it has, each with that status. The CMS says
 * more for each: what happened, and what the Owner has to do.
 *
 * `requested`: `deploying`, the deployment is queued or running;
 * `not_started`, none was started after the Unpublish; `dispatch_unconfirmed`,
 * whether one started is unknown; `deployment_unreadable`, its state cannot be
 * read; `check_due`, it succeeded and the check has not run;
 * `check_inconclusive`, the last check got no clear answer.
 * `failed`: `dispatch_refused`, no deployment could be started;
 * `deployment_failed`; `still_reachable`, the last check found an address that
 * does not answer 404.
 */
export const REMOVAL_REASON_STATUS = {
  deploying: "requested",
  not_started: "requested",
  dispatch_unconfirmed: "requested",
  deployment_unreadable: "requested",
  check_due: "requested",
  check_inconclusive: "requested",
  dispatch_refused: "failed",
  deployment_failed: "failed",
  still_reachable: "failed",
} as const satisfies Record<string, RemovalStatus>;

export type RemovalReason = keyof typeof REMOVAL_REASON_STATUS;

export const REMOVAL_REASONS = Object.keys(
  REMOVAL_REASON_STATUS,
) as readonly RemovalReason[];

/**
 * What a check that found something found: `cached_copy`, only plain
 * addresses still answer, so an edge cache holds an old copy; `still_served`,
 * an address answers past the cache too.
 */
export const REACHABLE_CAUSES = ["cached_copy", "still_served"] as const;

/** Why a check got no clear answer; never an upstream text. */
export const INCONCLUSIVE_CAUSES = [
  "server_error",
  "no_answer",
  "access",
  "unexpected",
  "site_version",
  "time_limit",
] as const;

export type ReachableCause = (typeof REACHABLE_CAUSES)[number];
export type InconclusiveCause = (typeof INCONCLUSIVE_CAUSES)[number];

/** The emergency takedown procedure, as the API links it: the public runbook. */
export const takedownUrlSchema = z
  .string()
  .regex(
    /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/blob\/main\/docs\/operations\.md#emergency-takedown$/,
  );

const isOneOf = (values: readonly string[], value: string | undefined) =>
  value !== undefined && values.includes(value);

/** The removal of one Unpublished item's public pages, as the API derives it. */
export const removalItemSchema = z
  .strictObject({
    id: contentItemIdSchema,
    status: removalStatusSchema,
    /** Exactly on `requested` and `failed`. */
    reason: z.enum(REMOVAL_REASONS as [RemovalReason]).optional(),
    /** Exactly on `check_inconclusive` and `still_reachable`. */
    cause: z.enum([...REACHABLE_CAUSES, ...INCONCLUSIVE_CAUSES]).optional(),
    /** When it was unpublished, RFC 3339 UTC, the database's clock. */
    requestedAt: savedAtSchema,
    /** When the last check ended: exactly on `verified` and with a `cause`. */
    checkedAt: savedAtSchema.optional(),
    /** Exactly on `failed`: the procedure that `emergency_takedown` opens. */
    takedownUrl: takedownUrlSchema.optional(),
    /** Exactly on `deployment_failed`: the failed run. */
    runUrl: runUrlSchema.optional(),
  })
  .refine(
    ({ status, reason, cause, checkedAt, takedownUrl, runUrl }) =>
      (reason === undefined
        ? status === "verified"
        : REMOVAL_REASON_STATUS[reason] === status) &&
      (reason === "still_reachable"
        ? isOneOf(REACHABLE_CAUSES, cause)
        : reason === "check_inconclusive"
          ? isOneOf(INCONCLUSIVE_CAUSES, cause)
          : cause === undefined) &&
      (checkedAt !== undefined) ===
        (status === "verified" || cause !== undefined) &&
      (takedownUrl !== undefined) === (status === "failed") &&
      (runUrl !== undefined) === (reason === "deployment_failed"),
    { message: "each detail belongs to its status and reason only" },
  );

export type RemovalItem = z.infer<typeof removalItemSchema>;

/** Whether a removal offers [Rebuild site], which deploys the site again. */
export function removalOffersRebuild(
  item: Pick<RemovalItem, "status" | "reason">,
): boolean {
  return (
    item.status === "failed" ||
    item.reason === "not_started" ||
    item.reason === "dispatch_unconfirmed"
  );
}

/** Whether a removal offers [Check again]: its deployment has succeeded. */
export function removalOffersCheck({
  reason,
}: Pick<RemovalItem, "reason">): boolean {
  return (
    reason === "check_due" ||
    reason === "check_inconclusive" ||
    reason === "still_reachable"
  );
}
