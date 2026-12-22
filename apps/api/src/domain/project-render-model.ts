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
  ADR_PARTS,
  type AdrSection,
  LOCALES,
  PROJECT_BODY_SCHEMA_VERSION,
  PROJECT_FIELDS,
  type Locale,
  type ProjectBody,
  type ProjectPublish,
  type ProjectRenderModel,
  type RichText,
  adrLocale,
  caseStudyDetailLocale,
  projectAvailableLocales,
  projectHasCaseStudy,
  projectPublishSchema,
  projectRenderModelSchema,
  projectSaveSchema,
  richTextHasText,
  slugSchema,
} from "@portfolio/contracts";
import { readAdrNumbers, type AdrNumbers } from "./adr-numbers.js";
import { pageMedia } from "./render-media.js";
import { sanitizeIssue } from "./render-model-issues.js";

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
  /**
   * The number of every ADR of the body, by ADR id (story 14.2): the
   * registry's, and for a Preview the provisional ones. An ADR without a
   * number is refused (`invalid_source`).
   */
  readonly adrNumbers: unknown;
  /**
   * The media assets the body's images place (story 15.1). Without it, a body
   * with an image on a page is refused (`invalid_model`): the export passes
   * none, so it can never carry one before story 15.2.
   */
  readonly media?: unknown;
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

/**
 * The path segments an issue may carry: the source keys, the Project field
 * names and their entries' keys, the Locales, the rich-text node keys, the
 * period keys and the render-model keys. None is content: an unknown key's name never matches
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
  "adrNumbers",
  "id",
  "rationale",
  "adrId",
  "label",
  "url",
  "date",
  "context",
  "decision",
  "alternatives",
  "consequences",
  "caseStudy",
  "statement",
  "detail",
  "adr",
  "number",
  "attrs",
  "assetId",
  "alt",
  "decorative",
  "illustrative",
  "width",
  "align",
  "media",
]);

/** An issue sanitized against the Project's path segments. */
function sanitize(
  issue: { readonly path?: unknown; readonly code?: unknown },
  prefix: readonly string[] = [],
): ProjectRenderModelIssue {
  return sanitizeIssue(issue, PATH_SEGMENTS, prefix);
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
      readonly adrNumbers: AdrNumbers;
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
  // Every ADR of the body has its number (fail-closed: a live ADR the
  // registry does not know has no address).
  const numbers = readAdrNumbers(source.adrNumbers);
  if (
    numbers === undefined ||
    (published.data.body.adrs ?? []).some(
      ({ id }) => !Object.hasOwn(numbers, id),
    )
  ) {
    return {
      ok: false,
      refusal: refuse("invalid_source", [
        { path: ["adrNumbers"], code: "invalid_value" },
      ]),
    };
  }
  return {
    ok: true,
    content: published.data,
    slug: slug.data,
    adrNumbers: numbers,
  };
}

/** A rich text with visible text, or nothing (LR-3: no empty section). */
const visible = (doc: RichText | undefined) =>
  doc !== undefined && richTextHasText(doc) ? doc : undefined;

/** The object without its `undefined` values: an absent key stays absent. */
const present = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  );

/**
 * One Locale's case study, or `undefined` without one: the problem in the
 * page's language; a customized statement only on a Commercial Project; the
 * detail in its own language (one group, D3), absent without content. A
 * decision carries its ADR's number, never an id.
 */
function caseStudy(
  { body, governance }: ProjectPublish,
  from: Locale,
  adrNumbers: AdrNumbers,
) {
  if (!projectHasCaseStudy(body)) return undefined;
  const lang = caseStudyDetailLocale(body, from);
  const detail = present({
    lang,
    constraints: visible(body.constraints?.[lang]),
    architecture: visible(body.architecture?.[lang]),
    keyDecisions: (body.keyDecisions ?? []).map((item) =>
      present({
        title: item.title?.[lang],
        rationale: item.rationale?.[lang],
        adr: item.adrId === undefined ? undefined : adrNumbers[item.adrId],
      }),
    ),
    evidence: (body.evidence ?? []).map((row) => ({
      type: row.type,
      label: row.label?.[lang],
      url: row.url,
    })),
  });
  const hasDetail =
    detail.constraints !== undefined ||
    detail.architecture !== undefined ||
    (detail.keyDecisions as unknown[]).length > 0 ||
    (detail.evidence as unknown[]).length > 0;
  return present({
    problem: body.problem?.[from],
    statement:
      governance.evidenceLabel === "commercial"
        ? body.commercialStatement?.[from]
        : undefined,
    detail: hasDetail ? detail : undefined,
  });
}

/**
 * One Locale's ADRs by number, each whole in the Locale or in English,
 * whatever the rest of the Project's language (story 14.2).
 */
function adrs(
  body: ProjectBody,
  locale: Locale,
  slug: string,
  adrNumbers: AdrNumbers,
) {
  const page = (adr: AdrSection) => {
    const lang = adrLocale(adr, locale);
    const number = adrNumbers[adr.id];
    return {
      number,
      lang,
      route: { kind: "adr", locale, slug, number },
      title: adr.title?.[lang],
      date: adr.date,
      ...Object.fromEntries(ADR_PARTS.map((part) => [part, adr[part]?.[lang]])),
    };
  };
  return (body.adrs ?? []).map(page).sort((a, b) => a.number - b.number);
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
  adrNumbers: AdrNumbers,
  available: readonly Locale[],
  media: unknown,
): ProjectRenderModelResult {
  const { body, governance } = content;
  const page = (locale: Locale) => {
    // Whole-item: one source Locale for every field of the page.
    const from: Locale = available.includes(locale) ? locale : "en";
    return present({
      lang: from,
      fallback: from !== locale,
      route: { kind: "project", locale, slug },
      title: body.title?.[from],
      summary: body.summary?.[from],
      role: body.role?.[from],
      keyOutcomes: body.keyOutcomes?.[from],
      caseStudy: caseStudy(content, from, adrNumbers),
      adrs: adrs(body, locale, slug, adrNumbers),
    });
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
  const placed = pageMedia(candidate.locales, media);
  if (placed !== undefined) candidate.media = placed;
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
  const { content, slug, adrNumbers } = validated;
  return buildModel(
    content,
    slug,
    adrNumbers,
    projectAvailableLocales(content.body),
    source.media,
  );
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
  const { content, slug, adrNumbers } = validated;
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
  return buildModel(content, slug, adrNumbers, canonical, source.media);
}
