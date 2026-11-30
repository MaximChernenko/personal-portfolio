// The Project render-model builder (story 8.7; AD-6, AD-19, AD-24, R5, R9).
// The single transformation from one Project's stored content to render-model
// v1, shared by Preview (8.8) and the public export (9.6) so the two cannot
// drift. Pure and framework-free: it imports only `@portfolio/contracts`, and
// needs no database, network, clock, environment or randomness.
//
// Not an authorization (Owner D4). A built model proves only that its fields
// are on the public allowlist and well formed. It is never proof that the
// content may be disclosed publicly: choosing the source, authorizing the
// caller and gating NDA-sensitive or Commercial content stay with the
// consumer (D5). The builder makes no NDA decision and reads no NDA flag.
//
// Fail-closed: the first failing step answers a refusal holding only a
// reason and sanitized `{ path, code }` issues, never a source value, a raw
// validation message, an unknown key's name or a partial model. Bad data
// never throws.
import {
  LOCALES,
  PROJECT_BODY_SCHEMA_VERSION,
  PROJECT_FIELDS,
  type Locale,
  type ProjectPublish,
  type ProjectRenderModel,
  projectAvailableLocales,
  projectPublishSchema,
  projectRenderModelSchema,
  projectSaveSchema,
  slugSchema,
} from "@portfolio/contracts";

/**
 * A Working Copy as stored. Every value is untrusted: `body` and
 * `governance` are read from the database as stored, never re-validated by
 * the reader, and `slug` is supplied by the caller (Owner D1).
 */
export interface ProjectWorkingCopySource {
  readonly schemaVersion: unknown;
  readonly body: unknown;
  readonly governance: unknown;
  readonly slug: unknown;
}

/** A published revision as stored, with its persisted available Locales. */
export interface ProjectRevisionSource extends ProjectWorkingCopySource {
  readonly availableLocales: unknown;
}

export type ProjectRenderModelRefusalReason =
  | "unsupported_schema_version"
  | "invalid_source"
  | "not_publishable"
  | "inconsistent_availability"
  | "invalid_model";

/**
 * One sanitized issue: a path from the source root (or the model root for
 * `invalid_model`) whose segments are known field names or array indexes,
 * anything else replaced by `"?"`, and a Zod 4 issue code, anything else
 * replaced by `"invalid"`.
 */
export interface ProjectRenderModelIssue {
  readonly path: readonly (string | number)[];
  readonly code: string;
}

export type ProjectRenderModelResult =
  | { readonly ok: true; readonly model: ProjectRenderModel }
  | {
      readonly ok: false;
      readonly reason: ProjectRenderModelRefusalReason;
      readonly issues: readonly ProjectRenderModelIssue[];
    };

/** The only well-formed persisted availabilities: English always first. */
const CANONICAL_AVAILABILITIES: readonly (readonly Locale[])[] = [
  ["en"],
  ["en", "uk"],
];

/** Zod 4's issue codes (`zod/v4/core` `$ZodIssue`). */
const ISSUE_CODES: ReadonlySet<string> = new Set([
  "invalid_type",
  "too_big",
  "too_small",
  "invalid_format",
  "not_multiple_of",
  "unrecognized_keys",
  "invalid_union",
  "invalid_key",
  "invalid_element",
  "invalid_value",
  "custom",
]);

/**
 * The path segments an issue may carry: the source keys, the Project field
 * names, the Locales, the rich-text node keys, the period keys and the
 * render-model keys. None is content: an unknown key's name never matches
 * unless it is one of these fixed names.
 */
const PATH_SEGMENTS: ReadonlySet<string> = new Set([
  "schemaVersion",
  "body",
  "governance",
  "slug",
  "availableLocales",
  ...Object.keys(PROJECT_FIELDS),
  ...LOCALES,
  "type",
  "content",
  "text",
  "start",
  "end",
  "year",
  "month",
  "kind",
  "technologies",
  "period",
  "locales",
  "lang",
  "fallback",
  "route",
  "locale",
  "title",
  "summary",
  "role",
  "keyOutcomes",
]);

function sanitizeSegment(segment: unknown): string | number {
  if (typeof segment === "number") {
    return Number.isSafeInteger(segment) && segment >= 0 ? segment : "?";
  }
  return typeof segment === "string" && PATH_SEGMENTS.has(segment)
    ? segment
    : "?";
}

/**
 * Reduces any issue to its sanitized path and code. Everything else Zod
 * attaches (`message`, `input`, `keys`, `values`, nested `errors`) is dropped
 * unread.
 */
function sanitize(
  issue: { readonly path?: unknown; readonly code?: unknown },
  prefix: readonly string[] = [],
): ProjectRenderModelIssue {
  const path = Array.isArray(issue.path) ? (issue.path as unknown[]) : [];
  return {
    path: [...prefix, ...path].map(sanitizeSegment),
    code:
      typeof issue.code === "string" && ISSUE_CODES.has(issue.code)
        ? issue.code
        : "invalid",
  };
}

function refuse(
  reason: ProjectRenderModelRefusalReason,
  issues: readonly ProjectRenderModelIssue[],
): ProjectRenderModelResult {
  return { ok: false, reason, issues };
}

/**
 * Steps 1–4, shared by both sources: the schema version, the slug, the save
 * tier (strict: an unknown key is refused, never stripped) and the publish
 * tier, each with the contracts schema itself.
 */
function validateSource(source: ProjectWorkingCopySource):
  | {
      readonly ok: true;
      readonly content: ProjectPublish;
      readonly slug: string;
    }
  | { readonly ok: false; readonly refusal: ProjectRenderModelResult } {
  if (source.schemaVersion !== PROJECT_BODY_SCHEMA_VERSION) {
    return {
      ok: false,
      refusal: refuse("unsupported_schema_version", [
        { path: ["schemaVersion"], code: "invalid_value" },
      ]),
    };
  }
  const slug = slugSchema.safeParse(source.slug);
  if (!slug.success) {
    return {
      ok: false,
      refusal: refuse(
        "invalid_source",
        slug.error.issues.map((issue) => sanitize(issue, ["slug"])),
      ),
    };
  }
  const saved = projectSaveSchema.safeParse({
    body: source.body,
    governance: source.governance,
  });
  if (!saved.success) {
    return {
      ok: false,
      refusal: refuse(
        "invalid_source",
        saved.error.issues.map((issue) => sanitize(issue)),
      ),
    };
  }
  const published = projectPublishSchema.safeParse(saved.data);
  if (!published.success) {
    return {
      ok: false,
      refusal: refuse(
        "not_publishable",
        published.error.issues.map((issue) => sanitize(issue)),
      ),
    };
  }
  return { ok: true, content: published.data, slug: slug.data };
}

/**
 * Steps 6–7: maps the validated content explicitly, field by field, with
 * whole-item English Fallback for every Locale outside `available`, then
 * validates the result. The returned model is the schema's parse output,
 * which Zod builds anew, so it shares no object or array with the input.
 */
function buildModel(
  content: ProjectPublish,
  slug: string,
  available: readonly Locale[],
): ProjectRenderModelResult {
  const { body, governance } = content;
  const page = (locale: Locale) => {
    // Whole-item: one source Locale for every field of the page.
    const from: Locale = available.includes(locale) ? locale : "en";
    return {
      lang: from,
      fallback: from !== locale,
      route: { kind: "project", locale, slug },
      title: body.title?.[from],
      summary: body.summary?.[from],
      role: body.role?.[from],
      keyOutcomes: body.keyOutcomes?.[from],
    };
  };
  const candidate: Record<string, unknown> = {
    kind: "project",
    slug,
    availableLocales: [...available],
    evidenceLabel: governance.evidenceLabel,
    // The one default: render-model v1 requires the list, the publish tier
    // does not.
    technologies: body.technologies ?? [],
  };
  // Only when authored: an absent period stays absent.
  if (body.period !== undefined) candidate.period = body.period;
  candidate.locales = { en: page("en"), uk: page("uk") };
  const result = projectRenderModelSchema.safeParse(candidate);
  if (!result.success) {
    return refuse(
      "invalid_model",
      result.error.issues.map((issue) => sanitize(issue)),
    );
  }
  return { ok: true, model: result.data };
}

/**
 * Builds the render model of a saved Working Copy. Its available Locales are
 * the shared availability function's result (AD-6). Refusals:
 * `unsupported_schema_version`, `invalid_source` (slug, save tier),
 * `not_publishable` (publish tier, Owner D2: no partial model) and
 * `invalid_model`.
 */
export function buildProjectRenderModelFromWorkingCopy(
  source: ProjectWorkingCopySource,
): ProjectRenderModelResult {
  const validated = validateSource(source);
  if (!validated.ok) return validated.refusal;
  const { content, slug } = validated;
  return buildModel(content, slug, projectAvailableLocales(content.body));
}

/**
 * Builds the render model of a published revision. Its persisted available
 * Locales are authoritative (AD-6, Owner D3): they must be `["en"]` or
 * `["en", "uk"]` exactly (`invalid_source` otherwise: a duplicate, an unknown
 * Locale, a missing English or a non-canonical order) and equal the shared
 * availability function's result for the same body
 * (`inconsistent_availability` otherwise). Other refusals as for a Working
 * Copy.
 */
export function buildProjectRenderModelFromRevision(
  source: ProjectRevisionSource,
): ProjectRenderModelResult {
  const validated = validateSource(source);
  if (!validated.ok) return validated.refusal;
  const { content, slug } = validated;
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
  const computed = projectAvailableLocales(content.body);
  if (
    computed.length !== canonical.length ||
    !canonical.every((locale, index) => computed[index] === locale)
  ) {
    return refuse("inconsistent_availability", [
      { path: ["availableLocales"], code: "custom" },
    ]);
  }
  return buildModel(content, slug, canonical);
}
