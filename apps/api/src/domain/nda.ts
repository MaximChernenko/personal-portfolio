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
 * The Profile (story 13.1): its governance is `{}` until the Experience
 * entries' own NDA flags arrive (13.3), and anything else, stored as read,
 * is NDA-sensitive (fail-closed): a key of any kind, a non-object, an array
 * or JSON `null`.
 */
export function effectiveSensitivity(
  governance: unknown,
  type: "profile",
): boolean;
export function effectiveSensitivity(
  governance: unknown,
  type: "project" | "profile" = "project",
): boolean {
  if (type === "profile") {
    return (
      typeof governance !== "object" ||
      governance === null ||
      Array.isArray(governance) ||
      Object.keys(governance).length > 0
    );
  }
  return projectSensitivity(governance as ProjectGovernance);
}

function projectSensitivity(governance: ProjectGovernance): boolean {
  const ownFlag =
    governance.ndaSensitive !== undefined && governance.ndaSensitive !== false;
  const personal = (governance.evidenceLabel as unknown) === "personal";
  return ownFlag || !personal;
}
