import { z } from "zod";
import { cvRefSchema } from "./cv-ref.js";
import { LOCALES, type Locale, localeSchema } from "./locale.js";
import {
  contactProfileText,
  introductionParagraphSchema,
  isContactEmail,
  isContactProfileUrl,
  mailtoHref,
  PROFILE_LIMITS,
  type ContactProfile,
} from "./profile.js";
import { projectPeriodIsOrdered, projectPeriodSchema } from "./project.js";
import { checkRenderMedia, renderMediaSchema } from "./render-media.js";
import { richTextHasText, richTextSchema, type RichText } from "./rich-text.js";
import { hasVisibleText, safeTextSchema } from "./text.js";

/*
 * Profile render-model v2 (story 13.1; story 13.3 adds primary expertise,
 * Experience, Skills and Education; AD-6, AD-19, AD-24), part of export
 * v3. Every key is on an explicit public allowlist, written field by field,
 * and every object is strict, so an Owner-only value has no key to travel
 * in. English Fallback is whole-item and pre-resolved per Locale by the
 * single builder; components read `lang` and `fallback` and never compute
 * them. The contacts carry their destination and visible text, built once
 * by the builder from the validated body; the schema re-checks both. An
 * Experience entry carries one resolved `employer` text (the name when
 * Named, the descriptor when Anonymized): its id, its Employer Disclosure,
 * an Anonymized employer's name and its NDA flag have no key here.
 */

const publishedText = (max: number) =>
  safeTextSchema(1, max).refine(hasVisibleText, "Published text is visible.");

const publishedRichText = richTextSchema.refine(
  richTextHasText,
  "A published rich-text field has visible text.",
);

/** A period whose end, if any, is not before its start. */
const orderedPeriod = projectPeriodSchema.refine(
  projectPeriodIsOrdered,
  "The period must not end before it starts.",
);

/** One Experience entry, as the public site shows it. */
export const profileExperienceSchema = z.strictObject({
  roleTitle: publishedText(PROFILE_LIMITS.roleTitleMaxLength),
  /** The employer name when Named, the neutral descriptor when Anonymized. */
  employer: publishedText(
    Math.max(
      PROFILE_LIMITS.employerNameMaxLength,
      PROFILE_LIMITS.employerDescriptorMaxLength,
    ),
  ),
  period: orderedPeriod,
  summary: publishedRichText,
});

export type ProfileExperience = z.infer<typeof profileExperienceSchema>;

/** One Skills group: its name and its skills, in the Owner's order. */
export const profileSkillGroupSchema = z.strictObject({
  name: publishedText(PROFILE_LIMITS.skillGroupNameMaxLength),
  skills: z
    .array(publishedText(PROFILE_LIMITS.skillNameMaxLength))
    .min(1)
    .max(PROFILE_LIMITS.skillsPerGroupMaxItems),
});

export type ProfileSkillGroup = z.infer<typeof profileSkillGroupSchema>;

/** One Education entry. */
export const profileEducationSchema = z.strictObject({
  institution: publishedText(PROFILE_LIMITS.institutionMaxLength),
  qualification: publishedText(PROFILE_LIMITS.qualificationMaxLength),
  period: orderedPeriod.optional(),
});

export type ProfileEducation = z.infer<typeof profileEducationSchema>;

/** One Locale's identity, already resolved to its content. */
export const profileRenderLocaleSchema = z.strictObject({
  /** The language of the content: `"en"` on an English Fallback page. */
  lang: localeSchema,
  /** `true` when this Locale shows the whole Profile in English. */
  fallback: z.boolean(),
  name: publishedText(PROFILE_LIMITS.nameMaxLength),
  professionalTitle: publishedText(PROFILE_LIMITS.professionalTitleMaxLength),
  /** Plain paragraphs, rendered as escaped text, one `<p>` each. */
  introduction: z
    .array(introductionParagraphSchema)
    .min(1)
    .max(PROFILE_LIMITS.introductionMaxParagraphs),
  /** One line (D2); absent when the Owner has not written one. */
  primaryExpertise: publishedText(
    PROFILE_LIMITS.primaryExpertiseMaxLength,
  ).optional(),
  /** Reverse-chronological: ongoing first, then by end, then by start. */
  experience: z
    .array(profileExperienceSchema)
    .max(PROFILE_LIMITS.experienceMaxEntries),
  skills: z
    .array(profileSkillGroupSchema)
    .max(PROFILE_LIMITS.skillGroupsMaxItems),
  education: z
    .array(profileEducationSchema)
    .max(PROFILE_LIMITS.educationMaxEntries),
});

export type ProfileRenderLocale = z.infer<typeof profileRenderLocaleSchema>;

/** One contact link: its destination and its visible text. */
const contactLinkSchema = z.strictObject({
  href: z.string(),
  text: z.string(),
});

export type ProfileContactLink = z.infer<typeof contactLinkSchema>;

/** The Profile's contacts; a channel the Owner did not supply is absent. */
export const profileContactSchema = z
  .strictObject({
    email: contactLinkSchema.optional(),
    github: contactLinkSchema.optional(),
    linkedin: contactLinkSchema.optional(),
  })
  .superRefine((contact, ctx) => {
    const { email } = contact;
    if (
      email !== undefined &&
      !(isContactEmail(email.text) && email.href === mailtoHref(email.text))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "The e-mail link is mailto: its own validated address.",
      });
    }
    const profiles: readonly ["github" | "linkedin", ContactProfile][] = [
      ["github", "githubUrl"],
      ["linkedin", "linkedinUrl"],
    ];
    for (const [channel, kind] of profiles) {
      const link = contact[channel];
      if (link === undefined) continue;
      if (
        !isContactProfileUrl(kind, link.href) ||
        link.text !== contactProfileText(link.href)
      ) {
        ctx.addIssue({
          code: "custom",
          path: [channel],
          message: `The ${channel} link is an allowed profile URL with its derived text.`,
        });
      }
    }
  });

export type ProfileContact = z.infer<typeof profileContactSchema>;

const IDENTITY_KEYS = [
  "name",
  "professionalTitle",
  "introduction",
  "primaryExpertise",
  "experience",
  "skills",
  "education",
] as const satisfies ReadonlyArray<keyof ProfileRenderLocale>;

/** Every rich text of a Profile's render model, in both Locales. */
const profileRenderDocs = (
  locales: Record<Locale, ProfileRenderLocale>,
): RichText[] =>
  LOCALES.flatMap((locale) =>
    locales[locale].experience.map((entry) => entry.summary),
  );

/** Profile render-model v2: the live (or previewed) Profile. */
export const profileRenderModelSchema = z
  .strictObject({
    kind: z.literal("profile"),
    /** Locales with the Profile's own content (AD-6); always includes `"en"`. */
    availableLocales: z.array(localeSchema).min(1),
    contact: profileContactSchema,
    locales: z.strictObject({
      en: profileRenderLocaleSchema,
      uk: profileRenderLocaleSchema,
    } satisfies Record<Locale, z.ZodType>),
    /** The assets the pages' images name (story 15.1); absent without any. */
    media: renderMediaSchema.optional(),
    /** The downloadable CV (story 20.3), at `CV_PATH`; absent without one. */
    cv: cvRefSchema.optional(),
  })
  .superRefine((model, ctx) => {
    checkRenderMedia(profileRenderDocs(model.locales), model.media, (message) =>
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
        message: "A Profile is always available in English.",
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
      if (page.fallback && locale !== "en") {
        for (const key of IDENTITY_KEYS) {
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

export type ProfileRenderModel = z.infer<typeof profileRenderModelSchema>;
