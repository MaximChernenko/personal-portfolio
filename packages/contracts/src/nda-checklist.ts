import { z } from "zod";

/*
 * The NDA-safe Publishing Checklist (story 16.1; PRD FR-36, FR-37; AD-9).
 *
 * A version's items and their texts never change once it was confirmed for
 * something: an approval stores only the version, so the version is what says
 * which statements the Owner confirmed. A rewording is a new version, added
 * here beside the old ones; `nda-checklist.test.ts` pins each version's text.
 */

export interface NdaChecklistItem {
  /** Stable within its version; what a confirmation names. */
  readonly id: string;
  /** The statement the Owner confirms, as FR-36 words it. */
  readonly text: string;
}

export const NDA_CHECKLISTS: Readonly<
  Record<number, readonly NdaChecklistItem[]>
> = {
  1: [
    {
      id: "no_confidential_material",
      text: "No proprietary code, private repository links, internal documents, credentials or confidential business information.",
    },
    {
      id: "names_permitted",
      text: "Client and employer names appear only where disclosure is permitted. Otherwise they are anonymized.",
    },
    {
      id: "images_safe",
      text: "Images and diagrams disclose no restricted screenshots or internal architecture artefacts.",
    },
    {
      id: "metrics_approved",
      text: "Precise metrics appear only when they are public or explicitly approved.",
    },
    {
      id: "examples_labelled",
      text: "Every example is classified with the correct Evidence Label: Commercial, Personal or Illustrative.",
    },
    {
      id: "nothing_fabricated",
      text: "No fabricated outcomes, and no reconstructed details presented as verified.",
    },
    {
      id: "links_public",
      text: "Evidence Links point only to permitted public resources.",
    },
    {
      id: "external_approval",
      text: "All required approvals for public disclosure have been obtained from the authorized parties.",
    },
  ],
};

/** The version a Publish must confirm now. */
export const NDA_CHECKLIST_VERSION = 1;

/** The items a Publish must confirm now. */
export const NDA_CHECKLIST = NDA_CHECKLISTS[NDA_CHECKLIST_VERSION]!;

/** Whether a stored checklist version is one this code can name the items of. */
export function isKnownNdaChecklistVersion(version: unknown): boolean {
  return (
    typeof version === "number" &&
    Object.hasOwn(NDA_CHECKLISTS, String(version))
  );
}

/**
 * The Owner's confirmation as the Publish request carries it. The schema
 * checks the shape only (422 otherwise); whether it is complete is
 * `confirmsNdaChecklist`'s question (409 `nda_publish_blocked` otherwise), so
 * a CMS opened before a new version is refused in words it understands.
 */
export const ndaConfirmationSchema = z.strictObject({
  checklistVersion: z.int().positive().max(1_000_000),
  confirmedItems: z.array(z.string().min(1).max(64)).max(64),
});

export type NdaConfirmation = z.infer<typeof ndaConfirmationSchema>;

/** A Publish request's optional JSON body. */
export const publishRequestSchema = z.strictObject({
  ndaConfirmation: ndaConfirmationSchema.optional(),
});

export type PublishRequest = z.infer<typeof publishRequestSchema>;

/**
 * Whether a confirmation holds every item of the current version, once each,
 * and nothing else.
 */
export function confirmsNdaChecklist(
  confirmation: NdaConfirmation | undefined,
): boolean {
  if (confirmation?.checklistVersion !== NDA_CHECKLIST_VERSION) return false;
  const { confirmedItems } = confirmation;
  return (
    confirmedItems.length === NDA_CHECKLIST.length &&
    NDA_CHECKLIST.every(({ id }) => confirmedItems.includes(id))
  );
}

/**
 * What a Publish of the item's current content needs (AD-9), decided by the
 * API only:
 *
 * - `none`: no checklist;
 * - `content`: the checklist, because this content is NDA-sensitive;
 * - `previous_version`: the checklist, because the last published version was;
 * - `unverifiable`: Publish is refused, and no checklist can change that.
 */
export const NDA_REVIEWS = [
  "none",
  "content",
  "previous_version",
  "unverifiable",
] as const;

export type NdaReview = (typeof NDA_REVIEWS)[number];

export const ndaReviewSchema = z.enum(NDA_REVIEWS);
