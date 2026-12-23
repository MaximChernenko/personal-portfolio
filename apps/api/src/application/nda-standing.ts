// What the NDA rule (domain/nda.ts) needs of an item's published revisions
// (story 16.1; AD-9), and the item's standing as a Read returns it. The
// revisions and their approvals come from one statement's snapshot; the rule
// itself is never repeated in SQL.
import type { ItemNda } from "@portfolio/contracts";
import { sql } from "kysely";
import {
  classifyContent,
  judgeRevision,
  requiredReview,
  type StoredRevision,
} from "#api/domain/nda.js";

/** A published revision with its approval, as `PUBLISHED_REVISIONS` reads it. */
export interface PublishedRevision extends StoredRevision {
  /** Whether it is the item's live revision. */
  readonly live: boolean;
  /** The approval's time as PostgreSQL writes it in JSON; `null` without one. */
  readonly confirmedAt: string | null;
}

/**
 * The statement's `content_item` row's live revision and its last published
 * one, normally the same: a scalar subquery, so they come from the
 * statement's own snapshot. `[]` before the first Publish. Only the Profile's
 * body is read; a Project's does not decide its sensitivity.
 */
export const PUBLISHED_REVISIONS = sql<PublishedRevision[]>`(
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'live', revision.id IS NOT DISTINCT FROM content_item.live_revision_id,
      'schemaVersion', revision.schema_version,
      'body', CASE WHEN content_item.type = 'profile' THEN revision.body END,
      'governance', revision.governance,
      'ndaEffectiveSensitive', revision.nda_effective_sensitive,
      'approvedChecklistVersion', approval.checklist_version,
      'confirmedAt', approval.confirmed_at
    )), '[]'::jsonb)
    FROM published_revision AS revision
    LEFT JOIN nda_confirmation AS approval ON approval.revision_id = revision.id
   WHERE revision.item_id = content_item.id
     AND (revision.id = content_item.live_revision_id
          OR revision.revision_no = (SELECT max(last.revision_no)
                                       FROM published_revision AS last
                                      WHERE last.item_id = content_item.id))
)`;

type ItemType = Parameters<typeof judgeRevision>[0];

/** What a Publish of this content needs, given the item's revisions. */
export function reviewOf(
  type: ItemType,
  content: { readonly governance: unknown; readonly body: unknown },
  revisions: readonly StoredRevision[],
): ItemNda["review"] {
  return requiredReview(
    classifyContent(type, content.governance, content.body),
    revisions.map((revision) => judgeRevision(type, revision)),
  );
}

/** The item's NDA standing, for the content a Read returns. */
export function itemNda(
  type: ItemType,
  content: { readonly governance: unknown; readonly body: unknown },
  revisions: readonly PublishedRevision[],
): ItemNda {
  const live = revisions.find((revision) => revision.live);
  const confirmed =
    live !== undefined &&
    live.confirmedAt !== null &&
    judgeRevision(type, live).kind !== "unverifiable";
  return {
    review: reviewOf(type, content, revisions),
    // The database's instant, cut to milliseconds like every other time.
    confirmedAt: confirmed ? new Date(live.confirmedAt).toISOString() : null,
  };
}
