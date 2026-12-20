import { z } from "zod";
import { LOCALES, type Locale, localeSchema } from "./locale.js";
import {
  PROJECT_LIMITS,
  evidenceLabelSchema,
  projectPeriodIsOrdered,
  projectPeriodSchema,
  projectTechnologiesSchema,
} from "./project.js";
import { profileRenderModelSchema } from "./profile-render-model.js";
import { richTextHasText, richTextSchema } from "./rich-text.js";
import { routeRefSchema, slugSchema } from "./routes.js";
import { hasVisibleText, safeTextSchema } from "./text.js";

/*
 * Project render-model v1 and the public export (AD-6, AD-19, AD-24; export
 * v2 adds the Profile, story 13.1; v3 its new sections, story 13.3). Every key is on an explicit public
 * allowlist: the schema is written field by field, never derived from the
 * body by removing private keys, and every object is strict, so an
 * Owner-only value has no key to travel in. English Fallback is whole-item
 * and pre-resolved per Locale by the single builder (8.7); components read
 * `lang` and `fallback` and never compute them.
 */

const publishedTitleSchema = safeTextSchema(
  1,
  PROJECT_LIMITS.titleMaxLength,
).refine(hasVisibleText, "A published title has visible text.");

const publishedRichTextSchema = richTextSchema.refine(
  richTextHasText,
  "A published rich-text field has visible text.",
);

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
});

export type ProjectRenderLocale = z.infer<typeof projectRenderLocaleSchema>;

const LOCALIZED_CONTENT_KEYS = [
  "title",
  "summary",
  "role",
  "keyOutcomes",
] as const satisfies ReadonlyArray<keyof ProjectRenderLocale>;

const renderLocalesShape = {
  en: projectRenderLocaleSchema,
  uk: projectRenderLocaleSchema,
} satisfies Record<Locale, z.ZodType>;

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
  })
  .superRefine((model, ctx) => {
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
 * Profile's primary expertise, Experience, Skills and Education.
 */
export const EXPORT_SCHEMA_VERSION = 3;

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
  });

export type Export = z.infer<typeof exportSchema>;
