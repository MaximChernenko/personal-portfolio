// The Profile render-model builder (story 13.1; story 13.3's sections; AD-6,
// AD-19, AD-24): the single transformation from the Profile's stored content
// to render-model v2, shared by Profile Preview, the Project Preview's live identity and
// the public export, so they cannot drift. Pure and framework-free, like the
// Project builder: it imports only `@portfolio/contracts` and this
// directory.
//
// Not an authorization: a built model proves only that its fields are on
// the public allowlist and well formed. The builder makes no NDA decision;
// its consumers gate (the export folds `effectiveSensitivity` in first).
//
// Fail-closed: the first failing step answers a refusal holding only a
// reason and sanitized `{ path, code }` issues, never a source value, a raw
// validation message, an unknown key's name or a partial model. Bad data
// never throws.
//
// The featured Projects (story 14.3) leave the builder beside the model, as
// the item ids the content holds: Owner-only, for the export and Preview to
// resolve against the live Projects of the same snapshot. The model has no
// key for them.
import {
  LOCALES,
  PROFILE_BODY_SCHEMA_VERSION,
  contactProfileText,
  cvRefSchema,
  mailtoHref,
  profileAvailableLocales,
  profilePublishSchema,
  profileRenderModelSchema,
  profileSaveSchema,
  type CvRef,
  type ExperienceEntry,
  type Locale,
  type ProfilePublish,
  type ProfileRenderModel,
  type ProjectPeriod,
} from "@portfolio/contracts";
import { pageMedia } from "./render-media.js";
import { sanitizeIssue, type RenderModelIssue } from "./render-model-issues.js";

/** A Profile Working Copy as stored: every value untrusted. */
export interface ProfileWorkingCopySource {
  readonly schemaVersion: unknown;
  readonly body: unknown;
  readonly governance: unknown;
  /**
   * The media assets the body's images place (story 15.1). Without it, a body
   * with an image is refused (`invalid_model`), as for a Project.
   */
  readonly media?: unknown;
  /**
   * The stored CV the body names, as `{ sha256, bytes }` (story 20.3). Without
   * it, or with another file's, a body with a CV is refused.
   */
  readonly cv?: unknown;
}

/** A published Profile revision as stored, with its persisted Locales. */
export interface ProfileRevisionSource extends ProfileWorkingCopySource {
  readonly availableLocales: unknown;
}

export type ProfileRenderModelRefusalReason =
  | "unsupported_schema_version"
  | "invalid_source"
  | "not_publishable"
  | "inconsistent_availability"
  | "invalid_model";

export type ProfileRenderModelResult =
  | {
      readonly ok: true;
      readonly model: ProfileRenderModel;
      /** The featured Projects' item ids, in the Owner's order. */
      readonly featured: readonly string[];
    }
  | {
      readonly ok: false;
      readonly reason: ProfileRenderModelRefusalReason;
      readonly issues: readonly RenderModelIssue[];
    };

/** The only well-formed persisted availabilities: English always first. */
const CANONICAL_AVAILABILITIES: readonly (readonly Locale[])[] = [
  ["en"],
  ["en", "uk"],
];

/**
 * The path segments an issue may carry: the source keys, the Profile field
 * names, the Locales and the render-model keys. None is content.
 */
const PATH_SEGMENTS: ReadonlySet<string> = new Set([
  "schemaVersion",
  "body",
  "governance",
  "availableLocales",
  "name",
  "professionalTitle",
  "introduction",
  "email",
  "githubUrl",
  "linkedinUrl",
  // Story 13.3: the new body fields, their nested keys and the model's.
  "primaryExpertise",
  "experience",
  "id",
  "roleTitle",
  "period",
  "start",
  "end",
  "year",
  "month",
  "summary",
  "employerDisclosure",
  "employerName",
  "employerDescriptor",
  "employer",
  "skills",
  "education",
  "institution",
  "qualification",
  "ndaSensitive",
  "featuredProjects",
  "type",
  "content",
  "marks",
  "attrs",
  ...LOCALES,
  "kind",
  "contact",
  "github",
  "linkedin",
  "href",
  "text",
  "locales",
  "lang",
  "fallback",
  "assetId",
  "alt",
  "decorative",
  "illustrative",
  "width",
  "align",
  "media",
  "cv",
  "sha256",
  "bytes",
]);

function refuse(
  reason: ProfileRenderModelRefusalReason,
  issues: readonly RenderModelIssue[],
): ProfileRenderModelResult {
  return { ok: false, reason, issues };
}

const sanitize = (issue: {
  readonly path?: unknown;
  readonly code?: unknown;
}) => sanitizeIssue(issue, PATH_SEGMENTS);

/** The schema version, the save tier (strict) and the publish tier. */
function validateSource(
  source: ProfileWorkingCopySource,
):
  | { readonly ok: true; readonly content: ProfilePublish }
  | { readonly ok: false; readonly refusal: ProfileRenderModelResult } {
  if (source.schemaVersion !== PROFILE_BODY_SCHEMA_VERSION) {
    return {
      ok: false,
      refusal: refuse("unsupported_schema_version", [
        { path: ["schemaVersion"], code: "invalid_value" },
      ]),
    };
  }
  const saved = profileSaveSchema.safeParse({
    body: source.body,
    governance: source.governance,
  });
  if (!saved.success) {
    return {
      ok: false,
      refusal: refuse("invalid_source", saved.error.issues.map(sanitize)),
    };
  }
  const published = profilePublishSchema.safeParse(saved.data);
  if (!published.success) {
    return {
      ok: false,
      refusal: refuse("not_publishable", published.error.issues.map(sanitize)),
    };
  }
  return { ok: true, content: published.data };
}

/** A month as one comparable number. */
const monthIndex = ({ year, month }: { year: number; month: number }) =>
  year * 12 + (month - 1);

/**
 * Reverse-chronological order (Owner decision, 2026-12-20): ongoing entries
 * first, then by `end`, then by `start`, both descending; a tie keeps the
 * authored order (`Array.prototype.sort` is stable).
 */
function newestFirst(a: ProjectPeriod, b: ProjectPeriod): number {
  if (a.end === undefined || b.end === undefined) {
    if (a.end !== b.end) return a.end === undefined ? -1 : 1;
  } else if (monthIndex(a.end) !== monthIndex(b.end)) {
    return monthIndex(b.end) - monthIndex(a.end);
  }
  return monthIndex(b.start) - monthIndex(a.start);
}

/**
 * The public employer text: the name when Named, the descriptor (in the
 * page's source Locale) when Anonymized. Never both, never the other.
 */
function employerOf(entry: ExperienceEntry, from: Locale): string | undefined {
  return entry.employerDisclosure === "named"
    ? entry.employerName
    : entry.employerDescriptor?.[from];
}

/**
 * Maps the validated content explicitly, field by field, with whole-item
 * English Fallback for every Locale outside `available`, and builds each
 * contact's destination and visible text; then validates the result. The
 * model is the schema's parse output, sharing nothing with the input.
 */
function buildModel(
  { body }: ProfilePublish,
  available: readonly Locale[],
  { media, cv: storedCv }: Pick<ProfileWorkingCopySource, "media" | "cv">,
): ProfileRenderModelResult {
  // The publish tier guarantees every entry a period.
  const experience = [...(body.experience ?? [])].sort((a, b) =>
    newestFirst(a.period!, b.period!),
  );
  const page = (locale: Locale) => {
    // Whole-item: one source Locale for every field of the page.
    const from: Locale = available.includes(locale) ? locale : "en";
    return {
      lang: from,
      fallback: from !== locale,
      name: body.name?.[from],
      professionalTitle: body.professionalTitle?.[from],
      introduction: body.introduction?.[from],
      primaryExpertise: body.primaryExpertise?.[from],
      // Field by field: the id, the disclosure, an Anonymized name and the
      // descriptor of a Named entry have no key to travel in.
      experience: experience.map((entry) => ({
        roleTitle: entry.roleTitle?.[from],
        employer: employerOf(entry, from),
        period: entry.period,
        summary: entry.summary?.[from],
      })),
      skills: (body.skills ?? []).map((group) => ({
        name: group.name?.[from],
        skills: group.skills.map((skill) => skill[from]),
      })),
      education: (body.education ?? []).map((entry) => ({
        institution: entry.institution?.[from],
        qualification: entry.qualification?.[from],
        period: entry.period,
      })),
    };
  };
  const contact: Record<string, unknown> = {};
  if (body.email !== undefined) {
    contact.email = { href: mailtoHref(body.email), text: body.email };
  }
  if (body.githubUrl !== undefined) {
    contact.github = {
      href: body.githubUrl,
      text: contactProfileText(body.githubUrl),
    };
  }
  if (body.linkedinUrl !== undefined) {
    contact.linkedin = {
      href: body.linkedinUrl,
      text: contactProfileText(body.linkedinUrl),
    };
  }
  let cv: CvRef | undefined;
  if (body.cv !== undefined) {
    cv = cvRefSchema.safeParse(storedCv).data;
    if (cv?.sha256 !== body.cv.sha256) {
      return refuse("invalid_model", [{ path: ["cv"], code: "custom" }]);
    }
  }
  const locales = { en: page("en"), uk: page("uk") };
  const placed = pageMedia(locales, media);
  const result = profileRenderModelSchema.safeParse({
    kind: "profile",
    availableLocales: [...available],
    contact,
    locales,
    ...(placed === undefined ? {} : { media: placed }),
    ...(cv === undefined ? {} : { cv }),
  });
  if (!result.success) {
    return refuse("invalid_model", result.error.issues.map(sanitize));
  }
  return {
    ok: true,
    model: result.data,
    featured: body.featuredProjects ?? [],
  };
}

/**
 * The render model of the saved Working Copy (Profile Preview). Its
 * available Locales are the shared availability function's result (AD-6).
 */
export function buildProfileRenderModelFromWorkingCopy(
  source: ProfileWorkingCopySource,
): ProfileRenderModelResult {
  const validated = validateSource(source);
  if (!validated.ok) return validated.refusal;
  return buildModel(
    validated.content,
    profileAvailableLocales(validated.content.body),
    source,
  );
}

/**
 * The render model of a published revision. Its persisted available
 * Locales are authoritative (AD-6): exactly `["en"]` or `["en", "uk"]`
 * (`invalid_source` otherwise) and equal to the shared availability
 * function's result for the same body (`inconsistent_availability`).
 */
export function buildProfileRenderModelFromRevision(
  source: ProfileRevisionSource,
): ProfileRenderModelResult {
  const validated = validateSource(source);
  if (!validated.ok) return validated.refusal;
  const persisted: unknown = source.availableLocales;
  const canonical = CANONICAL_AVAILABILITIES.find(
    (locales) =>
      Array.isArray(persisted) &&
      persisted.length === locales.length &&
      locales.every((locale, index) => persisted[index] === locale),
  );
  if (canonical === undefined) {
    return refuse("invalid_source", [
      { path: ["availableLocales"], code: "invalid_value" },
    ]);
  }
  const computed = profileAvailableLocales(validated.content.body);
  if (
    computed.length !== canonical.length ||
    !canonical.every((locale, index) => computed[index] === locale)
  ) {
    return refuse("inconsistent_availability", [
      { path: ["availableLocales"], code: "custom" },
    ]);
  }
  return buildModel(validated.content, canonical, source);
}
