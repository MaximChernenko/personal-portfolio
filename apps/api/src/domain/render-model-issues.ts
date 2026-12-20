// Sanitized render-model builder issues (story 8.7; shared with the Profile
// builder, story 13.1). A refusal holds only a path whose segments are known
// field names or array indexes, anything else replaced by `"?"`, and a Zod 4
// issue code, anything else replaced by `"invalid"`: never a source value, a
// raw validation message or an unknown key's name. Pure and framework-free.

/** One sanitized issue. */
export interface RenderModelIssue {
  readonly path: readonly (string | number)[];
  readonly code: string;
}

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

function sanitizeSegment(
  segment: unknown,
  segments: ReadonlySet<string>,
): string | number {
  if (typeof segment === "number") {
    return Number.isSafeInteger(segment) && segment >= 0 ? segment : "?";
  }
  return typeof segment === "string" && segments.has(segment) ? segment : "?";
}

/**
 * Reduces any issue to its sanitized path (within `segments`, after
 * `prefix`) and code. Everything else Zod attaches (`message`, `input`,
 * `keys`, `values`, nested `errors`) is dropped unread.
 */
export function sanitizeIssue(
  issue: { readonly path?: unknown; readonly code?: unknown },
  segments: ReadonlySet<string>,
  prefix: readonly string[] = [],
): RenderModelIssue {
  const path = Array.isArray(issue.path) ? (issue.path as unknown[]) : [];
  return {
    path: [...prefix, ...path].map((segment) =>
      sanitizeSegment(segment, segments),
    ),
    code:
      typeof issue.code === "string" && ISSUE_CODES.has(issue.code)
        ? issue.code
        : "invalid",
  };
}
