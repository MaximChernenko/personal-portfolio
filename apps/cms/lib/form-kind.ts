// What the editor flows need to know about one content type's form (story
// 13.1): how stored content becomes the form and back, the browser-side
// Save validation, which field an API path names, and the publish tier. The
// Save, conflict and Publish flows (save-flow.ts, conflict-flow.ts,
// publish-flow.ts) are built from one `FormKind`; the Project's is
// `PROJECT_FORM_KIND` (project-form.ts), the Profile's `PROFILE_FORM_KIND`
// (profile-form.ts). No registry: each editor uses its own.
import type { ContentState, FieldError } from "@portfolio/contracts";

/** A Working Copy as the API stores it: body and governance. */
export interface Content {
  readonly body: unknown;
  readonly governance: unknown;
}

/** An item as the API returns it, for the content `C`. */
export interface ItemOf<C extends Content> {
  readonly id: string;
  readonly contentState: ContentState;
  readonly body: C["body"];
  readonly governance: C["governance"];
  readonly savedAt: string | null;
  /** A Project's permanent ADR numbers, by ADR id (story 14.2). */
  readonly adrNumbers?: Readonly<Record<string, number>>;
}

/** One problem to show: on its field, or (`field: null`) for the form. */
export interface FieldIssueOf<Id extends string> {
  readonly field: Id | null;
  readonly message: string;
}

/** A path from the request body's root, as Zod and the API report it. */
export type IssuePath = readonly (string | number)[];

export interface FormKind<C extends Content, F, Id extends string> {
  /** The form showing stored content. */
  toForm(content: C): F;
  /**
   * The Save request body: changed units from the form, unchanged ones
   * exactly as loaded (lossless).
   */
  toPayload(form: F, loaded: { readonly content: C; readonly form: F }): C;
  /** The issues that block a Save, browser-side. */
  validateForm(form: F, payload: C): FieldIssueOf<Id>[];
  formsEqual(a: F, b: F): boolean;
  /** A 422's field errors as issues. */
  serverIssues(errors: readonly FieldError[]): FieldIssueOf<Id>[];
  /** The field a body path belongs to, or `null`. */
  fieldOfPath(path: IssuePath): Id | null;
  /** The type's publish tier from the contracts. */
  readonly publishSchema: {
    safeParse(value: unknown):
      | { readonly success: true }
      | {
          readonly success: false;
          readonly error: {
            readonly issues: readonly {
              readonly path: readonly PropertyKey[];
              readonly message: string;
            }[];
          };
        };
  };
  /** A publish-tier message (the contracts' text) as Draft copy. */
  publishMessage(text: string): string;
  /**
   * The 409 `nda_publish_blocked` refusal, when the type words it its own
   * way (the Profile, story 13.3); the Project's by default.
   */
  readonly ndaBlockedMessage?: string;
  /**
   * The fields whose rules depend on `field` (refinement 2026-12-21): an
   * edit to `field` re-checks them too after a failed attempt
   * (lib/live-errors.ts). None by default.
   */
  dependentFields?(field: string): readonly string[];
}

/** One message per field (the first), in form order, then form-level ones. */
export interface FieldErrorsOf<Id extends string> {
  readonly byField: ReadonlyMap<Id, string>;
  readonly general: readonly string[];
}

/** Groups issues by field, in `order` (the editor's field order). */
export function groupIssuesIn<Id extends string>(
  order: readonly Id[],
  issues: readonly FieldIssueOf<Id>[],
): FieldErrorsOf<Id> {
  const found = new Map<Id, string>();
  const general: string[] = [];
  for (const { field, message } of issues) {
    if (field === null) {
      if (!general.includes(message)) general.push(message);
    } else if (!found.has(field)) {
      found.set(field, message);
    }
  }
  const byField = new Map<Id, string>();
  for (const field of order) {
    const message = found.get(field);
    if (message !== undefined) byField.set(field, message);
  }
  return { byField, general };
}

/** How many things the Owner has to fix. */
export const errorCountOf = (errors: FieldErrorsOf<string>) =>
  errors.byField.size + errors.general.length;
