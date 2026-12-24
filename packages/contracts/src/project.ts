import { z } from "zod";
import { entryIdSchema } from "./entry-id.js";
import { LOCALES, type Locale } from "./locale.js";
import {
  imagePublishProblem,
  isAllowedLinkHref,
  richTextHasText,
  richTextSchema,
  type LocatedRichText,
  type RichText,
} from "./rich-text.js";
import { hasVisibleText, safeTextSchema, trimmedText } from "./text.js";

/*
 * The Project content contract (story 1.6; AD-4, AD-6, AD-9). The editorial
 * body and the governance values are separate schemas, because AD-4 stores
 * them in separate Working Copy columns. The save and publish tiers wrap both,
 * because publish rules span them. Schemas validate only: they never convert,
 * default or rewrite a value to make it pass.
 *
 * Story 14.2 adds the optional case-study sections and the Public ADR
 * sections. Every key is optional, so the body `schema_version` stays 1 and
 * every stored body stays valid.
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
  // Story 14.2.
  commercialStatementMaxLength: 600,
  keyDecisionsMaxItems: 12,
  decisionTitleMaxLength: 160,
  decisionRationaleMaxLength: 600,
  evidenceMaxItems: 20,
  evidenceLabelMaxLength: 160,
  adrsMaxItems: 20,
  adrTitleMaxLength: 160,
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

// ------------------------------------- case-study and ADR sections (14.2)

/** The Evidence board's fixed type vocabulary (FR-10). */
export const EVIDENCE_TYPES = [
  "repository",
  "ci",
  "accessibility",
  "performance",
  "process",
] as const;

export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export const evidenceTypeSchema = z.enum(EVIDENCE_TYPES);

/**
 * Whether the runtime's WHATWG URL parser (browsers and Node) accepts
 * `value`. Reached through globalThis, as in profile.ts.
 */
function parsesAsUrl(value: string): boolean {
  const { URL } = globalThis as unknown as {
    URL: new (input: string) => unknown;
  };
  try {
    return Boolean(new URL(value));
  } catch {
    return false;
  }
}

/**
 * An evidence destination: an `https://` URL under the rich-text link rule
 * (R9: a host, no credentials, no whitespace), never `mailto:`, that parses:
 * the site shows its host, and R9 alone lets some impossible hosts through.
 */
export const evidenceUrlSchema = z
  .string()
  .refine(
    (value) =>
      isAllowedLinkHref(value) && /^https:/iu.test(value) && parsesAsUrl(value),
    "Must be an https:// link.",
  );

/** One key decision at the save tier: every field but `id` optional. */
export const keyDecisionSchema = z.strictObject({
  id: entryIdSchema,
  title: localized(
    trimmedText(PROJECT_LIMITS.decisionTitleMaxLength, "A decision title"),
  ).optional(),
  /** Plain text, never parsed as markup. */
  rationale: localized(
    trimmedText(PROJECT_LIMITS.decisionRationaleMaxLength, "A rationale"),
  ).optional(),
  /** The id of the ADR of the same body that records the decision. */
  adrId: entryIdSchema.optional(),
});

export type KeyDecision = z.infer<typeof keyDecisionSchema>;

/** One Evidence board row at the save tier. */
export const evidenceEntrySchema = z.strictObject({
  id: entryIdSchema,
  type: evidenceTypeSchema.optional(),
  label: localized(
    trimmedText(PROJECT_LIMITS.evidenceLabelMaxLength, "An evidence label"),
  ).optional(),
  url: evidenceUrlSchema.optional(),
});

export type EvidenceEntry = z.infer<typeof evidenceEntrySchema>;

/** An ADR's date: a real calendar day, `YYYY-MM-DD`, in the period's years. */
export const adrDateSchema = z.iso
  .date("A date is a calendar day such as 2026-12-21.")
  .refine((value) => {
    const year = Number(value.slice(0, 4));
    return (
      year >= PROJECT_LIMITS.periodMinYear &&
      year <= PROJECT_LIMITS.periodMaxYear
    );
  }, `The year is between ${PROJECT_LIMITS.periodMinYear} and ${PROJECT_LIMITS.periodMaxYear}.`);

/**
 * One Public ADR section at the save tier (FR-11). Its permanent number is
 * not here: Publish assigns it in the registry (AD-8), so no Save can carry
 * one.
 */
export const adrSectionSchema = z.strictObject({
  id: entryIdSchema,
  title: localized(
    trimmedText(PROJECT_LIMITS.adrTitleMaxLength, "An ADR title"),
  ).optional(),
  date: adrDateSchema.optional(),
  context: localized(richTextSchema).optional(),
  decision: localized(richTextSchema).optional(),
  alternatives: localized(richTextSchema).optional(),
  consequences: localized(richTextSchema).optional(),
});

export type AdrSection = z.infer<typeof adrSectionSchema>;

/** The localized rich-text parts of an ADR, in reading order. */
export const ADR_PARTS = [
  "context",
  "decision",
  "alternatives",
  "consequences",
] as const satisfies readonly (keyof AdrSection)[];

/** An ordered list of entries, each with its own id. */
function entryList<T extends z.ZodType<{ id: string }>>(entry: T, max: number) {
  return z
    .array(entry)
    .max(max)
    .superRefine((entries, ctx) => {
      const seen = new Set<string>();
      entries.forEach(({ id }, index) => {
        if (seen.has(id)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "id"],
            message: "Each entry has its own id.",
          });
        }
        seen.add(id);
      });
    });
}

/** The Project editorial body at the save tier: every field is optional. */
export const projectBodySchema = z.strictObject({
  title: localized(titleSchema).optional(),
  summary: localized(richTextSchema).optional(),
  role: localized(richTextSchema).optional(),
  keyOutcomes: localized(richTextSchema).optional(),
  technologies: projectTechnologiesSchema.optional(),
  period: projectPeriodSchema.optional(),
  problem: localized(richTextSchema).optional(),
  commercialStatement: localized(
    trimmedText(PROJECT_LIMITS.commercialStatementMaxLength, "A statement"),
  ).optional(),
  constraints: localized(richTextSchema).optional(),
  architecture: localized(richTextSchema).optional(),
  keyDecisions: entryList(
    keyDecisionSchema,
    PROJECT_LIMITS.keyDecisionsMaxItems,
  ).optional(),
  evidence: entryList(
    evidenceEntrySchema,
    PROJECT_LIMITS.evidenceMaxItems,
  ).optional(),
  adrs: entryList(adrSectionSchema, PROJECT_LIMITS.adrsMaxItems).optional(),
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
    | "boolean"
    | "decisionList"
    | "evidenceList"
    | "adrList";
  /**
   * Tier-1 and Tier-2 texts are locale maps (a list holds its entries' texts
   * as locale maps); others are not localized.
   */
  readonly localization: "tier1" | "tier2" | "notLocalized";
  /**
   * `required` fails the publish tier when absent; for a localized field only
   * the English value is required. `caseStudy` does so once the Project has a
   * case study. An `optional` field, when given, is complete in English.
   * `none` marks a field Publish never checks.
   */
  readonly publish: "required" | "caseStudy" | "optional" | "none";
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
  problem: {
    group: "body",
    kind: "richText",
    localization: "tier1",
    publish: "caseStudy",
    exposure: "public",
    sources: ["FR-8"],
  },
  commercialStatement: {
    group: "body",
    kind: "plainText",
    localization: "tier1",
    publish: "optional",
    exposure: "public",
    sources: ["FR-9", "UX Commercial statement note"],
  },
  constraints: {
    group: "body",
    kind: "richText",
    localization: "tier2",
    publish: "optional",
    exposure: "public",
    sources: ["FR-8", "FR-14"],
  },
  architecture: {
    group: "body",
    kind: "richText",
    localization: "tier2",
    publish: "optional",
    exposure: "public",
    sources: ["FR-8", "FR-14"],
  },
  keyDecisions: {
    group: "body",
    kind: "decisionList",
    localization: "tier2",
    publish: "optional",
    exposure: "public",
    sources: ["FR-8", "FR-14", "UX Decision item"],
  },
  evidence: {
    group: "body",
    kind: "evidenceList",
    localization: "tier2",
    publish: "optional",
    exposure: "public",
    sources: ["FR-10", "FR-14", "UX Evidence board"],
  },
  adrs: {
    group: "body",
    kind: "adrList",
    localization: "tier2",
    publish: "optional",
    exposure: "public",
    sources: ["FR-11", "FR-14", "AD-8"],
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
  [K in ProjectFieldName]: (typeof PROJECT_FIELDS)[K]["kind"] extends
    "plainText" | "richText"
    ? K
    : never;
}[ProjectFieldName];

/** A localized Tier-1 body field: one that can keep a Locale unavailable. */
export type ProjectTier1Field = {
  [
    K in ProjectFieldName
  ]: (typeof PROJECT_FIELDS)[K]["localization"] extends "tier1" ? K : never;
}[ProjectFieldName];

/** Every Tier-1 body field, in classification order (the editor's). */
export const PROJECT_TIER1_FIELDS = (
  Object.keys(PROJECT_FIELDS) as ProjectFieldName[]
).filter(
  (name): name is ProjectTier1Field =>
    PROJECT_FIELDS[name].localization === "tier1",
);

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

type LocalizedText = Partial<Record<Locale, string | RichText>>;

/** `true` when a localized text has visible text in `locale`. */
function hasText(map: LocalizedText | undefined, locale: Locale): boolean {
  const value = map?.[locale];
  if (value === undefined) return false;
  return typeof value === "string"
    ? hasVisibleText(value)
    : richTextHasText(value);
}

const hasAnyText = (map: LocalizedText | undefined) =>
  LOCALES.some((locale) => hasText(map, locale));

/**
 * Whether the body holds a case study (story 14.2): any case-study field has
 * content, a listed decision or evidence row included. ADRs alone are not a
 * case study.
 */
export function projectHasCaseStudy(body: ProjectBody): boolean {
  return (
    hasAnyText(body.problem) ||
    hasAnyText(body.commercialStatement) ||
    hasAnyText(body.constraints) ||
    hasAnyText(body.architecture) ||
    (body.keyDecisions ?? []).length > 0 ||
    (body.evidence ?? []).length > 0
  );
}

/** Every text present in English is present in `locale` too. */
const completeIn = (
  maps: readonly (LocalizedText | undefined)[],
  locale: Locale,
) => maps.every((map) => !hasText(map, "en") || hasText(map, locale));

/**
 * The Tier-1 fields that keep a body out of `locale` (story 18.2; AD-6), in
 * classification order: every required one without visible text in it and,
 * with a case study, the problem and, when customized (it has English text),
 * the Commercial statement. Tier-2 texts never count. The one rule behind
 * availability, so what the CMS names is what the public site decides on.
 */
export function projectMissingTier1(
  body: ProjectBody,
  locale: Locale,
): ProjectTier1Field[] {
  const caseStudy = projectHasCaseStudy(body);
  return PROJECT_TIER1_FIELDS.filter((field) => {
    if ((REQUIRED_TIER1_FIELDS as readonly string[]).includes(field)) {
      return !hasText(body[field], locale);
    }
    if (!caseStudy) return false;
    return field === "problem"
      ? !hasText(body.problem, locale)
      : !completeIn([body[field]], locale);
  });
}

/**
 * The Locales a body is available in (AD-6): those no Tier-1 field is
 * missing in (`projectMissingTier1`). Ordered as `LOCALES`.
 */
export function projectAvailableLocales(body: ProjectBody): Locale[] {
  return LOCALES.filter(
    (locale) => projectMissingTier1(body, locale).length === 0,
  );
}

/**
 * The language of the case-study detail (Context, Key decisions, Evidence)
 * on `locale`'s page (Owner D3): one group, in `locale` when every part of
 * it that exists in English exists in `locale` too, else all in English.
 */
export function caseStudyDetailLocale(
  body: ProjectBody,
  locale: Locale,
): Locale {
  const parts = [
    body.constraints,
    body.architecture,
    ...(body.keyDecisions ?? []).flatMap((item) => [
      item.title,
      item.rationale,
    ]),
    ...(body.evidence ?? []).map((row) => row.label),
  ];
  return completeIn(parts, locale) ? locale : "en";
}

/** The language of one ADR on `locale`'s pages: whole, else English. */
export function adrLocale(adr: AdrSection, locale: Locale): Locale {
  const parts = [adr.title, ...ADR_PARTS.map((part) => adr[part])];
  return completeIn(parts, locale) ? locale : "en";
}

/** One localized rich text as its values, each with its path from the body. */
export function locatedRichTexts(
  path: readonly (string | number)[],
  map: Partial<Record<Locale, RichText>> | undefined,
): LocatedRichText[] {
  return LOCALES.flatMap((locale) => {
    const doc = map?.[locale];
    return doc === undefined ? [] : [{ path: [...path, locale], doc }];
  });
}

/** Every rich-text value of a Project body, in form order (story 15.1). */
export function projectRichTexts(body: ProjectBody): LocatedRichText[] {
  return [
    ...(
      [
        "summary",
        "role",
        "keyOutcomes",
        "problem",
        "constraints",
        "architecture",
      ] as const
    ).flatMap((field) => locatedRichTexts([field], body[field])),
    ...(body.adrs ?? []).flatMap((adr, index) =>
      ADR_PARTS.flatMap((part) =>
        locatedRichTexts(["adrs", index, part], adr[part]),
      ),
    ),
  ];
}

/** The save tier: a safe, possibly incomplete Draft. */
export const projectSaveSchema = z.strictObject({
  body: projectBodySchema,
  governance: projectGovernanceSchema,
});

export type ProjectSave = z.infer<typeof projectSaveSchema>;

/**
 * The publish tier: the save tier plus the required English fields, the
 * required Evidence Label and the period order; with a case study, its
 * problem in English; every listed decision, evidence row and ADR complete
 * in English, each `adrId` naming an ADR of the same body, and no new field
 * in Ukrainian only (story 14.2); in every rich-text value of either Locale,
 * text beside an image and alt text on a meaningful one (story 15.1). Other
 * missing Ukrainian values never
 * fail it. The MVP NDA/Commercial Publish block (409) is epic 9's, not this
 * schema's.
 */
export const projectPublishSchema = projectSaveSchema.superRefine(
  ({ body, governance }, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path: ["body", ...path], message });
    // A value with an image has the image's message, and only that one.
    const reported = new Set<string>();
    for (const { path, doc } of projectRichTexts(body)) {
      const problem = imagePublishProblem(doc);
      if (problem === undefined) continue;
      reported.add(path.join("."));
      issue([...path], problem);
    }
    const required = (path: (string | number)[]) => {
      if (reported.has(path.join("."))) return;
      issue(path, "Required in English for Publish.");
    };
    for (const field of REQUIRED_TIER1_FIELDS) {
      if (!hasText(body[field], "en")) required([field, "en"]);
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
    if (projectHasCaseStudy(body) && !hasText(body.problem, "en")) {
      required(["problem", "en"]);
    }
    for (const field of [
      "commercialStatement",
      "constraints",
      "architecture",
    ] as const) {
      if (hasAnyText(body[field]) && !hasText(body[field], "en")) {
        required([field, "en"]);
      }
    }
    const adrIds = new Set((body.adrs ?? []).map(({ id }) => id));
    body.keyDecisions?.forEach((item, index) => {
      const at = ["keyDecisions", index];
      if (!hasText(item.title, "en")) required([...at, "title", "en"]);
      if (!hasText(item.rationale, "en")) required([...at, "rationale", "en"]);
      if (item.adrId !== undefined && !adrIds.has(item.adrId)) {
        issue([...at, "adrId"], "The decision names an ADR that is not here.");
      }
    });
    body.evidence?.forEach((row, index) => {
      const at = ["evidence", index];
      if (row.type === undefined) {
        issue([...at, "type"], "An evidence type is required for Publish.");
      }
      if (!hasText(row.label, "en")) required([...at, "label", "en"]);
      if (row.url === undefined) {
        issue([...at, "url"], "A link is required for Publish.");
      }
    });
    body.adrs?.forEach((adr, index) => {
      const at = ["adrs", index];
      if (!hasText(adr.title, "en")) required([...at, "title", "en"]);
      if (adr.date === undefined) {
        issue([...at, "date"], "A date is required for Publish.");
      }
      for (const part of ADR_PARTS) {
        if (!hasText(adr[part], "en")) required([...at, part, "en"]);
      }
    });
  },
);

export type ProjectPublish = z.infer<typeof projectPublishSchema>;
