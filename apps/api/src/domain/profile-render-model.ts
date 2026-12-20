// The Profile render-model builder (story 13.1; AD-6, AD-19, AD-24): the
// single transformation from the Profile's stored content to render-model
// v1, shared by Profile Preview, the Project Preview's live identity and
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
import {
  LOCALES,
  PROFILE_BODY_SCHEMA_VERSION,
  contactProfileText,
  mailtoHref,
  profileAvailableLocales,
  profilePublishSchema,
  profileRenderModelSchema,
  profileSaveSchema,
  type Locale,
  type ProfilePublish,
  type ProfileRenderModel,
} from "@portfolio/contracts";
import { sanitizeIssue, type RenderModelIssue } from "./render-model-issues.js";

/** A Profile Working Copy as stored: every value untrusted. */
export interface ProfileWorkingCopySource {
  readonly schemaVersion: unknown;
  readonly body: unknown;
  readonly governance: unknown;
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
  | { readonly ok: true; readonly model: ProfileRenderModel }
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

/**
 * Maps the validated content explicitly, field by field, with whole-item
 * English Fallback for every Locale outside `available`, and builds each
 * contact's destination and visible text; then validates the result. The
 * model is the schema's parse output, sharing nothing with the input.
 */
function buildModel(
  { body }: ProfilePublish,
  available: readonly Locale[],
): ProfileRenderModelResult {
  const page = (locale: Locale) => {
    // Whole-item: one source Locale for every field of the page.
    const from: Locale = available.includes(locale) ? locale : "en";
    return {
      lang: from,
      fallback: from !== locale,
      name: body.name?.[from],
      professionalTitle: body.professionalTitle?.[from],
      introduction: body.introduction?.[from],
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
  const result = profileRenderModelSchema.safeParse({
    kind: "profile",
    availableLocales: [...available],
    contact,
    locales: { en: page("en"), uk: page("uk") },
  });
  if (!result.success) {
    return refuse("invalid_model", result.error.issues.map(sanitize));
  }
  return { ok: true, model: result.data };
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
  return buildModel(validated.content, canonical);
}
