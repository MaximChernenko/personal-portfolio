// Dynamic validation, the CMS standard for every form (refinement
// 2026-12-20; EXPERIENCE.md "Validation"): nothing is shown while the Owner
// first types; a failed attempt (Save, Publish, Sign in) shows its errors;
// from then on each field it flagged is checked again on every change,
// browser-side, with the same rules the attempt used:
//
// - a field that became valid loses its error at once (its message, its
//   `aria-invalid`, its line in the error summary, every count);
// - a field still invalid shows its current error, which may be another
//   rule's (a value too long after one that was missing);
// - a field edited since the attempt, and every field whose rules depend on
//   it (`FormKind.dependentFields`: Employer disclosure → Employer name;
//   a period's start, end and Ongoing), shows its current error too, so an
//   error the edit causes appears at once (refinement 2026-12-21);
// - a field neither flagged nor edited (an untouched new entry) shows
//   nothing until the next attempt;
// - an error the browser cannot check (a server-only 422, a refusal) is
//   kept until the next attempt: it is never cleared by typing;
// - a field that no longer exists (a removed entry) takes its error with it.
//
// No request is sent while typing: the checks are the contracts' schemas,
// run on the payload the next attempt would send. The server stays the
// authority; its answer to the next attempt replaces all of this.
import type { RichText } from "@portfolio/contracts";
import type {
  Content,
  FieldErrorsOf,
  FieldIssueOf,
  FormKind,
} from "./form-kind";
import { errorCountOf } from "./form-kind";
import { contentEqual, richTextIsBlank } from "./project-form";
import { publishFlowFor } from "./publish-flow";

/** Which rules an attempt applied: Save's, or Save's and Publish's. */
export type ValidationTier = "save" | "publish";

/** A failed attempt, as the editor keeps it until the next one. */
export interface ValidationAttempt<Id extends string> {
  /** A new key per attempt: the summary is re-rendered (and takes focus). */
  readonly key: number;
  readonly tier: ValidationTier;
  /** What the attempt found, one message per field, in form order. */
  readonly found: FieldErrorsOf<Id>;
  /** The fields (and form-level messages) the browser's check also found. */
  readonly live: ReadonlySet<Id>;
  readonly liveGeneral: ReadonlySet<string>;
  /**
   * The attempt opened the error summary: more than one problem, or any
   * field problem at Publish. It then stays until nothing is left to fix,
   * even when one problem remains.
   */
  readonly summary: boolean;
  /** The form as it was at the attempt: what counts as edited since. */
  readonly form: Readonly<Record<string, unknown>>;
}

/**
 * A failed attempt: what it `found`, and the browser's check of the same
 * form at that moment, which decides what can be re-checked later.
 */
export function validationAttempt<Id extends string>(
  key: number,
  tier: ValidationTier,
  found: FieldErrorsOf<Id>,
  check: FieldErrorsOf<Id>,
  form: Readonly<Record<string, unknown>> = {},
): ValidationAttempt<Id> {
  return {
    key,
    tier,
    found,
    form,
    live: new Set(
      [...found.byField.keys()].filter((id) => check.byField.has(id)),
    ),
    liveGeneral: new Set(
      found.general.filter((message) => check.general.includes(message)),
    ),
    summary:
      errorCountOf(found) > 1 || (tier === "publish" && found.byField.size > 0),
  };
}

/** A value that stands for nothing entered (a new entry's empty input). */
function isBlankValue(value: unknown): boolean {
  if (value === undefined || value === null || value === false) return true;
  if (typeof value === "string") return /^\s*$/u.test(value);
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object" && "type" in value) {
    return richTextIsBlank(value as RichText);
  }
  return false;
}

/**
 * The fields edited between the attempt's form and `form`, with the fields
 * whose rules depend on them. A field the attempt's form did not have (a
 * new entry's) counts only once it holds a value, so an untouched new entry
 * is never checked early.
 */
export function editedFields(
  before: Readonly<Record<string, unknown>>,
  form: Readonly<Record<string, unknown>>,
  dependents: (field: string) => readonly string[] = () => [],
): Set<string> {
  const edited = new Set<string>();
  for (const [field, value] of Object.entries(form)) {
    const changed =
      field in before
        ? !contentEqual(value, before[field])
        : !isBlankValue(value);
    if (!changed) continue;
    edited.add(field);
    for (const dependent of dependents(field)) edited.add(dependent);
  }
  return edited;
}

/**
 * The issues to show now: each field the attempt flagged, with the
 * browser's current message for it (none when it is valid now), or the
 * attempt's own message when the browser cannot check it; and each `edited`
 * field (`editedFields`) with its current error. The caller groups them in
 * its current field order, which drops fields that no longer exist.
 */
export function currentIssues<Id extends string>(
  attempt: ValidationAttempt<Id>,
  check: FieldErrorsOf<Id>,
  edited: ReadonlySet<string> = new Set(),
): FieldIssueOf<Id>[] {
  const issues: FieldIssueOf<Id>[] = [];
  for (const [field, message] of check.byField) {
    if (!attempt.found.byField.has(field) && edited.has(field)) {
      issues.push({ field, message });
    }
  }
  for (const [field, message] of attempt.found.byField) {
    if (!attempt.live.has(field)) {
      issues.push({ field, message });
      continue;
    }
    const now = check.byField.get(field);
    if (now !== undefined) issues.push({ field, message: now });
  }
  for (const message of attempt.found.general) {
    if (!attempt.liveGeneral.has(message) || check.general.includes(message)) {
      issues.push({ field: null, message });
    }
  }
  return issues;
}

/**
 * The browser-side check of a content type's form at a tier: the Save
 * rules on the payload a Save would send, plus the publish tier on it for
 * a Publish attempt (what Publish would check once this is saved).
 */
export function liveCheckFor<C extends Content, F, Id extends string>(
  kind: FormKind<C, F, Id>,
) {
  const { checkPublishable } = publishFlowFor(kind);
  return (
    tier: ValidationTier,
    form: F,
    loaded: { readonly content: C; readonly form: F },
  ): FieldIssueOf<Id>[] => {
    const payload = kind.toPayload(form, loaded);
    const issues = kind.validateForm(form, payload);
    return tier === "save" ? issues : [...issues, ...checkPublishable(payload)];
  };
}

/**
 * The fields edited since `attempt` on `form`, with their dependents in
 * the content type's rules (`FormKind.dependentFields`).
 */
export function editedSinceFor<C extends Content, F, Id extends string>(
  kind: FormKind<C, F, Id>,
) {
  return (attempt: ValidationAttempt<Id>, form: F): Set<string> =>
    editedFields(
      attempt.form,
      form as Readonly<Record<string, unknown>>,
      (field) => kind.dependentFields?.(field) ?? [],
    );
}

/** How many of `errors` are inside one entry (`‹prefix›…`): a card's count. */
export function errorsWithin(
  errors: ReadonlyMap<string, string>,
  prefix: string,
): number {
  let count = 0;
  for (const field of errors.keys()) if (field.startsWith(prefix)) count += 1;
  return count;
}
