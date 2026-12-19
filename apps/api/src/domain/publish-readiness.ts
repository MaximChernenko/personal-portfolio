// Publish readiness (story 5.8): whether a Project's Working Copy passes the
// publish tier (AD-6, R3, FR-26). Every rule comes from the contracts publish
// schema; this module adds, removes and reorders none, and never converts or
// defaults a value. Framework-free: it imports only `@portfolio/contracts`.
import {
  profilePublishSchema,
  projectPublishSchema,
  type ProfileSave,
  type ProjectSave,
} from "@portfolio/contracts";

/**
 * A publish-tier issue as Zod reports it: `path` from the Working Copy root
 * (`["body", "title", "en"]`, `["governance", "evidenceLabel"]`) and
 * `message`. Structurally the HTTP adapter's `ValidationIssue`, which the
 * domain must not import.
 */
export interface ReadinessIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

export type PublishReadiness =
  | { readonly ready: true }
  | { readonly ready: false; readonly issues: readonly ReadinessIssue[] };

/**
 * Checks a Working Copy (`{ body, governance }`) against the publish tier:
 * required English Tier-1 fields, a required Evidence Label, period order and
 * the save-tier rules re-run, since stored content is never re-validated on
 * read. Missing Ukrainian values never fail it.
 *
 * Call site: Publish (epic 9, story 9.5), inside its transaction, after the
 * `If-Match` check against the locked row and on the Working Copy read under
 * that lock; on `ready: false` it rolls back and answers
 * `sendValidationProblem(reply, issues)`. `ready` is not an NDA clearance: the
 * NDA/Commercial 409 and the rest of AD-10 run after this check.
 *
 * `schema` exists only so tests can inject a fixture; production callers omit
 * it.
 */
export function checkProjectPublishReadiness(
  workingCopy: ProjectSave,
  schema: typeof projectPublishSchema = projectPublishSchema,
): PublishReadiness {
  const parsed = schema.safeParse(workingCopy);
  if (parsed.success) return { ready: true };
  return {
    ready: false,
    issues: parsed.error.issues.map(({ path, message }) => ({
      path,
      message,
    })),
  };
}

/**
 * The same check for the Profile's Working Copy (story 13.1): the Profile
 * publish tier (the English name, professional title and introduction, and
 * the save-tier rules re-run). Called by Profile Publish inside its
 * transaction, like the Project's.
 */
export function checkProfilePublishReadiness(
  workingCopy: ProfileSave,
): PublishReadiness {
  const parsed = profilePublishSchema.safeParse(workingCopy);
  if (parsed.success) return { ready: true };
  return {
    ready: false,
    issues: parsed.error.issues.map(({ path, message }) => ({
      path,
      message,
    })),
  };
}
