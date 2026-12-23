// The NDA rule (story 9.5; the checklist's approvals, story 16.1; AD-9, FR-35
// to FR-37). The only place it lives: Publish, the export, the build's image
// route and the item reads all ask the functions here, and no other code, no
// SQL and no client decides it again. Framework-free: it imports only
// `@portfolio/contracts`.
//
// Two questions, kept apart:
//
// - `classifyContent`: what some content is. `clear`, `sensitive` (a review is
//   needed), or `unverifiable`: stored governance without the exact shape
//   Save writes, about which nothing can be known.
// - `judgeRevision`: whether one stored published revision may be public:
//   `clear`, `approved` (sensitive, with an approval of exactly this
//   revision), or `unverifiable`, which no checklist can settle.
import {
  isKnownNdaChecklistVersion,
  PROFILE_BODY_SCHEMA_VERSION,
  PROJECT_BODY_SCHEMA_VERSION,
  type NdaReview,
} from "@portfolio/contracts";

type ItemType = "project" | "profile";

export type ContentSensitivity = "clear" | "sensitive" | "unverifiable";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * What content with this stored governance is. The shapes are checked here
 * and not with the save tier's schemas: a rule tightened there later must not
 * make a revision published before it unverifiable.
 *
 * - A Project: only the keys `evidenceLabel` and `ndaSensitive`; the label is
 *   `personal` or `commercial`; the mark is a boolean, or absent on a
 *   Personal one; a Commercial one has it set. Then it is `sensitive` when
 *   marked. Its body does not matter.
 * - The Profile (story 13.3): `{}`, or `{ experience }` with exactly one
 *   `{ ndaSensitive: <boolean> }` per Experience entry of the body, keyed by
 *   the entry's id. Then it is `sensitive` when any entry is marked.
 *
 * Anything else is `unverifiable`.
 */
export function classifyContent(
  type: ItemType,
  governance: unknown,
  body: unknown,
): ContentSensitivity {
  if (!isRecord(governance)) return "unverifiable";
  return type === "profile"
    ? classifyProfile(governance, body)
    : classifyProject(governance);
}

const PROJECT_KEYS: readonly string[] = ["evidenceLabel", "ndaSensitive"];

function classifyProject(
  governance: Record<string, unknown>,
): ContentSensitivity {
  if (Object.keys(governance).some((key) => !PROJECT_KEYS.includes(key))) {
    return "unverifiable";
  }
  const { evidenceLabel, ndaSensitive } = governance;
  if (evidenceLabel === "commercial") {
    return ndaSensitive === true ? "sensitive" : "unverifiable";
  }
  if (evidenceLabel !== "personal") return "unverifiable";
  if (ndaSensitive === undefined || ndaSensitive === false) return "clear";
  return ndaSensitive === true ? "sensitive" : "unverifiable";
}

/** The body's Experience entry ids, or `undefined` when unreadable. */
function entryIds(body: unknown): string[] | undefined {
  if (!isRecord(body)) return undefined;
  const entries = body.experience;
  if (entries === undefined) return [];
  if (!Array.isArray(entries)) return undefined;
  const ids: string[] = [];
  for (const entry of entries as unknown[]) {
    if (!isRecord(entry) || typeof entry.id !== "string") return undefined;
    ids.push(entry.id);
  }
  return new Set(ids).size === ids.length ? ids : undefined;
}

function classifyProfile(
  governance: Record<string, unknown>,
  body: unknown,
): ContentSensitivity {
  if (Object.keys(governance).some((key) => key !== "experience")) {
    return "unverifiable";
  }
  const ids = entryIds(body);
  const flags =
    governance.experience === undefined ? {} : governance.experience;
  if (ids === undefined || !isRecord(flags)) return "unverifiable";
  if (Object.keys(flags).length !== ids.length) return "unverifiable";
  let sensitive = false;
  for (const id of ids) {
    const flag = Object.hasOwn(flags, id) ? flags[id] : undefined;
    if (
      !isRecord(flag) ||
      Object.keys(flag).length !== 1 ||
      typeof flag.ndaSensitive !== "boolean"
    ) {
      return "unverifiable";
    }
    sensitive ||= flag.ndaSensitive;
  }
  return sensitive ? "sensitive" : "clear";
}

/**
 * Whether content is effectively NDA-sensitive: anything not `clear`, so a
 * value that cannot be read counts as sensitive (fail-closed). The snapshot
 * each revision stores.
 */
export function effectiveSensitivity(
  governance: unknown,
  type: ItemType = "project",
  body?: unknown,
): boolean {
  return classifyContent(type, governance, body) !== "clear";
}

/** One published revision as stored, with its approval's checklist version. */
export interface StoredRevision {
  readonly schemaVersion: unknown;
  readonly body: unknown;
  readonly governance: unknown;
  /** `published_revision.nda_effective_sensitive`. */
  readonly ndaEffectiveSensitive: unknown;
  /**
   * `nda_confirmation.checklist_version` of exactly this revision. Absent or
   * `null` means it has no approval, so a reader that forgets it is refused.
   */
  readonly approvedChecklistVersion?: unknown;
}

/** Why a stored revision may not be public: the export's failure reasons. */
export type UnverifiableReason =
  | "nda_snapshot_sensitive"
  | "nda_effective_sensitive"
  | "invalid_source"
  | "unsupported_schema_version";

export type RevisionStanding =
  | { readonly kind: "clear" }
  | { readonly kind: "approved" }
  | { readonly kind: "unverifiable"; readonly reason: UnverifiableReason };

const SCHEMA_VERSIONS: Readonly<Record<ItemType, number>> = {
  project: PROJECT_BODY_SCHEMA_VERSION,
  profile: PROFILE_BODY_SCHEMA_VERSION,
};

/**
 * Whether one stored published revision may be public. `clear`: its content
 * is clear and its snapshot says so. `approved`: its content is sensitive, its
 * snapshot says so, and it has an approval of a known checklist version.
 * Everything else is `unverifiable`, whatever approval exists: a snapshot that
 * disagrees with the governance, governance that cannot be read, an unknown
 * schema version, or a sensitive revision without a valid approval.
 */
export function judgeRevision(
  type: ItemType,
  revision: StoredRevision,
): RevisionStanding {
  const { governance, ndaEffectiveSensitive: snapshot } = revision;
  const content = classifyContent(type, governance, revision.body);
  const knownSchema = revision.schemaVersion === SCHEMA_VERSIONS[type];
  if (snapshot === true) {
    return content === "sensitive" &&
      knownSchema &&
      isKnownNdaChecklistVersion(revision.approvedChecklistVersion)
      ? { kind: "approved" }
      : { kind: "unverifiable", reason: "nda_snapshot_sensitive" };
  }
  if (snapshot !== false) {
    return { kind: "unverifiable", reason: "nda_snapshot_sensitive" };
  }
  if (content !== "clear") {
    return {
      kind: "unverifiable",
      reason: onlyStrayKeys(type, governance)
        ? "invalid_source"
        : "nda_effective_sensitive",
    };
  }
  return knownSchema
    ? { kind: "clear" }
    : { kind: "unverifiable", reason: "unsupported_schema_version" };
}

/**
 * Whether a Project's governance would be clear without its unknown keys. The
 * export has always named that `invalid_source`, not an NDA failure.
 */
function onlyStrayKeys(type: ItemType, governance: unknown): boolean {
  return (
    type === "project" &&
    isRecord(governance) &&
    classifyProject(
      Object.fromEntries(
        Object.entries(governance).filter(([key]) =>
          PROJECT_KEYS.includes(key),
        ),
      ),
    ) === "clear"
  );
}

/**
 * What a Publish of `content` needs (`NdaReview`): `published` is the
 * standing of the item's last published revision and of its live one,
 * normally the same. Any of them unverifiable refuses the Publish; otherwise
 * the checklist is needed when the content is sensitive or a published
 * version was (FR-35).
 */
export function requiredReview(
  content: ContentSensitivity,
  published: readonly RevisionStanding[],
): NdaReview {
  if (
    content === "unverifiable" ||
    published.some(({ kind }) => kind === "unverifiable")
  ) {
    return "unverifiable";
  }
  if (content === "sensitive") return "content";
  return published.some(({ kind }) => kind === "approved")
    ? "previous_version"
    : "none";
}
