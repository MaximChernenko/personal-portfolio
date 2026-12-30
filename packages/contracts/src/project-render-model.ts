import { z } from "zod";
import { LOCALES, type Locale, localeSchema } from "./locale.js";
import {
  ADR_PARTS,
  PROJECT_LIMITS,
  adrDateSchema,
  evidenceLabelSchema,
  evidenceTypeSchema,
  evidenceUrlSchema,
  projectPeriodIsOrdered,
  projectPeriodSchema,
  projectTechnologiesSchema,
} from "./project.js";
import { PROFILE_LIMITS } from "./profile.js";
import { profileRenderModelSchema } from "./profile-render-model.js";
import { checkRenderMedia, renderMediaSchema } from "./render-media.js";
import { richTextHasText, richTextSchema, type RichText } from "./rich-text.js";
import { mediaPath, routeRefSchema, slugSchema } from "./routes.js";
import { hasVisibleText, safeTextSchema, trimmedText } from "./text.js";

/*
 * Project render-model v1 and the public export (AD-6, AD-19, AD-24; export
 * v2 adds the Profile, story 13.1; v3 its new sections, story 13.3; v4 the
 * case study and the Public ADRs, story 14.2; v5 the featured Projects, story
 * 14.3; v6 the images, story 15.2). Every key is on an explicit public
 * allowlist: the schema is written field by field, never derived from the
 * body by removing private keys, and every object is strict, so an
 * Owner-only value has no key to travel in. English Fallback is whole-item
 * and pre-resolved per Locale by the single builder (8.7); components read
 * `lang` and `fallback` and never compute them. The Tier-2 parts carry their
 * own `lang`: the case-study detail as one group (Owner D3), each ADR on its
 * own. A decision names its ADR by number; no entry id has a key here.
 */

const publishedTitleSchema = safeTextSchema(
  1,
  PROJECT_LIMITS.titleMaxLength,
).refine(hasVisibleText, "A published title has visible text.");

const publishedRichTextSchema = richTextSchema.refine(
  richTextHasText,
  "A published rich-text field has visible text.",
);

const adrNumberSchema = z.int().positive();

/** One key decision, with the number of the ADR that records it, if any. */
export const projectDecisionSchema = z.strictObject({
  title: trimmedText(PROJECT_LIMITS.decisionTitleMaxLength, "A decision title"),
  rationale: trimmedText(
    PROJECT_LIMITS.decisionRationaleMaxLength,
    "A rationale",
  ),
  adr: adrNumberSchema.optional(),
});

export type ProjectDecision = z.infer<typeof projectDecisionSchema>;

/** One Evidence board row: Owner-authored, a public `https://` resource. */
export const projectEvidenceSchema = z.strictObject({
  type: evidenceTypeSchema,
  label: trimmedText(PROJECT_LIMITS.evidenceLabelMaxLength, "A label"),
  url: evidenceUrlSchema,
});

export type ProjectEvidence = z.infer<typeof projectEvidenceSchema>;

/**
 * The Tier-2 part of a case study (Context, Key decisions, Evidence), in one
 * language. A section without content is absent (a list is empty); with no
 * content at all the whole part is absent.
 */
export const caseStudyDetailSchema = z
  .strictObject({
    lang: localeSchema,
    constraints: publishedRichTextSchema.optional(),
    architecture: publishedRichTextSchema.optional(),
    keyDecisions: z
      .array(projectDecisionSchema)
      .max(PROJECT_LIMITS.keyDecisionsMaxItems),
    evidence: z
      .array(projectEvidenceSchema)
      .max(PROJECT_LIMITS.evidenceMaxItems),
  })
  .refine(
    (detail) =>
      detail.constraints !== undefined ||
      detail.architecture !== undefined ||
      detail.keyDecisions.length > 0 ||
      detail.evidence.length > 0,
    "A case-study detail has content.",
  );

export type CaseStudyDetail = z.infer<typeof caseStudyDetailSchema>;

/** A Project's case study on one Locale's page. */
export const projectCaseStudySchema = z.strictObject({
  problem: publishedRichTextSchema,
  /** The customized statement of a Commercial case study; else absent. */
  statement: trimmedText(
    PROJECT_LIMITS.commercialStatementMaxLength,
    "A statement",
  ).optional(),
  detail: caseStudyDetailSchema.optional(),
});

export type ProjectCaseStudy = z.infer<typeof projectCaseStudySchema>;

/** One Public ADR on one Locale's pages, whole in `lang`. */
export const projectAdrSchema = z.strictObject({
  /** Permanent within the Project (AD-8). */
  number: adrNumberSchema,
  lang: localeSchema,
  route: routeRefSchema,
  title: trimmedText(PROJECT_LIMITS.adrTitleMaxLength, "An ADR title"),
  date: adrDateSchema,
  context: publishedRichTextSchema,
  decision: publishedRichTextSchema,
  alternatives: publishedRichTextSchema,
  consequences: publishedRichTextSchema,
});

export type ProjectAdr = z.infer<typeof projectAdrSchema>;

/** One Locale's page of a Project, already resolved to its content. */
export const projectRenderLocaleSchema = z.strictObject({
  /** The language of the content: `"en"` on an English Fallback page. */
  lang: localeSchema,
  /** `true` when this Locale shows the whole item in English. */
  fallback: z.boolean(),
  route: routeRefSchema,
  title: publishedTitleSchema,
  summary: publishedRichTextSchema,
  role: publishedRichTextSchema,
  keyOutcomes: publishedRichTextSchema,
  caseStudy: projectCaseStudySchema.optional(),
  /** The Public ADRs, by number. */
  adrs: z.array(projectAdrSchema).max(PROJECT_LIMITS.adrsMaxItems),
});

export type ProjectRenderLocale = z.infer<typeof projectRenderLocaleSchema>;

const LOCALIZED_CONTENT_KEYS = [
  "title",
  "summary",
  "role",
  "keyOutcomes",
  "caseStudy",
] as const satisfies ReadonlyArray<keyof ProjectRenderLocale>;

type Issue = (path: (string | number)[], message: string) => void;

/** The Tier-2 language rules of one Locale's page, against the English one. */
function checkTier2(
  page: ProjectRenderLocale,
  english: ProjectRenderLocale,
  locale: Locale,
  issue: Issue,
): void {
  const detail = page.caseStudy?.detail;
  const englishDetail = english.caseStudy?.detail;
  if (
    (page.caseStudy === undefined) !== (english.caseStudy === undefined) ||
    (detail === undefined) !== (englishDetail === undefined)
  ) {
    issue(["caseStudy"], "Both Locales show the same case-study parts.");
  }
  if (detail !== undefined) {
    if (detail.lang !== locale && detail.lang !== "en") {
      issue(
        ["caseStudy", "detail", "lang"],
        "The detail is in the page's Locale or in English.",
      );
    }
    if (
      detail.lang === "en" &&
      JSON.stringify(detail) !== JSON.stringify(englishDetail)
    ) {
      issue(["caseStudy", "detail"], "An English detail is the English one.");
    }
    detail.keyDecisions.forEach(({ adr }, index) => {
      if (adr !== undefined && !page.adrs.some((item) => item.number === adr)) {
        issue(
          ["caseStudy", "detail", "keyDecisions", index, "adr"],
          "A decision names an ADR of this Project.",
        );
      }
    });
  }
  if (page.adrs.length !== english.adrs.length) {
    issue(["adrs"], "Both Locales list the same ADRs.");
  }
  page.adrs.forEach((adr, index) => {
    const at = ["adrs", index];
    const before = page.adrs[index - 1];
    if (before !== undefined && before.number >= adr.number) {
      issue([...at, "number"], "ADRs are ordered by their unique numbers.");
    }
    const source = english.adrs[index];
    if (source !== undefined && source.number !== adr.number) {
      issue([...at, "number"], "Both Locales list the same ADRs.");
    }
    const route = adr.route;
    if (
      route.kind !== "adr" ||
      route.locale !== locale ||
      page.route.kind !== "project" ||
      route.slug !== page.route.slug ||
      route.number !== adr.number
    ) {
      issue([...at, "route"], "The ADR's route is its own in this Locale.");
    }
    if (adr.lang !== locale && adr.lang !== "en") {
      issue([...at, "lang"], "An ADR is in the page's Locale or in English.");
    }
    if (
      adr.lang === "en" &&
      source !== undefined &&
      JSON.stringify({ ...adr, route: null }) !==
        JSON.stringify({ ...source, route: null })
    ) {
      issue(at, "An English ADR shows the English content.");
    }
  });
}

const renderLocalesShape = {
  en: projectRenderLocaleSchema,
  uk: projectRenderLocaleSchema,
} satisfies Record<Locale, z.ZodType>;

/** Every rich text one Locale's page of a Project shows. */
function pageDocs(page: ProjectRenderLocale): RichText[] {
  const { problem, detail } = page.caseStudy ?? {};
  return [
    page.summary,
    page.role,
    page.keyOutcomes,
    problem,
    detail?.constraints,
    detail?.architecture,
    ...page.adrs.flatMap((adr) => ADR_PARTS.map((part) => adr[part])),
  ].filter((doc) => doc !== undefined);
}

/** Every rich text of a Project's render model, in both Locales. */
const projectRenderDocs = (locales: Record<Locale, ProjectRenderLocale>) =>
  LOCALES.flatMap((locale) => pageDocs(locales[locale]));

/** Project render-model v1: one per live Project. */
export const projectRenderModelSchema = z
  .strictObject({
    kind: z.literal("project"),
    slug: slugSchema,
    /** Locales with the item's own content (AD-6); always includes `"en"`. */
    availableLocales: z.array(localeSchema).min(1),
    evidenceLabel: evidenceLabelSchema,
    technologies: projectTechnologiesSchema,
    period: projectPeriodSchema.optional(),
    locales: z.strictObject(renderLocalesShape),
    /** The assets the pages' images name (story 15.1); absent without any. */
    media: renderMediaSchema.optional(),
  })
  .superRefine((model, ctx) => {
    checkRenderMedia(projectRenderDocs(model.locales), model.media, (message) =>
      ctx.addIssue({ code: "custom", path: ["media"], message }),
    );
    const available = model.availableLocales;
    if (new Set(available).size !== available.length) {
      ctx.addIssue({
        code: "custom",
        path: ["availableLocales"],
        message: "Available Locales must be unique.",
      });
    }
    if (!available.includes("en")) {
      ctx.addIssue({
        code: "custom",
        path: ["availableLocales"],
        message: "A live Project is always available in English.",
      });
    }
    if (model.period !== undefined && !projectPeriodIsOrdered(model.period)) {
      ctx.addIssue({
        code: "custom",
        path: ["period"],
        message: "The period must not end before it starts.",
      });
    }
    const english = model.locales.en;
    for (const locale of LOCALES) {
      const page = model.locales[locale];
      const path = ["locales", locale];
      if (
        page.caseStudy?.statement !== undefined &&
        model.evidenceLabel !== "commercial"
      ) {
        ctx.addIssue({
          code: "custom",
          path: [...path, "caseStudy", "statement"],
          message: "Only a Commercial case study has a statement.",
        });
      }
      checkTier2(page, english, locale, (at, message) =>
        ctx.addIssue({ code: "custom", path: [...path, ...at], message }),
      );
      const expectFallback = !available.includes(locale);
      if (page.fallback !== expectFallback) {
        ctx.addIssue({
          code: "custom",
          path: [...path, "fallback"],
          message: expectFallback
            ? `"${locale}" is not available, so its page is an English Fallback.`
            : `"${locale}" is available, so its page is not a fallback.`,
        });
      }
      const expectLang = page.fallback ? "en" : locale;
      if (page.lang !== expectLang) {
        ctx.addIssue({
          code: "custom",
          path: [...path, "lang"],
          message: `The "${locale}" page's content language is "${expectLang}".`,
        });
      }
      if (
        page.route.kind !== "project" ||
        page.route.locale !== locale ||
        page.route.slug !== model.slug
      ) {
        ctx.addIssue({
          code: "custom",
          path: [...path, "route"],
          message: `The "${locale}" page's route is the project route for "${locale}" and this slug.`,
        });
      }
      if (page.fallback && locale !== "en") {
        for (const key of LOCALIZED_CONTENT_KEYS) {
          if (JSON.stringify(page[key]) !== JSON.stringify(english[key])) {
            ctx.addIssue({
              code: "custom",
              path: [...path, key],
              message: "An English Fallback page shows the English content.",
            });
          }
        }
      }
    }
  });

export type ProjectRenderModel = z.infer<typeof projectRenderModelSchema>;

/**
 * The export schema version the public site build validates (AD-24). v2
 * (story 13.1) adds the live Profile; a v1 site build refuses it, and a v2
 * build refuses a v1 export, before upload. v3 (story 13.3) adds the
 * Profile's primary expertise, Experience, Skills and Education. v4 (story
 * 14.2) adds each Project's case study and its Public ADRs. v5 (story 14.3)
 * adds the Homepage's featured Projects. v6 (story 15.2) admits images: each
 * model lists in `media` the assets its pages place, and the site build ships
 * exactly those files (`exportMediaFiles`). v7 (story 20.3) adds the Profile's
 * downloadable CV, which the build ships at `CV_PATH`.
 */
export const EXPORT_SCHEMA_VERSION = 7;

/** A full lowercase Git commit SHA-1. */
const commitSchema = z.string().regex(/^[0-9a-f]{40}$/);

/** The public export: the live set through the public allowlist (AD-24). */
export const exportSchema = z
  .strictObject({
    exportSchemaVersion: z.literal(EXPORT_SCHEMA_VERSION),
    /** The desired `content_version` the snapshot was read at (AD-10). */
    contentVersion: z.int().min(0),
    /** The commit the export was served from. */
    commit: commitSchema,
    /** The live Profile: the Homepage, header and footer identity. */
    profile: profileRenderModelSchema,
    /** The live Project render models. */
    projects: z.array(projectRenderModelSchema),
    /**
     * The Homepage's featured Projects (story 14.3), by slug in the Owner's
     * order, each one of `projects`; empty when nothing is featured.
     */
    featured: z.array(slugSchema).max(PROFILE_LIMITS.featuredProjectsMaxItems),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.projects.forEach((project, index) => {
      if (seen.has(project.slug)) {
        ctx.addIssue({
          code: "custom",
          path: ["projects", index, "slug"],
          message: `Duplicate Project slug "${project.slug}".`,
        });
      }
      seen.add(project.slug);
    });
    data.featured.forEach((slug, index) => {
      if (data.featured.indexOf(slug) !== index) {
        ctx.addIssue({
          code: "custom",
          path: ["featured", index],
          message: `Project "${slug}" is featured twice.`,
        });
      }
      if (!seen.has(slug)) {
        ctx.addIssue({
          code: "custom",
          path: ["featured", index],
          message: `Featured Project "${slug}" is not in the export.`,
        });
      }
    });
  });

export type Export = z.infer<typeof exportSchema>;

/** One image file a release holds: which variant it is and where it goes. */
export interface ExportMediaFile {
  readonly assetId: string;
  readonly width: number;
  /** The public path (`mediaPath`), with its leading slash. */
  readonly path: string;
}

/**
 * Every image file the export's pages may load, each once, by path (story
 * 15.2): every variant of every asset in a model's `media`, which the schema
 * keeps equal to the images the pages place. The one list the download, the
 * copy into the build and the release's check use. Never a master.
 */
export function exportMediaFiles(
  data: Pick<Export, "profile" | "projects">,
): ExportMediaFile[] {
  const files = new Map<string, ExportMediaFile>();
  for (const { media } of [data.profile, ...data.projects]) {
    for (const ref of media ?? []) {
      for (const width of ref.variantWidths) {
        const path = mediaPath(ref, width);
        files.set(path, { assetId: ref.assetId, width, path });
      }
    }
  }
  return [...files.values()].sort((a, b) => (a.path < b.path ? -1 : 1));
}
