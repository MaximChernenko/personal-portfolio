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
}

/** The live Profile as stored: the same columns as a live Project. */
export type LiveProfileRow = LiveProjectRow;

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
  row?: LiveProjectRow,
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

/** Code-unit order; slugs are ASCII, so this is code-point order (Owner D6). */
function bySlug(a: ProjectRenderModel, b: ProjectRenderModel): number {
  if (a.slug < b.slug) return -1;
  return a.slug > b.slug ? 1 : 0;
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
  | { readonly ok: true; readonly model: ProfileRenderModel }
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
  });
  if (!result.ok) return fail(result.reason, row);
  const live = decimal(row.liveContentVersion);
  if (live === undefined || live < 1n || live > version) {
    return fail("version_out_of_range", row);
  }
  return { ok: true, model: result.model };
}

/**
 * The export envelope from one snapshot's rows, or the first failure:
 *
 * 1. a missing `site_state` row is `site_state_missing`; a `contentVersion`
 *    that is not a safe integer is `version_out_of_range`;
 * 2. the live Profile (`liveProfile`): a missing one is `profile_missing`;
 * 3. per row, in order: a live pointer without its revision is
 *    `live_revision_missing`; the stored NDA snapshot, then
 *    `effectiveSensitivity` of the stored governance, must be strictly
 *    `false` (`nda_snapshot_sensitive`, `nda_effective_sensitive`); the
 *    render-model builder on the stored values (its refusal reason, never its
 *    issues); `1 ≤ live_content_version ≤ contentVersion` as `BigInt`
 *    (`version_out_of_range`);
 * 4. the models ordered by slug; a repeated slug is `duplicate_slug`;
 * 5. the envelope must pass `exportSchema` (`invalid_envelope`).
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

  const built: { model: ProjectRenderModel; row: LiveProjectRow }[] = [];
  for (const row of rows) {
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
    });
    if (!result.ok) return fail(result.reason, row);
    const live = decimal(row.liveContentVersion);
    if (live === undefined || live < 1n || live > version) {
      return fail("version_out_of_range", row);
    }
    built.push({ model: result.model, row });
  }

  built.sort((a, b) => bySlug(a.model, b.model));
  for (let index = 1; index < built.length; index += 1) {
    if (built[index].model.slug === built[index - 1].model.slug) {
      return fail("duplicate_slug", built[index].row);
    }
  }

  const parsed = exportSchema.safeParse({
    exportSchemaVersion: EXPORT_SCHEMA_VERSION,
    contentVersion: Number(version),
    commit,
    profile: profileModel.model,
    projects: built.map(({ model }) => model),
  });
  // The Zod error is dropped unread: it may echo content.
  if (!parsed.success) return fail("invalid_envelope");
  return { ok: true, export: parsed.data };
}
