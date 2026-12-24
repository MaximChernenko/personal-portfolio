import { z } from "zod";
import { contentItemIdSchema } from "./content-item-id.js";
import { entryIdSchema } from "./entry-id.js";
import { ndaReviewSchema } from "./nda-checklist.js";
import { profileBodySchema, profileGovernanceSchema } from "./profile.js";
import {
  PROJECT_TIER1_FIELDS,
  projectBodySchema,
  projectGovernanceSchema,
} from "./project.js";

/*
 * Content items as the API returns them (story 5.2; AD-3, AD-4, AD-5).
 */

/**
 * Content States (AD-3). The database computes an item's state from its
 * lifecycle facts in a generated column; clients and the API only read it.
 */
export const CONTENT_STATES = [
  "draft",
  "published",
  "published_with_pending_changes",
  "unpublished",
] as const;

export type ContentState = (typeof CONTENT_STATES)[number];

export const contentStateSchema = z.enum(CONTENT_STATES);

/**
 * A database timestamp as the API sends it (story 5.3): RFC 3339 in UTC with
 * exactly three fractional digits, `2026-11-19T10:15:30.123Z`. The value is
 * PostgreSQL's clock, never the application's.
 */
export const savedAtSchema = z.iso.datetime({ precision: 3 });

/**
 * An item's NDA standing (story 16.1; AD-9), Owner-only and decided by the
 * API: what a Publish of the content in this response needs, and when the
 * checklist was confirmed for the live revision (the database's clock), or
 * `null` without a live revision or a valid approval of it.
 */
export const itemNdaSchema = z.strictObject({
  review: ndaReviewSchema,
  confirmedAt: savedAtSchema.nullable(),
});

export type ItemNda = z.infer<typeof itemNdaSchema>;

/**
 * A Project as the API returns it: its id, its Content State, its Working
 * Copy and when that Working Copy was last saved, or, for an item without a
 * Working Copy, its live revision. The item's version travels in the
 * response's `ETag` header, never in the body, and clients treat that value
 * as opaque.
 *
 * `savedAt` is `null` only when the item has no Working Copy (a Published
 * item without pending changes, whose body and governance are its live
 * revision's), never for "unknown". Every Draft has a Working Copy, so a
 * Draft's `savedAt` is always set.
 *
 * `adrNumbers` (story 14.2) holds the permanent number of every ADR of this
 * Project a Publish has numbered, keyed by the ADR's id, ADRs removed since
 * included. Read-only: a Save carries no number.
 */
export const projectItemSchema = z.strictObject({
  id: contentItemIdSchema,
  contentState: contentStateSchema,
  body: projectBodySchema,
  governance: projectGovernanceSchema,
  savedAt: savedAtSchema.nullable(),
  nda: itemNdaSchema,
  adrNumbers: z.record(entryIdSchema, z.int().positive()),
});

export type ProjectItem = z.infer<typeof projectItemSchema>;

/**
 * The Profile Singleton as the API returns it (story 13.1), with the same
 * meaning as a Project item: its Working Copy when it has one, else its live
 * revision with `savedAt: null`; the version travels in the `ETag`. The
 * Singleton always exists, so there is no create and no list.
 */
export const profileItemSchema = z.strictObject({
  id: contentItemIdSchema,
  contentState: contentStateSchema,
  body: profileBodySchema,
  governance: profileGovernanceSchema,
  savedAt: savedAtSchema.nullable(),
  nda: itemNdaSchema,
});

export type ProfileItem = z.infer<typeof profileItemSchema>;

/**
 * One row of the CMS Project list (story 5.4): the item's id, its Content
 * State as the database generates it, the title of its current editorial
 * content (the Working Copy when present, else the live revision, as a Read
 * returns it; the key is absent when that body has no title) and `savedAt`,
 * with the same meaning as a Read's: `null` only for an item without a
 * Working Copy, never a stand-in timestamp. No version travels here: the
 * editor reads the item for its ETag.
 *
 * `missingUkrainian` (story 18.2, FR-17) names the Tier-1 fields that content
 * lacks in Ukrainian (`projectMissingTier1`), in the editor's order: empty
 * means complete. It describes the content the row shows, so with Pending
 * Changes those, never the published version.
 */
export const projectListItemSchema = z.strictObject({
  id: contentItemIdSchema,
  contentState: contentStateSchema,
  title: projectBodySchema.shape.title,
  savedAt: savedAtSchema.nullable(),
  missingUkrainian: z.array(z.enum(PROJECT_TIER1_FIELDS)),
});

export type ProjectListItem = z.infer<typeof projectListItemSchema>;

/**
 * Every Project, last saved first: `savedAt` newest first with the items
 * without a Working Copy (`savedAt: null`) after all others, then the higher
 * id first (the database orders on microseconds, so two items may show the
 * same millisecond `savedAt`). No pagination, filter or sorting option.
 */
export const projectListSchema = z.strictObject({
  items: z.array(projectListItemSchema),
});

export type ProjectList = z.infer<typeof projectListSchema>;
