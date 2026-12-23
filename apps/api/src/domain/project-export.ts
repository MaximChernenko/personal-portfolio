// The public export fold (story 9.6; AD-9, AD-24, R6, R8, R9; the Profile,
// export v2, story 13.1). Pure and framework-free: from the stored rows one
// snapshot read, it builds the export envelope or one failure, and imports
// only `@portfolio/contracts` and the domain directory.
//
// Fail-closed and all-or-nothing: the first failing check fails the whole
// export. A failure carries a reason from a closed list and, where one
// applies, the item and revision ids, never content, a builder issue, a
// validation message or a governance value. Every row is checked in the
// order given; the caller orders rows by item id, so the reported failure is
// deterministic.
import {
  EXPORT_SCHEMA_VERSION,
  PROFILE_SLUG,
  exportSchema,
  type Export,
  type ProfileRenderModel,
  type ProjectGovernance,
  type ProjectRenderModel,
} from "@portfolio/contracts";
import { effectiveSensitivity } from "./nda.js";
import { buildProfileRenderModelFromRevision } from "./profile-render-model.js";
import { buildProjectRenderModelFromRevision } from "./project-render-model.js";

/** The closed list of reasons an export fails for. */
export const EXPORT_FAILURE_REASONS = [
  "site_state_missing",
  "profile_missing",
  "live_revision_missing",
  "nda_snapshot_sensitive",
  "nda_effective_sensitive",
  "unsupported_schema_version",
  "invalid_source",
  "not_publishable",
  "inconsistent_availability",
  "invalid_model",
  "version_out_of_range",
  "duplicate_slug",
  "featured_project_missing",
  "invalid_envelope",
] as const;

export type ExportFailureReason = (typeof EXPORT_FAILURE_REASONS)[number];

/** Why an export failed: a reason and, where one applies, safe identifiers. */
export interface ExportFailure {
  readonly reason: ExportFailureReason;
  /** The item's `bigint` id as a decimal string. */
  readonly itemId?: string;
  /** The live revision's `bigint` id as a decimal string. */
  readonly revisionId?: string;
  /** The item a dangling reference names (`featured_project_missing`). */
  readonly targetItemId?: string;
}

/**
 * One live item as stored, values exactly as `pg` returns them: `bigint`
 * columns as decimal strings, `json` as parsed values, `text[]` as an array.
 * The revision columns are `null` when the live pointer names no revision of
 * the item (a LEFT JOIN that found none).
 */
export interface LiveProjectRow {
  readonly itemId: string;
  readonly liveContentVersion: string | null;
  readonly revisionId: string | null;
  readonly schemaVersion: unknown;
  readonly body: unknown;
  readonly governance: unknown;
  readonly slug: unknown;
  readonly availableLocales: unknown;
  readonly ndaEffectiveSensitive: unknown;
  /**
   * `content_item.first_published_at` (story 13.2): the Work order's
   * fallback for a Project without a period. Used for sorting only: it is
   * never part of a render model or the export.
   */
  readonly firstPublishedAt: Date | null;
  /** The item's registered ADR numbers, by ADR id (story 14.2). */
  readonly adrNumbers: unknown;
  /** The assets the live revision's images place (story 15.2). */
  readonly media: unknown;
}

/**
 * The live Profile as stored: the same columns as a live Project, without
 * the first-publish date (the Profile is not in the Work order) and ADRs.
 */
export type LiveProfileRow = Omit<
  LiveProjectRow,
  "firstPublishedAt" | "adrNumbers"
>;

export interface ProjectExportInput {
  /** `site_state.content_version`; `undefined` when the row is missing. */
  readonly contentVersion: string | undefined;
  /** The commit the API runs (`API_COMMIT_SHA`). */
  readonly commit: string;
  /** The live Profile; `null` when there is none. */
  readonly profile: LiveProfileRow | null;
  /** The live items, in a deterministic order. */
  readonly rows: readonly LiveProjectRow[];
}

export type ProjectExportResult =
  | { readonly ok: true; readonly export: Export }
  | { readonly ok: false; readonly failure: ExportFailure };

const DECIMAL = /^(0|[1-9][0-9]*)$/;
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** A non-negative decimal integer string as a `BigInt`; `undefined` otherwise. */
function decimal(value: unknown): bigint | undefined {
  return typeof value === "string" && DECIMAL.test(value)
    ? BigInt(value)
    : undefined;
}

function fail(
  reason: ExportFailureReason,
  row?: Pick<LiveProjectRow, "itemId" | "revisionId">,
): { readonly ok: false; readonly failure: ExportFailure } {
  if (row === undefined) return { ok: false, failure: { reason } };
  const failure: ExportFailure =
    row.revisionId === null
      ? { reason, itemId: row.itemId }
      : { reason, itemId: row.itemId, revisionId: row.revisionId };
  return { ok: false, failure };
}

/**
 * Whether stored governance is effectively NDA-sensitive. Only
 * `effectiveSensitivity` decides; a value it cannot read as an object (JSON
 * `null` or a primitive) is treated as sensitive.
 */
function sensitive(governance: unknown): boolean {
  if (typeof governance !== "object" || governance === null) return true;
  return effectiveSensitivity(governance as ProjectGovernance);
}

/** A built Project with the one stored value the Work order also reads. */
export interface WorkOrderEntry {
  readonly model: Pick<ProjectRenderModel, "slug" | "period">;
  readonly firstPublishedAt: Date | null;
}

/** A month as one comparable number: `year * 12 + month`. */
function monthIndex({ year, month }: { year: number; month: number }): number {
  return year * 12 + month;
}

/** `-1`, `0` or `1` for `b` before, level with or after `a`, newest first. */
function descending(a: number, b: number): number {
  if (a === b) return 0;
  return a > b ? -1 : 1;
}

/**
 * The Work order (story 13.2; 5.4 Owner Decision 3, PRD FR-24), the order of
 * `projects` in the export, which the site keeps:
 *
 * 1. Projects with a period before Projects without one;
 * 2. with a period: ongoing ones first, then the latest end month, then the
 *    latest start month;
 * 3. without a period: the first-publish date, newest first (an unknown date
 *    last); the date is never rendered or exported;
 * 4. ties by slug in code-unit order (slugs are ASCII, so code-point order).
 */
export function workOrder(a: WorkOrderEntry, b: WorkOrderEntry): number {
  const pa = a.model.period;
  const pb = b.model.period;
  if (pa !== undefined && pb === undefined) return -1;
  if (pa === undefined && pb !== undefined) return 1;
  let order = 0;
  if (pa !== undefined && pb !== undefined) {
    const ongoingA = pa.end === undefined;
    const ongoingB = pb.end === undefined;
    if (ongoingA !== ongoingB) return ongoingA ? -1 : 1;
    if (pa.end !== undefined && pb.end !== undefined) {
      order = descending(monthIndex(pa.end), monthIndex(pb.end));
    }
    if (order === 0) {
      order = descending(monthIndex(pa.start), monthIndex(pb.start));
    }
  } else {
    order = descending(
      a.firstPublishedAt?.getTime() ?? Number.NEGATIVE_INFINITY,
      b.firstPublishedAt?.getTime() ?? Number.NEGATIVE_INFINITY,
    );
  }
  if (order !== 0) return order;
  if (a.model.slug < b.model.slug) return -1;
  return a.model.slug > b.model.slug ? 1 : 0;
}

/**
 * The live Profile's render model, or the export's failure (story 13.1),
 * with the same checks as a live Project: the revision, the NDA snapshot and
 * `effectiveSensitivity` strictly `false`, the fixed slug, the builder, and
 * `1 ≤ live_content_version ≤ version`.
 */
function liveProfile(
  row: LiveProfileRow | null,
  version: bigint,
):
  | {
      readonly ok: true;
      readonly model: ProfileRenderModel;
      readonly featured: readonly string[];
    }
  | { readonly ok: false; readonly failure: ExportFailure } {
  if (row === null) return fail("profile_missing");
  if (row.revisionId === null) return fail("live_revision_missing", row);
  if (row.ndaEffectiveSensitive !== false) {
    return fail("nda_snapshot_sensitive", row);
  }
  if (effectiveSensitivity(row.governance, "profile", row.body)) {
    return fail("nda_effective_sensitive", row);
  }
  if (row.slug !== PROFILE_SLUG) return fail("invalid_source", row);
  const result = buildProfileRenderModelFromRevision({
    schemaVersion: row.schemaVersion,
    body: row.body,
    governance: row.governance,
    availableLocales: row.availableLocales,
    media: row.media,
  });
  if (!result.ok) return fail(result.reason, row);
  const live = decimal(row.liveContentVersion);
  if (live === undefined || live < 1n || live > version) {
    return fail("version_out_of_range", row);
  }
  return { ok: true, model: result.model, featured: result.featured };
}

/**
 * One live Project's render model from its stored revision, or the export's
 * failure: the revision exists; the stored NDA snapshot, then
 * `effectiveSensitivity` of the stored governance, are strictly `false`; and
 * the builder accepts it. The export and Profile Preview's featured Projects
 * (story 14.3) build a live Project here, so they show the same page or none.
 */
export function buildLiveProject(
  row: LiveProjectRow,
):
  | { readonly ok: true; readonly model: ProjectRenderModel }
  | { readonly ok: false; readonly failure: ExportFailure } {
  if (row.revisionId === null) return fail("live_revision_missing", row);
  if (row.ndaEffectiveSensitive !== false) {
    return fail("nda_snapshot_sensitive", row);
  }
  if (sensitive(row.governance)) return fail("nda_effective_sensitive", row);
  const result = buildProjectRenderModelFromRevision({
    schemaVersion: row.schemaVersion,
    body: row.body,
    governance: row.governance,
    slug: row.slug,
    availableLocales: row.availableLocales,
    adrNumbers: row.adrNumbers,
    media: row.media,
  });
  return result.ok
    ? { ok: true, model: result.model }
    : fail(result.reason, row);
}

/**
 * The export envelope from one snapshot's rows, or the first failure:
 *
 * 1. a missing `site_state` row is `site_state_missing`; a `contentVersion`
 *    that is not a safe integer is `version_out_of_range`;
 * 2. the live Profile (`liveProfile`): a missing one is `profile_missing`;
 * 3. per row, in order: `buildLiveProject` (`live_revision_missing`,
 *    `nda_snapshot_sensitive`, `nda_effective_sensitive`, or the builder's
 *    refusal reason, never its issues); `1 ≤ live_content_version ≤
 *    contentVersion` as `BigInt` (`version_out_of_range`);
 * 4. a repeated slug is `duplicate_slug` (naming the later row); the
 *    models in the Work order (`workOrder`);
 * 5. the Profile's featured Projects as slugs, in the Owner's order (story
 *    14.3); an id that is not one of the rows is `featured_project_missing`
 *    (naming the Profile and that id), never a shorter list;
 * 6. the envelope must pass `exportSchema` (`invalid_envelope`).
 */
export function buildProjectExport({
  contentVersion,
  commit,
  profile,
  rows,
}: ProjectExportInput): ProjectExportResult {
  if (contentVersion === undefined) return fail("site_state_missing");
  const version = decimal(contentVersion);
  if (version === undefined || version > MAX_SAFE) {
    return fail("version_out_of_range");
  }
  const profileModel = liveProfile(profile, version);
  if (!profileModel.ok) return profileModel;

  const built: {
    model: ProjectRenderModel;
    row: LiveProjectRow;
    firstPublishedAt: Date | null;
  }[] = [];
  for (const row of rows) {
    const result = buildLiveProject(row);
    if (!result.ok) return result;
    const live = decimal(row.liveContentVersion);
    if (live === undefined || live < 1n || live > version) {
      return fail("version_out_of_range", row);
    }
    built.push({
      model: result.model,
      row,
      firstPublishedAt: row.firstPublishedAt,
    });
  }

  const slugs = new Set<string>();
  for (const { model, row } of built) {
    if (slugs.has(model.slug)) return fail("duplicate_slug", row);
    slugs.add(model.slug);
  }
  built.sort(workOrder);

  const slugById = new Map(
    built.map(({ model, row }) => [row.itemId, model.slug]),
  );
  const featured: string[] = [];
  for (const id of profileModel.featured) {
    const slug = slugById.get(id);
    if (slug === undefined) {
      const missing = fail("featured_project_missing", profile ?? undefined);
      return {
        ok: false,
        failure: { ...missing.failure, targetItemId: id },
      };
    }
    featured.push(slug);
  }

  const parsed = exportSchema.safeParse({
    exportSchemaVersion: EXPORT_SCHEMA_VERSION,
    contentVersion: Number(version),
    commit,
    profile: profileModel.model,
    projects: built.map(({ model }) => model),
    featured,
  });
  // The Zod error is dropped unread: it may echo content.
  if (!parsed.success) return fail("invalid_envelope");
  return { ok: true, export: parsed.data };
}
