import { z } from "zod";
import { LOCALES, type Locale } from "./locale.js";
import { richTextHasText, richTextSchema } from "./rich-text.js";
import { hasVisibleText, safeTextSchema } from "./text.js";

/*
 * The Project content contract (story 1.6; AD-4, AD-6, AD-9). The editorial
 * body and the governance values are separate schemas, because AD-4 stores
 * them in separate Working Copy columns. The save and publish tiers wrap both,
 * because publish rules span them. Schemas validate only: they never convert,
 * default or rewrite a value to make it pass.
 */

/**
 * The Project body `schema_version`. AD-4 derives it onto each revision, so
 * the body carries no version key, and no upgrade function exists yet.
 */
export const PROJECT_BODY_SCHEMA_VERSION = 1;

export const PROJECT_LIMITS = {
  titleMaxLength: 200,
  technologiesMaxItems: 30,
  technologyMaxLength: 60,
  periodMinYear: 1900,
  periodMaxYear: 2100,
} as const;

/**
 * A per-locale map of one localized field; every locale is optional. Shared
 * with the Profile contract (story 13.1).
 */
export function localized<T extends z.ZodType>(value: T) {
  const shape = {
    en: value.optional(),
    uk: value.optional(),
  } satisfies Record<Locale, z.ZodType>;
  return z.strictObject(shape);
}

const titleSchema = safeTextSchema(1, PROJECT_LIMITS.titleMaxLength);

/**
 * One technology name: safe text with visible content and no leading or
 * trailing whitespace, so a blank, invisible-only or padded name fails instead
 * of being trimmed.
 */
const technologySchema = safeTextSchema(1, PROJECT_LIMITS.technologyMaxLength)
  .refine(hasVisibleText, "A technology name has visible text.")
  .refine(
    (name) => !/^\s|\s$/u.test(name),
    "A technology name has no leading or trailing whitespace.",
  );

/**
 * Technology names, unique ignoring case: `React` and `react` are duplicates.
 * Values are compared, never rewritten.
 */
export const projectTechnologiesSchema = z
  .array(technologySchema)
  .max(PROJECT_LIMITS.technologiesMaxItems)
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    items.forEach((item, index) => {
      const key = item.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: [index],
          message: `Duplicate technology "${item}" (names are compared ignoring case).`,
        });
      }
      seen.add(key);
    });
  });

const yearMonthSchema = z.strictObject({
  year: z
    .int()
    .min(PROJECT_LIMITS.periodMinYear)
    .max(PROJECT_LIMITS.periodMaxYear),
  month: z.int().min(1).max(12),
});

/**
 * An Owner-authored Project period (FR-24, PRD-H1). An omitted `end` means the
 * Project is ongoing; there is no separate flag or "Present" sentinel.
 */
export const projectPeriodSchema = z.strictObject({
  start: yearMonthSchema,
  end: yearMonthSchema.optional(),
});

export type ProjectPeriod = z.infer<typeof projectPeriodSchema>;

/**
 * `true` when the period is ongoing (no `end`) or ends in or after the month
 * it starts.
 */
export function projectPeriodIsOrdered(period: ProjectPeriod): boolean {
  const { start, end } = period;
  if (end === undefined) return true;
  return (
    end.year > start.year ||
    (end.year === start.year && end.month >= start.month)
  );
}

/** Project Evidence Labels (FR-9, PRD-H2). */
export const EVIDENCE_LABELS = ["commercial", "personal"] as const;

export type EvidenceLabel = (typeof EVIDENCE_LABELS)[number];

export const evidenceLabelSchema = z.enum(EVIDENCE_LABELS);

/** The Project editorial body at the save tier: every field is optional. */
export const projectBodySchema = z.strictObject({
  title: localized(titleSchema).optional(),
  summary: localized(richTextSchema).optional(),
  role: localized(richTextSchema).optional(),
  keyOutcomes: localized(richTextSchema).optional(),
  technologies: projectTechnologiesSchema.optional(),
  period: projectPeriodSchema.optional(),
});

export type ProjectBody = z.infer<typeof projectBodySchema>;

/**
 * Project governance at the save tier (AD-4, AD-9). A Commercial Project must
 * be NDA-sensitive; the schema reports the violation and never sets the flag.
 * An absent `ndaSensitive` is unknown, never an NDA clearance: only `true`
 * satisfies the Commercial lock.
 */
export const projectGovernanceSchema = z
  .strictObject({
    evidenceLabel: evidenceLabelSchema.optional(),
    ndaSensitive: z.boolean().optional(),
  })
  .superRefine((governance, ctx) => {
    if (
      governance.evidenceLabel === "commercial" &&
      governance.ndaSensitive !== true
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["ndaSensitive"],
        message: "A Commercial Project must be NDA-sensitive.",
      });
    }
  });

export type ProjectGovernance = z.infer<typeof projectGovernanceSchema>;

export type ProjectFieldName = keyof ProjectBody | keyof ProjectGovernance;

/** How one Project field is stored, localized, published and exposed. */
export interface ProjectFieldClassification {
  /** The Working Copy column the field lives in (AD-4). */
  readonly group: "body" | "governance";
  readonly kind:
    | "plainText"
    | "richText"
    | "textList"
    | "period"
    | "evidenceLabel"
    | "boolean";
  /** Tier-1 and Tier-2 fields are locale maps; others are not localized. */
  readonly localization: "tier1" | "tier2" | "notLocalized";
  /**
   * `required` fails the publish tier when absent; for a localized field only
   * the English value is required. `none` marks a field Publish never checks.
   */
  readonly publish: "required" | "optional" | "none";
  /** `public` fields may enter render models; `ownerOnly` fields never do. */
  readonly exposure: "public" | "ownerOnly";
  /** The PRD requirements and handoffs the field comes from. */
  readonly sources: readonly string[];
}

/** One classification for every Project body and governance field. */
export const PROJECT_FIELDS = {
  title: {
    group: "body",
    kind: "plainText",
    localization: "tier1",
    publish: "required",
    exposure: "public",
    sources: ["FR-4", "PRD-H3", "glossary Tier-1"],
  },
  summary: {
    group: "body",
    kind: "richText",
    localization: "tier1",
    publish: "required",
    exposure: "public",
    sources: ["FR-8", "glossary Tier-1"],
  },
  role: {
    group: "body",
    kind: "richText",
    localization: "tier1",
    publish: "required",
    exposure: "public",
    sources: ["FR-8"],
  },
  keyOutcomes: {
    group: "body",
    kind: "richText",
    localization: "tier1",
    publish: "required",
    exposure: "public",
    sources: ["FR-8", "UX Key outcome row"],
  },
  technologies: {
    group: "body",
    kind: "textList",
    localization: "notLocalized",
    publish: "optional",
    exposure: "public",
    sources: ["FR-8"],
  },
  period: {
    group: "body",
    kind: "period",
    localization: "notLocalized",
    publish: "optional",
    exposure: "public",
    sources: ["FR-24", "PRD-H1"],
  },
  evidenceLabel: {
    group: "governance",
    kind: "evidenceLabel",
    localization: "notLocalized",
    publish: "required",
    exposure: "public",
    sources: ["FR-9", "PRD-H2"],
  },
  ndaSensitive: {
    group: "governance",
    kind: "boolean",
    localization: "notLocalized",
    publish: "none",
    exposure: "ownerOnly",
    sources: ["FR-9", "PRD-H2", "AD-9"],
  },
} as const satisfies Record<ProjectFieldName, ProjectFieldClassification>;

type LocalizedBodyField = {
  [
    K in ProjectFieldName
  ]: (typeof PROJECT_FIELDS)[K]["localization"] extends "notLocalized"
    ? never
    : K;
}[ProjectFieldName];

/**
 * The Tier-1 body fields Publish requires in English and availability requires
 * in each Locale, in classification order.
 */
const REQUIRED_TIER1_FIELDS = (
  Object.keys(PROJECT_FIELDS) as ProjectFieldName[]
).filter(
  (name): name is LocalizedBodyField =>
    PROJECT_FIELDS[name].group === "body" &&
    PROJECT_FIELDS[name].localization === "tier1" &&
    PROJECT_FIELDS[name].publish === "required",
);

/** `true` when the field's value in `locale` holds visible text. */
function localizedFieldHasText(
  body: ProjectBody,
  field: LocalizedBodyField,
  locale: Locale,
): boolean {
  const value = body[field]?.[locale];
  if (value === undefined) return false;
  return typeof value === "string"
    ? hasVisibleText(value)
    : richTextHasText(value);
}

/**
 * The Locales a body is available in (AD-6): a Locale is available when every
 * required Tier-1 field has visible text in it. Ordered as `LOCALES`.
 */
export function projectAvailableLocales(body: ProjectBody): Locale[] {
  return LOCALES.filter((locale) =>
    REQUIRED_TIER1_FIELDS.every((field) =>
      localizedFieldHasText(body, field, locale),
    ),
  );
}

/** The save tier: a safe, possibly incomplete Draft. */
export const projectSaveSchema = z.strictObject({
  body: projectBodySchema,
  governance: projectGovernanceSchema,
});

export type ProjectSave = z.infer<typeof projectSaveSchema>;

/**
 * The publish tier: the save tier plus the required English fields, the
 * required Evidence Label and the period order. Missing Ukrainian values never
 * fail it. The MVP NDA/Commercial Publish block (409) is epic 9's, not this
 * schema's.
 */
export const projectPublishSchema = projectSaveSchema.superRefine(
  ({ body, governance }, ctx) => {
    for (const field of REQUIRED_TIER1_FIELDS) {
      if (!localizedFieldHasText(body, field, "en")) {
        ctx.addIssue({
          code: "custom",
          path: ["body", field, "en"],
          message: "Required in English for Publish.",
        });
      }
    }
    if (governance.evidenceLabel === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["governance", "evidenceLabel"],
        message: "An Evidence Label is required for Publish.",
      });
    }
    if (body.period !== undefined && !projectPeriodIsOrdered(body.period)) {
      ctx.addIssue({
        code: "custom",
        path: ["body", "period"],
        message: "The period must not end before it starts.",
      });
    }
  },
);

export type ProjectPublish = z.infer<typeof projectPublishSchema>;
