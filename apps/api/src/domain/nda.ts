// Effective NDA sensitivity (story 9.5; AD-9, R9, Owner D7; the Profile,
// story 13.1). The only place the rule lives: every gate that needs it calls
// `effectiveSensitivity`, and no other code recomputes it. Framework-free:
// it imports only `@portfolio/contracts`.
import type { ProjectGovernance } from "@portfolio/contracts";

/**
 * Whether content with this governance is effectively NDA-sensitive: its own
 * NDA flag is set OR it is not explicitly Personal. Only an Evidence Label of
 * exactly `personal` with `ndaSensitive` absent or `false` is not sensitive
 * (D7; Owner review 2026-11-29).
 *
 * Fail-closed on stored values the save tier would refuse (the live
 * revision's governance is read as stored, never re-validated): only an
 * absent or `false` flag clears it, and any label other than `personal`,
 * absent included, counts as Commercial, so a value written outside the API
 * (no label, a non-boolean flag, `"Commercial"`, `"client"`) blocks. A
 * Working Copy without a label never reaches this check: the publish tier
 * runs first and answers 422.
 *
 * Projects have no parent, so the governance is the item's own; the parent
 * walk of AD-9's signature arrives with the first content type that has one
 * (epic 14; story plan P3).
 */
export function effectiveSensitivity(governance: ProjectGovernance): boolean;
/**
 * The Profile (story 13.1; its Experience flags, story 13.3): governance
 * and the body's entry ids, both stored as read. Not sensitive only when
 * the governance is `{}` (or `{ experience: {} }`) and the body has no
 * Experience entries, or it holds exactly one `{ ndaSensitive: false }` per
 * entry, keyed by the entry's id. Anything else is NDA-sensitive
 * (fail-closed): a flag set, a flag of another shape, a flag without an
 * entry or an entry without one, duplicate or missing ids, another key, a
 * non-object, an array or JSON `null`, or a body it cannot read.
 */
export function effectiveSensitivity(
  governance: unknown,
  type: "profile",
  body: unknown,
): boolean;
export function effectiveSensitivity(
  governance: unknown,
  type: "project" | "profile" = "project",
  body?: unknown,
): boolean {
  if (type === "profile") return profileSensitivity(governance, body);
  return projectSensitivity(governance as ProjectGovernance);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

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

function profileSensitivity(governance: unknown, body: unknown): boolean {
  if (!isRecord(governance)) return true;
  const ids = entryIds(body);
  if (ids === undefined) return true;
  const keys = Object.keys(governance);
  if (keys.some((key) => key !== "experience")) return true;
  const flags = governance.experience ?? {};
  if (!isRecord(flags)) return true;
  const flagIds = Object.keys(flags);
  if (flagIds.length !== ids.length) return true;
  return ids.some((id) => {
    if (!Object.hasOwn(flags, id)) return true;
    const flag = flags[id];
    return (
      !isRecord(flag) ||
      Object.keys(flag).length !== 1 ||
      flag.ndaSensitive !== false
    );
  });
}

function projectSensitivity(governance: ProjectGovernance): boolean {
  const ownFlag =
    governance.ndaSensitive !== undefined && governance.ndaSensitive !== false;
  const personal = (governance.evidenceLabel as unknown) === "personal";
  return ownFlag || !personal;
}
