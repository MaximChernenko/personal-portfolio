import { z } from "zod";
import { contentItemIdSchema } from "./content-item-id.js";
import { cvSchema } from "./cv-ref.js";
import { entryIdSchema } from "./entry-id.js";
import { LOCALES, type Locale } from "./locale.js";
import {
  localized,
  locatedRichTexts,
  projectPeriodIsOrdered,
  projectPeriodSchema,
  type ProjectPeriod,
} from "./project.js";
import {
  imagePublishProblem,
  richTextBlockTexts,
  richTextHasText,
  richTextLinkHrefs,
  richTextSchema,
  type LocatedRichText,
  type RichText,
} from "./rich-text.js";
import { hasVisibleText, trimmedText } from "./text.js";

/*
 * The Profile Singleton's content contract (story 13.1; AD-4, AD-6, AD-9).
 * The Owner's public identity: name, professional title, the Homepage
 * introduction and the contacts; story 13.3 adds primary expertise,
 * Experience (with Employer Disclosure, and NDA flags in governance),
 * grouped Skills and Education; story 14.3 adds the featured Projects of the
 * Homepage, by item id; story 20.3 the downloadable CV, by its hash. Like the
 * Project contract, the body and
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
  // Story 13.3 (Owner decisions D2 and the approved limits, 2026-12-20).
  primaryExpertiseMaxLength: 160,
  experienceMaxEntries: 20,
  roleTitleMaxLength: 120,
  employerNameMaxLength: 120,
  employerDescriptorMaxLength: 160,
  skillGroupsMaxItems: 12,
  skillsPerGroupMaxItems: 30,
  skillGroupNameMaxLength: 80,
  skillNameMaxLength: 60,
  educationMaxEntries: 10,
  institutionMaxLength: 160,
  qualificationMaxLength: 160,
  // Story 14.3 (Owner decision D1, 2026-12-22).
  featuredProjectsMaxItems: 3,
} as const;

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

// ---------------------------------------------- Experience, Skills, Education

/**
 * An Experience entry's id: a lowercase UUID, created once in the CMS and
 * kept through every edit and reorder. It keys the entry's NDA flag in
 * governance and is Owner-only: it never reaches a render model.
 */
export const experienceEntryIdSchema = entryIdSchema;

/** Employer Disclosure (FR-5): whether the public site names the employer. */
export const EMPLOYER_DISCLOSURES = ["named", "anonymized"] as const;

export type EmployerDisclosure = (typeof EMPLOYER_DISCLOSURES)[number];

/** One Experience entry at the save tier: every field but `id` optional. */
export const experienceEntrySchema = z.strictObject({
  id: experienceEntryIdSchema,
  roleTitle: localized(
    trimmedText(PROFILE_LIMITS.roleTitleMaxLength, "A role title"),
  ).optional(),
  period: projectPeriodSchema.optional(),
  /** AD-18 rich text (D1), the Project fields' contract unchanged. */
  summary: localized(richTextSchema).optional(),
  employerDisclosure: z.enum(EMPLOYER_DISCLOSURES).optional(),
  /** One string, not localized; public only when Named. */
  employerName: trimmedText(
    PROFILE_LIMITS.employerNameMaxLength,
    "An employer name",
  ).optional(),
  /** The neutral descriptor the public site shows when Anonymized. */
  employerDescriptor: localized(
    trimmedText(PROFILE_LIMITS.employerDescriptorMaxLength, "A descriptor"),
  ).optional(),
});

export type ExperienceEntry = z.infer<typeof experienceEntrySchema>;

/** One Owner-defined Skills group: a localized name and ordered skills. */
export const skillGroupSchema = z.strictObject({
  name: localized(
    trimmedText(PROFILE_LIMITS.skillGroupNameMaxLength, "A group name"),
  ).optional(),
  skills: z
    .array(localized(trimmedText(PROFILE_LIMITS.skillNameMaxLength, "A skill")))
    .max(PROFILE_LIMITS.skillsPerGroupMaxItems),
});

export type SkillGroup = z.infer<typeof skillGroupSchema>;

/** One Education entry (D3): institution, qualification, optional period. */
export const educationEntrySchema = z.strictObject({
  institution: localized(
    trimmedText(PROFILE_LIMITS.institutionMaxLength, "An institution"),
  ).optional(),
  qualification: localized(
    trimmedText(PROFILE_LIMITS.qualificationMaxLength, "A qualification"),
  ).optional(),
  period: projectPeriodSchema.optional(),
});

export type EducationEntry = z.infer<typeof educationEntrySchema>;

// ---------------------------------------------------------- featured Projects

/**
 * The Projects the Homepage features (story 14.3; FR-24, AD-7): Project item
 * ids in the Owner's order, each once. A reference only: no title, slug or
 * copy of a Project. "None" is an absent key, never an empty list, so a
 * Profile that features nothing has the body it had before the key existed.
 * Whether an id names a Project, and a published one, only the database
 * knows: the API checks it at Save and at Publish.
 */
export const featuredProjectsSchema = z
  .array(contentItemIdSchema)
  .min(1)
  .max(PROFILE_LIMITS.featuredProjectsMaxItems)
  .superRefine((ids, ctx) => {
    ids.forEach((id, index) => {
      if (ids.indexOf(id) !== index) {
        ctx.addIssue({
          code: "custom",
          path: [index],
          message: "Each Project is featured once.",
        });
      }
    });
  });

/** A Save's refusal of an id that names no Project (the API's 422). */
export const FEATURED_UNKNOWN_MESSAGE = "Not a Project.";

/** A Publish's refusal of a Project without a live revision (D3). */
export const FEATURED_NOT_PUBLISHED_MESSAGE =
  "A featured Project must be published.";

// ------------------------------------------------------------ the tiers

/** The Profile body at the save tier: every field is optional. */
export const profileBodySchema = z.strictObject({
  name: localized(nameSchema).optional(),
  professionalTitle: localized(professionalTitleSchema).optional(),
  introduction: localized(introductionSchema).optional(),
  email: emailSchema.optional(),
  githubUrl: profileUrlSchema("githubUrl", "GitHub").optional(),
  linkedinUrl: profileUrlSchema("linkedinUrl", "LinkedIn").optional(),
  /** One line (D2); optional at Publish, required for Launch readiness. */
  primaryExpertise: localized(
    trimmedText(
      PROFILE_LIMITS.primaryExpertiseMaxLength,
      "A primary expertise",
    ),
  ).optional(),
  experience: z
    .array(experienceEntrySchema)
    .max(PROFILE_LIMITS.experienceMaxEntries)
    .optional(),
  skills: z
    .array(skillGroupSchema)
    .max(PROFILE_LIMITS.skillGroupsMaxItems)
    .optional(),
  education: z
    .array(educationEntrySchema)
    .max(PROFILE_LIMITS.educationMaxEntries)
    .optional(),
  featuredProjects: featuredProjectsSchema.optional(),
  /** The downloadable CV (story 20.3); optional, one for both languages. */
  cv: cvSchema.optional(),
});

export type ProfileBody = z.infer<typeof profileBodySchema>;

/** An Experience entry's Owner-only NDA flag (AD-9), keyed by its id. */
const experienceFlagSchema = z.strictObject({ ndaSensitive: z.boolean() });

/**
 * Profile governance (story 13.3): exactly one `{ ndaSensitive }` per
 * Experience entry, keyed by the entry's id (the save tier checks the
 * association), or `{}` without entries. Owner-only: the API's
 * effective-sensitivity check treats anything it cannot match to the
 * entries as NDA-sensitive (AD-9 fail-closed).
 */
export const profileGovernanceSchema = z.strictObject({
  experience: z
    .record(experienceEntryIdSchema, experienceFlagSchema)
    .optional(),
});

export type ProfileGovernance = z.infer<typeof profileGovernanceSchema>;

/**
 * The body and governance keys that are Owner-only and never serialized into
 * public output (AD-24): the build scan's markers. The entry ids are
 * Owner-only too, but `id` is no usable marker; tests assert their values
 * absent instead. Of the featured Projects only the choice and order they
 * express are public, as slugs, never the key or its item ids.
 */
export const PROFILE_OWNER_ONLY_KEYS = [
  "employerName",
  "employerDisclosure",
  "employerDescriptor",
  "ndaSensitive",
  "featuredProjects",
] as const;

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

type LocalizedValue = string | RichText;

/** A localized value has visible text in `locale`. */
function hasText(
  map: Partial<Record<Locale, LocalizedValue>> | undefined,
  locale: Locale,
): boolean {
  const value = map?.[locale];
  if (value === undefined) return false;
  return typeof value === "string"
    ? hasVisibleText(value)
    : richTextHasText(value);
}

/**
 * Every Tier-1 value of the new sections that is public, with its path
 * from the body: primary expertise, each entry's role title, summary and
 * (when Anonymized) its descriptor, each group's and skill's name, each
 * Education entry's institution and qualification.
 */
function tier1Values(body: ProfileBody): {
  path: (string | number)[];
  map: Partial<Record<Locale, LocalizedValue>>;
}[] {
  const out: {
    path: (string | number)[];
    map: Partial<Record<Locale, LocalizedValue>>;
  }[] = [];
  const add = (
    path: (string | number)[],
    map: Partial<Record<Locale, LocalizedValue>> | undefined,
  ) => {
    if (map !== undefined) out.push({ path, map });
  };
  add(["primaryExpertise"], body.primaryExpertise);
  body.experience?.forEach((entry, index) => {
    add(["experience", index, "roleTitle"], entry.roleTitle);
    add(["experience", index, "summary"], entry.summary);
    if (entry.employerDisclosure === "anonymized") {
      add(
        ["experience", index, "employerDescriptor"],
        entry.employerDescriptor,
      );
    }
  });
  body.skills?.forEach((group, index) => {
    add(["skills", index, "name"], group.name);
    group.skills.forEach((skill, at) => {
      add(["skills", index, "skills", at], skill);
    });
  });
  body.education?.forEach((entry, index) => {
    add(["education", index, "institution"], entry.institution);
    add(["education", index, "qualification"], entry.qualification);
  });
  return out;
}

/**
 * The paths, from the body, of the Tier-1 values that keep a Profile out of
 * `locale` (story 18.2; AD-6): the name, professional title and introduction
 * without text in it, and every other public Tier-1 value (primary expertise,
 * Experience, Skills, Education) that has English text but none in `locale`.
 * The one rule behind availability, so what the CMS names is what the public
 * site decides on.
 */
export function profileMissingTier1(
  body: ProfileBody,
  locale: Locale,
): (string | number)[][] {
  return [
    ...PROFILE_REQUIRED_FIELDS.filter(
      (field) => !fieldHasText(body, field, locale),
    ).map((field) => [field]),
    ...tier1Values(body)
      .filter(({ map }) => hasText(map, "en") && !hasText(map, locale))
      .map(({ path }) => path),
  ];
}

/**
 * The Locales a Profile body is available in (AD-6): those no Tier-1 value is
 * missing in (`profileMissingTier1`). Ordered as `LOCALES`. A Locale outside
 * it is a whole-item English Fallback. Zero entries, groups or Education
 * entries are valid.
 */
export function profileAvailableLocales(body: ProfileBody): Locale[] {
  return LOCALES.filter(
    (locale) => profileMissingTier1(body, locale).length === 0,
  );
}

/** Every rich-text value of a Profile body, in form order (story 15.1). */
export function profileRichTexts(body: ProfileBody): LocatedRichText[] {
  return (body.experience ?? []).flatMap((entry, index) =>
    locatedRichTexts(["experience", index, "summary"], entry.summary),
  );
}

/** Every Experience entry's id, in order. */
const entryIds = (body: ProfileBody) =>
  (body.experience ?? []).map((entry) => entry.id);

/** The save tier: a safe, possibly incomplete Profile. */
export const profileSaveSchema = z
  .strictObject({
    body: profileBodySchema,
    governance: profileGovernanceSchema,
  })
  .superRefine(({ body, governance }, ctx) => {
    // The flag association: one flag per entry id, one entry per flag.
    const ids = new Set<string>();
    entryIds(body).forEach((id, index) => {
      if (ids.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: ["body", "experience", index, "id"],
          message: "Each Experience entry has its own id.",
        });
      }
      ids.add(id);
    });
    const flags = governance.experience ?? {};
    for (const id of ids) {
      if (!Object.hasOwn(flags, id)) {
        ctx.addIssue({
          code: "custom",
          path: ["governance", "experience", id],
          message: "Each Experience entry has its NDA flag.",
        });
      }
    }
    for (const id of Object.keys(flags)) {
      if (!ids.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: ["governance", "experience", id],
          message: "An NDA flag belongs to an Experience entry.",
        });
      }
    }
  });

export type ProfileSave = z.infer<typeof profileSaveSchema>;

/** D5: the fixed message of the Anonymized-name check; it names nothing. */
export const ANONYMIZED_NAME_MESSAGE = "Contains an Anonymized employer name";

/**
 * Text as the Anonymized-name check compares it (D5): NFKC, lowercase,
 * every whitespace run one space. Deterministic and conservative: no fuzzy
 * matching and no aliases. A link `href` is compared as written and
 * percent-decoded, so `%20` reads as the space it encodes.
 */
export function anonymizedNameKey(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ");
}

/** A link `href` as written and, when it decodes, percent-decoded. */
function hrefForms(href: string): string[] {
  try {
    return [href, decodeURIComponent(href)];
  } catch {
    return [href];
  }
}

/** Every public string of one localized value in `locale`, as compared. */
function publicStrings(value: LocalizedValue): string[] {
  return typeof value === "string"
    ? [value]
    : [
        ...richTextBlockTexts(value),
        ...richTextLinkHrefs(value).flatMap(hrefForms),
      ];
}

/**
 * D5: every public value of the whole Profile that contains an Anonymized
 * entry's employer name, by its path from the root. Each field and Locale
 * is reported once, with the fixed message only.
 */
function anonymizedNameIssues(body: ProfileBody): (string | number)[][] {
  const names = (body.experience ?? [])
    .filter((entry) => entry.employerDisclosure === "anonymized")
    .map((entry) => anonymizedNameKey(entry.employerName ?? "").trim())
    .filter((name) => name !== "");
  if (names.length === 0) return [];
  const leaks = (texts: readonly string[]) =>
    texts.some((text) => {
      const key = anonymizedNameKey(text);
      return names.some((name) => key.includes(name));
    });
  const found: (string | number)[][] = [];
  const localizedValues: {
    path: (string | number)[];
    map: Partial<Record<Locale, LocalizedValue | readonly string[]>>;
  }[] = [
    { path: ["name"], map: body.name ?? {} },
    { path: ["professionalTitle"], map: body.professionalTitle ?? {} },
    { path: ["introduction"], map: body.introduction ?? {} },
    ...tier1Values(body),
  ];
  for (const { path, map } of localizedValues) {
    for (const locale of LOCALES) {
      const value = map[locale];
      if (value === undefined) continue;
      const texts = Array.isArray(value)
        ? (value as readonly string[])
        : publicStrings(value as LocalizedValue);
      if (leaks(texts)) found.push(["body", ...path, locale]);
    }
  }
  // Contact URLs as written and percent-decoded, as rich-text links; the
  // e-mail address as written.
  if (body.email !== undefined && leaks([body.email])) {
    found.push(["body", "email"]);
  }
  for (const field of ["githubUrl", "linkedinUrl"] as const) {
    const value = body[field];
    if (value !== undefined && leaks(hrefForms(value))) {
      found.push(["body", field]);
    }
  }
  body.experience?.forEach((entry, index) => {
    if (
      entry.employerDisclosure === "named" &&
      entry.employerName !== undefined &&
      leaks([entry.employerName])
    ) {
      found.push(["body", "experience", index, "employerName"]);
    }
  });
  return found;
}

/** A period is present and ordered, or the issue at `path`. */
function checkPeriod(
  period: ProjectPeriod | undefined,
  path: (string | number)[],
  required: boolean,
  ctx: z.RefinementCtx,
) {
  if (period === undefined) {
    if (required) {
      ctx.addIssue({
        code: "custom",
        path,
        message: "A period is required for Publish.",
      });
    }
    return;
  }
  if (!projectPeriodIsOrdered(period)) {
    ctx.addIssue({
      code: "custom",
      path,
      message: "The period must not end before it starts.",
    });
  }
}

/**
 * The publish tier: the save tier plus the name, professional title and
 * introduction in English; for each Experience entry its English role
 * title and summary, its period (ordered), its Employer Disclosure and the
 * public employer (the name when Named, the English descriptor when
 * Anonymized); each Skills group's English name and at least one skill, each
 * with English text; each Education entry's English institution and
 * qualification and, when given, an ordered period; in every rich-text value
 * text beside an image and alt text on a meaningful one (story 15.1); and no
 * public value containing an Anonymized employer name (D5; alt text counts).
 * Ukrainian values, primary expertise (D2: Launch readiness, not Publish) and
 * the contacts are optional.
 */
export const profilePublishSchema = profileSaveSchema.superRefine(
  ({ body }, ctx) => {
    // A value with an image has the image's message, and only that one.
    const reported = new Set<string>();
    for (const { path, doc } of profileRichTexts(body)) {
      const problem = imagePublishProblem(doc);
      if (problem === undefined) continue;
      reported.add(path.join("."));
      ctx.addIssue({
        code: "custom",
        path: ["body", ...path],
        message: problem,
      });
    }
    const required = (path: (string | number)[]) => {
      if (reported.has(path.join("."))) return;
      ctx.addIssue({
        code: "custom",
        path: ["body", ...path],
        message: "Required in English for Publish.",
      });
    };
    for (const field of PROFILE_REQUIRED_FIELDS) {
      if (!fieldHasText(body, field, "en")) required([field, "en"]);
    }
    body.experience?.forEach((entry, index) => {
      const at = ["experience", index];
      if (!hasText(entry.roleTitle, "en")) required([...at, "roleTitle", "en"]);
      checkPeriod(entry.period, ["body", ...at, "period"], true, ctx);
      if (!hasText(entry.summary, "en")) required([...at, "summary", "en"]);
      if (entry.employerDisclosure === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["body", ...at, "employerDisclosure"],
          message: "An Employer Disclosure is required for Publish.",
        });
      } else if (
        entry.employerDisclosure === "named" &&
        entry.employerName === undefined
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["body", ...at, "employerName"],
          message: "A Named entry needs the employer name for Publish.",
        });
      } else if (
        entry.employerDisclosure === "anonymized" &&
        !hasText(entry.employerDescriptor, "en")
      ) {
        required([...at, "employerDescriptor", "en"]);
      }
    });
    body.skills?.forEach((group, index) => {
      const at = ["skills", index];
      if (!hasText(group.name, "en")) required([...at, "name", "en"]);
      if (group.skills.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["body", ...at, "skills"],
          message: "A group needs at least one skill for Publish.",
        });
      }
      group.skills.forEach((skill, at2) => {
        if (!hasText(skill, "en")) required([...at, "skills", at2, "en"]);
      });
    });
    body.education?.forEach((entry, index) => {
      const at = ["education", index];
      if (!hasText(entry.institution, "en")) {
        required([...at, "institution", "en"]);
      }
      if (!hasText(entry.qualification, "en")) {
        required([...at, "qualification", "en"]);
      }
      checkPeriod(entry.period, ["body", ...at, "period"], false, ctx);
    });
    for (const path of anonymizedNameIssues(body)) {
      ctx.addIssue({ code: "custom", path, message: ANONYMIZED_NAME_MESSAGE });
    }
  },
);

export type ProfilePublish = z.infer<typeof profilePublishSchema>;
