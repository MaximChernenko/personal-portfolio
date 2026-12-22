import { z } from "zod";
import { contentItemIdSchema } from "./content-item-id.js";
import { savedAtSchema } from "./content-item.js";
import { webOriginSchema } from "./preview.js";
import { slugSchema } from "./routes.js";

/*
 * Publication visibility (story 9.12; AD-11, Consistency Conventions
 * "Visibility status", EXPERIENCE.md "Publication visibility and removal
 * statuses"). The API derives one status per live item from the version the
 * public site serves, the last `deploy-site` dispatch attempt and that
 * attempt's run; nothing here is stored. Explanation copy stays in the CMS.
 */

/** The visibility of a live item's published revision. */
export const VISIBILITY_STATUSES = [
  "live",
  "deploying",
  "not_yet_deployed",
  "deployment_failed",
  "status_unavailable",
] as const;

export type VisibilityStatus = (typeof VISIBILITY_STATUSES)[number];

export const visibilityStatusSchema = z.enum(VISIBILITY_STATUSES);

/**
 * Why a status is what it is, where the CMS needs to say more than its label:
 * `dispatch_unconfirmed` is the Status unavailable of an attempt whose
 * dispatch outcome is unknown (Owner D6), which offers [Rebuild site].
 */
export const VISIBILITY_REASONS = ["dispatch_unconfirmed"] as const;

export type VisibilityReason = (typeof VISIBILITY_REASONS)[number];

export const visibilityReasonSchema = z.enum(VISIBILITY_REASONS);

/** How a status change is announced (EXPERIENCE.md "Live regions"). */
export type Announcement = "polite" | "assertive";

/** How the CMS presents one status. */
export interface VisibilityPresentation {
  /** The approved EXPERIENCE.md label. */
  readonly label: string;
  /** Whether the status offers [Rebuild site] (whatever its reason). */
  readonly rebuild: boolean;
  readonly announce: Announcement;
}

export const VISIBILITY_PRESENTATION = {
  live: { label: "Live", rebuild: false, announce: "polite" },
  deploying: { label: "Deploying", rebuild: false, announce: "polite" },
  not_yet_deployed: {
    label: "Not yet deployed",
    rebuild: true,
    announce: "polite",
  },
  deployment_failed: {
    label: "Deployment failed",
    rebuild: true,
    announce: "assertive",
  },
  status_unavailable: {
    label: "Status unavailable",
    rebuild: false,
    announce: "polite",
  },
} as const satisfies Record<VisibilityStatus, VisibilityPresentation>;

/** Whether an item's status offers [Rebuild site]. */
export function offersRebuild(item: {
  readonly status: VisibilityStatus;
  readonly reason?: VisibilityReason;
}): boolean {
  return (
    VISIBILITY_PRESENTATION[item.status].rebuild ||
    item.reason === "dispatch_unconfirmed"
  );
}

/**
 * A `deploy-site` run on GitHub, as the API builds the link: the configured
 * repository and a numeric run id, never a URL copied from a response.
 */
export const runUrlSchema = z
  .string()
  .regex(
    /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/actions\/runs\/[1-9][0-9]{0,18}$/,
  );

/** One live item's status. */
export const publicationItemSchema = z
  .strictObject({
    id: contentItemIdSchema,
    status: visibilityStatusSchema,
    /** Only on `status_unavailable`. */
    reason: visibilityReasonSchema.optional(),
    /** The live revision's `published_at`, RFC 3339 UTC, the database's clock. */
    publishedAt: savedAtSchema,
    /** The live revision's slug: View live page is `/en/work/<slug>/`. */
    slug: slugSchema,
    /** Only on `deployment_failed`: the failed run. */
    runUrl: runUrlSchema.optional(),
  })
  .refine(
    (item) =>
      (item.reason === undefined || item.status === "status_unavailable") &&
      (item.runUrl === undefined || item.status === "deployment_failed"),
    { message: "reason and runUrl belong to their statuses only" },
  );

export type PublicationItem = z.infer<typeof publicationItemSchema>;

/**
 * `GET /api/site/publication` and `POST /api/site/rebuild`: the public
 * site's origin and the status of every live item, in no particular order.
 */
export const sitePublicationSchema = z.strictObject({
  publicOrigin: webOriginSchema,
  items: z.array(publicationItemSchema),
});

export type SitePublication = z.infer<typeof sitePublicationSchema>;
