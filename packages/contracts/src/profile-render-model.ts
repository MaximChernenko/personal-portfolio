import { z } from "zod";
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
import { hasVisibleText, safeTextSchema } from "./text.js";

/*
 * Profile render-model v1 (story 13.1; AD-6, AD-19, AD-24), part of export
 * v2. Every key is on an explicit public allowlist, written field by field,
 * and every object is strict, so an Owner-only value has no key to travel
 * in. English Fallback is whole-item and pre-resolved per Locale by the
 * single builder; components read `lang` and `fallback` and never compute
 * them. The contacts carry their destination and visible text, built once
 * by the builder from the validated body; the schema re-checks both.
 */

const publishedText = (max: number) =>
  safeTextSchema(1, max).refine(hasVisibleText, "Published text is visible.");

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
] as const satisfies ReadonlyArray<keyof ProfileRenderLocale>;

/** Profile render-model v1: the live (or previewed) Profile. */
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
