import { z } from "zod";
import { contentItemIdSchema } from "./content-item-id.js";
import { contentStateSchema, savedAtSchema } from "./content-item.js";

/**
 * The closed set of machine-readable problem codes (architecture, Consistency
 * Conventions "Error shape"). Codes are added expand-only by the stories that
 * own the rule behind them; never rename or remove one.
 */
export const PROBLEM_CODE_VALUES = [
  "unauthenticated",
  "session_expired",
  "forbidden",
  "step_up_required",
  "insufficient_security_context",
  "not_found",
  "conflict",
  "precondition_failed",
  "payload_too_large",
  "unsupported_media_type",
  "validation_failed",
  "precondition_required",
  "rate_limited",
  "internal_error",
  "upstream_unavailable",
  "lock_timeout",
  "nda_publish_blocked",
  "item_referenced",
  "removal_unverified",
  "media_in_use",
] as const;

export type ProblemCode = (typeof PROBLEM_CODE_VALUES)[number];

export const problemCodeSchema = z.enum(PROBLEM_CODE_VALUES);

export interface ProblemCodeInfo {
  /** The one HTTP status every response with this code carries. */
  readonly status: number;
  /** One line: what the code means and the architecture source it comes from. */
  readonly description: string;
}

/** Registry: each code has exactly one HTTP status and a one-line description. */
export const PROBLEM_CODES = {
  unauthenticated: {
    status: 401,
    description:
      "No valid session; returned before any resource lookup (HTTP status convention; AD-15).",
  },
  session_expired: {
    status: 401,
    description:
      "The session expired; a fresh sign-in is required (Error shape 401 sub-code; AD-14, D8).",
  },
  forbidden: {
    status: 403,
    description:
      "Authenticated but not allowed to perform this operation (Error shape; AD-15).",
  },
  step_up_required: {
    status: 403,
    description:
      "The operation needs recent re-authentication first (Error shape 403 sub-code; AD-14).",
  },
  insufficient_security_context: {
    status: 403,
    description:
      "The session's security context is too weak for this operation (Error shape 403 sub-code; AD-14).",
  },
  not_found: {
    status: 404,
    description:
      "The resource does not exist or is not visible to the caller (FR-19; AD-8).",
  },
  conflict: {
    status: 409,
    description:
      "The request conflicts with a business rule or the item's state (HTTP status convention; AD-4, AD-10).",
  },
  precondition_failed: {
    status: 412,
    description:
      "Stale If-Match; the problem carries a reason (HTTP status convention; AD-5).",
  },
  payload_too_large: {
    status: 413,
    description:
      "The upload exceeds the size or pixel limit (HTTP status convention; AD-16).",
  },
  unsupported_media_type: {
    status: 415,
    description:
      "The upload is not a supported format (HTTP status convention; AD-16).",
  },
  validation_failed: {
    status: 422,
    description:
      "The request or content fails Save- or Publish-tier validation (HTTP status convention; AD-6, AD-16).",
  },
  precondition_required: {
    status: 428,
    description:
      "A mutating item request was sent without If-Match (HTTP status convention; AD-5).",
  },
  rate_limited: {
    status: 429,
    description:
      "Throttled; the problem states when to retry (HTTP status convention; AD-14).",
  },
  internal_error: {
    status: 500,
    description:
      "An unexpected server error; no internal detail is exposed (Error shape; RFC 9457).",
  },
  upstream_unavailable: {
    status: 502,
    description:
      "An upstream response was unreachable, timed out, malformed or not a valid problem document (Error shape; Owner 2026-11-11).",
  },
  lock_timeout: {
    status: 503,
    description:
      "A database lock wait timed out; the request is safe to retry (HTTP status convention; AD-5).",
  },
  nda_publish_blocked: {
    status: 409,
    description:
      "Publish is refused: the NDA-safe Publishing Checklist is needed and not fully confirmed in its current version, or the item's NDA status cannot be verified (FR-36; AD-9).",
  },
  item_referenced: {
    status: 409,
    description:
      "Unpublish or Delete is refused: other content refers to the item; the problem names each referring item (FR-31, FR-32; AD-7).",
  },
  removal_unverified: {
    status: 409,
    description:
      "Delete is refused: the item was published and its removal from the public site is not verified (FR-32; AD-4, AD-11).",
  },
  media_in_use: {
    status: 409,
    description:
      "Delete is refused: a draft, a live version or an unpublished Project's last public version places the image (FR-33; AD-16).",
  },
} as const satisfies Record<ProblemCode, ProblemCodeInfo>;

/** The HTTP status a response with this problem code must carry. */
export function problemStatus(code: ProblemCode): number {
  return PROBLEM_CODES[code].status;
}

/** Why a stale If-Match was rejected (HTTP status convention 412; AD-5). */
export const PRECONDITION_REASONS = [
  "saved_elsewhere",
  "published",
  "discarded",
  "unpublished",
  "restored",
] as const;

export type PreconditionReason = (typeof PRECONDITION_REASONS)[number];

export const preconditionReasonSchema = z.enum(PRECONDITION_REASONS);

/**
 * RFC 9457 problem details plus the stable `code`. `status` must match the
 * registry, and only `precondition_failed` carries (and requires) `reason`.
 * Extension members (RFC 9457 section 3.2, e.g. a 412's saved-at or a 429's
 * retry time) pass through parsing untouched but are NOT validated: treat them
 * as untrusted until the owning story adds an explicit schema for them.
 */
export const problemDocumentSchema = z
  .looseObject({
    type: z.string().optional(),
    title: z.string().min(1),
    status: z.int(),
    detail: z.string().optional(),
    instance: z.string().optional(),
    code: problemCodeSchema,
    reason: preconditionReasonSchema.optional(),
  })
  .superRefine((problem, ctx) => {
    const expected = problemStatus(problem.code);
    if (problem.status !== expected) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: `Problem code "${problem.code}" requires status ${expected}.`,
      });
    }
    if (
      problem.code === "precondition_failed" &&
      problem.reason === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: 'Problem code "precondition_failed" requires a reason.',
      });
    }
    if (
      problem.code !== "precondition_failed" &&
      problem.reason !== undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: `Problem code "${problem.code}" must not carry a reason.`,
      });
    }
  });

export type ProblemDocument = z.infer<typeof problemDocumentSchema>;

/**
 * The 412 `precondition_failed` problem a stale write (Save or Discard)
 * answers with (story 5.3; AD-5). Besides the `reason`, which names the
 * item's latest change, it says when that change happened (`savedAt`, the
 * database clock: its Working Copy's save time; else, after a Discard, the
 * Discard's time, with reason `discarded` (story 5.7); else its live
 * revision's publish time; story 5.6) and where from (`savedFrom`).
 * `savedFrom` is `null` until a trustworthy source of save-origin metadata
 * exists; it never carries a guessed device or identity. The response also
 * carries the item's current `ETag` header (story 5.7): conflict metadata,
 * not an authorization to retry. Other extension members pass through
 * untouched, as in `problemDocumentSchema`.
 */
export const staleWriteProblemSchema = z.looseObject({
  type: z.string().optional(),
  title: z.string().min(1),
  status: z.literal(412),
  detail: z.string().optional(),
  instance: z.string().optional(),
  code: z.literal("precondition_failed"),
  reason: preconditionReasonSchema,
  savedAt: savedAtSchema,
  savedFrom: z.string().nullable(),
});

export type StaleWriteProblem = z.infer<typeof staleWriteProblemSchema>;

/** Which of an item's two contents a reference comes from (AD-7). */
export const REFERENCE_SLOTS = ["working", "live"] as const;

export type ReferenceSlot = (typeof REFERENCE_SLOTS)[number];

/**
 * One item that refers to another (story 12.1): `working` from its saved
 * draft, `live` from its published version. No title: the Profile, the only
 * source today, has none.
 */
export const itemReferrerSchema = z.strictObject({
  id: contentItemIdSchema,
  type: z.enum(["project", "profile"]),
  contentState: contentStateSchema,
  slots: z.array(z.enum(REFERENCE_SLOTS)).min(1),
});

export type ItemReferrer = z.infer<typeof itemReferrerSchema>;

/**
 * The 409 `item_referenced` problem of an Unpublish or a Delete (story 12.1;
 * FR-31, FR-32): the items that refer to this one, in `referrers`.
 */
export const itemReferencedProblemSchema = z.looseObject({
  title: z.string().min(1),
  status: z.literal(409),
  code: z.literal("item_referenced"),
  referrers: z.array(itemReferrerSchema).min(1),
});

export type ItemReferencedProblem = z.infer<typeof itemReferencedProblemSchema>;

/**
 * One field error of a 422 `validation_failed` problem, carried in its
 * `errors` extension member (story 5.2). `path` locates the field from the
 * request body's root: object keys as strings, array positions as integers
 * (`["body", "technologies", 2]`); an empty path is the body itself.
 */
export const fieldErrorSchema = z.strictObject({
  path: z.array(z.union([z.string(), z.int().nonnegative()])),
  message: z.string().min(1),
});

export type FieldError = z.infer<typeof fieldErrorSchema>;
