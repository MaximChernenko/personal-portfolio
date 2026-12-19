import { z } from "zod";
import { LOCALES, type Locale } from "./locale.js";
import { localized } from "./project.js";
import { hasVisibleText, safeTextSchema } from "./text.js";

/*
 * The Profile Singleton's content contract (story 13.1; AD-4, AD-6, AD-9).
 * The Owner's public identity: name, professional title, the Homepage
 * introduction and the contacts. Experience, primary expertise, Skills and
 * Education arrive in story 13.3. Like the Project contract, the body and
 * governance are separate schemas (separate Working Copy columns), the save
 * and publish tiers wrap both, and schemas validate only: they never convert,
 * default or rewrite a value to make it pass.
 */

/** The Profile body `schema_version` (no upgrade function exists yet). */
export const PROFILE_BODY_SCHEMA_VERSION = 1;

/**
 * The fixed slug every Profile revision snapshots (AD-8
 * `/<locale>/profile/`). It never enters `slug_registry`, so it cannot
 * collide with a Project slug or a `/work/<slug>/` route.
 */
export const PROFILE_SLUG = "profile";

export const PROFILE_LIMITS = {
  nameMaxLength: 100,
  professionalTitleMaxLength: 120,
  introductionMaxParagraphs: 6,
  paragraphMaxLength: 1_000,
  emailMaxLength: 254,
  urlMaxLength: 300,
} as const;

/** Safe text with visible content and no leading or trailing whitespace. */
function trimmedText(max: number, what: string) {
  return safeTextSchema(1, max)
    .refine(hasVisibleText, `${what} has visible text.`)
    .refine(
      (value) => !/^\s|\s$/u.test(value),
      `${what} has no leading or trailing whitespace.`,
    );
}

const nameSchema = trimmedText(PROFILE_LIMITS.nameMaxLength, "A name");

const professionalTitleSchema = trimmedText(
  PROFILE_LIMITS.professionalTitleMaxLength,
  "A professional title",
);

/** One introduction paragraph: plain text, never parsed as markup. */
export const introductionParagraphSchema = trimmedText(
  PROFILE_LIMITS.paragraphMaxLength,
  "A paragraph",
);

/** The Homepage introduction in one Locale: plain paragraphs, in order. */
const introductionSchema = z
  .array(introductionParagraphSchema)
  .min(1)
  .max(PROFILE_LIMITS.introductionMaxParagraphs);

// ------------------------------------------------------------- contacts

const LABEL = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?";
// ASCII only: a local part of letters, digits, `_`, `+` and `-` in
// dot-separated atoms, and a DNS name of at least two labels. Narrower than
// RFC 5322 on purpose: `?`, `#`, `%`, `&`, `/` and `=` would change what a
// `mailto:` link means (another recipient, a header, a fragment), so the
// link would no longer go to the address it shows.
const EMAIL = new RegExp(
  `^[A-Za-z0-9_+-]+(?:\\.[A-Za-z0-9_+-]+)*@${LABEL}(?:\\.${LABEL})+$`,
);

/** Whether `value` is an e-mail address the site may turn into `mailto:`. */
export function isContactEmail(value: string): boolean {
  if (value.length > PROFILE_LIMITS.emailMaxLength) return false;
  const local = value.slice(0, value.lastIndexOf("@"));
  return EMAIL.test(value) && local.length <= 64;
}

const emailSchema = z
  .string()
  .refine(
    isContactEmail,
    "Must be an e-mail address such as name@example.org.",
  );

/** The contact profiles a Profile may link to, each with its exact hosts. */
export const CONTACT_PROFILE_HOSTS = {
  githubUrl: ["github.com"],
  linkedinUrl: ["linkedin.com", "www.linkedin.com"],
} as const satisfies Record<string, readonly string[]>;

export type ContactProfile = keyof typeof CONTACT_PROFILE_HOSTS;

/** The parts of a WHATWG `URL` this module reads. */
interface ParsedUrl {
  readonly href: string;
  readonly protocol: string;
  readonly username: string;
  readonly password: string;
  readonly hostname: string;
  readonly port: string;
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}

// The runtime's WHATWG URL parser (browsers and Node). Reached through
// globalThis because this package carries no DOM or Node typings.
const UrlParser = (
  globalThis as unknown as { URL: new (input: string) => ParsedUrl }
).URL;

function parseUrl(value: string): ParsedUrl | undefined {
  try {
    return new UrlParser(value);
  } catch {
    return undefined;
  }
}

/**
 * Whether `value` is a link to the Owner's profile on `kind`'s site, decided
 * on the parsed URL's components (Owner clarification, 2026-12-19): scheme
 * `https:`, a host exactly on the allowlist, no credentials, no port, a
 * non-empty path, no query or fragment, and written in the parser's own
 * canonical form (so `https://GitHub.com/x`, `https://github.com:443/x` or a
 * backslash never pass as something else).
 */
export function isContactProfileUrl(
  kind: ContactProfile,
  value: string,
): boolean {
  if (value.length > PROFILE_LIMITS.urlMaxLength) return false;
  const url = parseUrl(value);
  if (url === undefined) return false;
  const hosts: readonly string[] = CONTACT_PROFILE_HOSTS[kind];
  return (
    url.href === value &&
    url.protocol === "https:" &&
    url.username === "" &&
    url.password === "" &&
    url.port === "" &&
    hosts.includes(url.hostname) &&
    url.pathname !== "/" &&
    url.search === "" &&
    url.hash === ""
  );
}

function profileUrlSchema(kind: ContactProfile, site: string) {
  return z
    .string()
    .refine(
      (value) => isContactProfileUrl(kind, value),
      `Must be an https:// link to your ${site} profile.`,
    );
}

/**
 * The visible text of a contact profile link, as the site has always shown
 * it: the host without `www.` and the path without its trailing slash
 * (`https://www.linkedin.com/in/x/` → `linkedin.com/in/x`). `value` must
 * pass `isContactProfileUrl`.
 */
export function contactProfileText(value: string): string {
  const url = parseUrl(value);
  if (url === undefined) throw new TypeError("Not a contact profile URL.");
  return `${url.hostname.replace(/^www\./u, "")}${url.pathname.replace(/\/+$/u, "")}`;
}

/** The `mailto:` destination of a validated e-mail address. */
export const mailtoHref = (email: string) => `mailto:${email}`;

// ------------------------------------------------------------ the tiers

/** The Profile body at the save tier: every field is optional. */
export const profileBodySchema = z.strictObject({
  name: localized(nameSchema).optional(),
  professionalTitle: localized(professionalTitleSchema).optional(),
  introduction: localized(introductionSchema).optional(),
  email: emailSchema.optional(),
  githubUrl: profileUrlSchema("githubUrl", "GitHub").optional(),
  linkedinUrl: profileUrlSchema("linkedinUrl", "LinkedIn").optional(),
});

export type ProfileBody = z.infer<typeof profileBodySchema>;

/**
 * Profile governance: always `{}` in 13.1 (the Experience entries' NDA flags
 * arrive in 13.3). Anything else is refused at the save tier, and the API's
 * effective-sensitivity check treats it as NDA-sensitive (AD-9 fail-closed).
 */
export const profileGovernanceSchema = z.strictObject({});

export type ProfileGovernance = z.infer<typeof profileGovernanceSchema>;

/** The localized fields Publish requires in English, in form order. */
export const PROFILE_REQUIRED_FIELDS = [
  "name",
  "professionalTitle",
  "introduction",
] as const satisfies readonly (keyof ProfileBody)[];

type RequiredField = (typeof PROFILE_REQUIRED_FIELDS)[number];

function fieldHasText(
  body: ProfileBody,
  field: RequiredField,
  locale: Locale,
): boolean {
  const value = body[field]?.[locale];
  if (value === undefined) return false;
  return typeof value === "string"
    ? hasVisibleText(value)
    : value.length > 0 && value.every(hasVisibleText);
}

/**
 * The Locales a Profile body is available in (AD-6): a Locale is available
 * when the name, the professional title and the introduction all have text
 * in it. Ordered as `LOCALES`. A Locale outside it is a whole-item English
 * Fallback.
 */
export function profileAvailableLocales(body: ProfileBody): Locale[] {
  return LOCALES.filter((locale) =>
    PROFILE_REQUIRED_FIELDS.every((field) => fieldHasText(body, field, locale)),
  );
}

/** The save tier: a safe, possibly incomplete Profile. */
export const profileSaveSchema = z.strictObject({
  body: profileBodySchema,
  governance: profileGovernanceSchema,
});

export type ProfileSave = z.infer<typeof profileSaveSchema>;

/**
 * The publish tier: the save tier plus the name, professional title and
 * introduction in English. Ukrainian values and the contacts are optional.
 */
export const profilePublishSchema = profileSaveSchema.superRefine(
  ({ body }, ctx) => {
    for (const field of PROFILE_REQUIRED_FIELDS) {
      if (!fieldHasText(body, field, "en")) {
        ctx.addIssue({
          code: "custom",
          path: ["body", field, "en"],
          message: "Required in English for Publish.",
        });
      }
    }
  },
);

export type ProfilePublish = z.infer<typeof profilePublishSchema>;
