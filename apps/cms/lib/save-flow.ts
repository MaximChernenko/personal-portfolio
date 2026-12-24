// The editor's Save (story 8.3), as functions over an injected API, so each
// path is unit-tested without a browser. The component owns the state; this
// decides what one Save attempt sends and what its answer means.
//
// Rules (plan D11, D12 and the Owner's Build-start clarifications):
// - The If-Match is the ETag of the last confirmed load or Save; only a
//   confirmed 200/201, or the exact reconciliation below, replaces it.
// - Nothing retries on its own, and a failed Save never touches the form.
// - Known outcomes (401, 403, 404, 409, 422, 428, 429, the 503
//   `lock_timeout`) wrote nothing and are never reconciled. An unknown
//   outcome (no answer, another 5xx, an invalid body) is reconciled before
//   anything is repeated:
//   - Create: a POST is sent only after a list snapshot of the ids, and a
//     later attempt only reads the list again: exactly one new id whose
//     content equals what was sent is adopted; anything else is unresolved
//     and no POST is sent. Only the Owner's explicit [Create as a new
//     project] POSTs again (no exactly-once creation is claimed).
//   - PUT: the retry reuses the same If-Match with the current form. A 412
//     `saved_elsewhere` is followed by a GET: if the stored content equals a
//     payload whose outcome was unknown, that Save happened, and its ETag is
//     adopted; anything else is the stale-write conflict. Remote changes
//     are never overwritten.
//
// Story 8.5 adds Discard to the API and the 412's current ETag to the
// stale outcome; the conflict's actions live in lib/conflict-flow.ts and
// reuse `put`, `confirmable` and `refused` from here.
//
// Story 13.1: the flows are built from a content type's form
// (`saveFlowFor`, lib/form-kind.ts), so the Profile editor runs the same
// Save. The exports below are the Project's, bound to `PROJECT_FORM_KIND`,
// with their names, signatures and behaviour unchanged. The Profile always
// exists, so its Saves are always PUTs: the create path is the Project's.
import {
  jsonBodyBytes,
  projectItemSchema,
  projectListSchema,
  REQUEST_BODY_LIMIT_BYTES,
  type ContentState,
  type FieldError,
  type ItemNda,
  type NdaConfirmation,
  type PreconditionReason,
  type ProjectItem,
  type ProjectSave,
} from "@portfolio/contracts";
import { apiRequest, NO_CONTENT, type ApiResult } from "./api";
import type { Content, FieldIssueOf, FormKind, ItemOf } from "./form-kind";
import {
  contentEqual,
  EMPTY_CONTENT,
  PROJECT_FORM_KIND,
  type FieldId,
  type ProjectForm,
} from "./project-form";

/** What the editor last confirmed with the API: the baseline of "unsaved". */
export interface ConfirmedOf<C extends Content, F> {
  /** `null` until the first Save creates the item (Projects only). */
  readonly id: string | null;
  /** The If-Match of the next Save; `null` before the item exists. */
  readonly etag: string | null;
  readonly contentState: ContentState;
  readonly savedAt: string | null;
  /**
   * What a Publish of this version needs, and the live version's approval
   * (story 16.1), as the API decided them.
   */
  readonly nda: ItemNda;
  /** The stored body and governance, exactly as the API returned them. */
  readonly content: C;
  /** `toForm(content)`. */
  readonly form: F;
  /** A Project's permanent ADR numbers, by ADR id (story 14.2). */
  readonly adrNumbers?: Readonly<Record<string, number>>;
}

/** A Project's baseline. */
export type Confirmed = ConfirmedOf<ProjectSave, ProjectForm>;

/** A request body sent, and the form it was built from. */
export interface SentOf<C extends Content, F> {
  readonly payload: C;
  readonly form: F;
}

export type Sent = SentOf<ProjectSave, ProjectForm>;

/** A write whose outcome is unknown, kept until it is reconciled. */
export type UnknownOf<C extends Content, F> =
  | {
      readonly kind: "create";
      readonly sent: SentOf<C, F>;
      /** The list's ids just before the POST. */
      readonly before: readonly string[];
    }
  | {
      readonly kind: "put";
      /** The If-Match every retry reuses. */
      readonly ifMatch: string;
      /** Each payload sent with it whose outcome is unknown. */
      readonly sent: readonly SentOf<C, F>[];
    };

export type Unknown = UnknownOf<ProjectSave, ProjectForm>;

/** An editor's calls to the API for one item: read and the three writes. */
export interface ItemApi<C extends Content, I extends ItemOf<C> = ItemOf<C>> {
  read(id: string): Promise<ApiResult<I>>;
  save(id: string, ifMatch: string, payload: C): Promise<ApiResult<I>>;
  /** Discard Pending Changes (story 5.7): a bodyless POST with If-Match. */
  discard(id: string, ifMatch: string): Promise<ApiResult<I>>;
  /**
   * Publish the saved Working Copy (story 9.12): a POST with If-Match,
   * bodyless unless it carries the NDA checklist's confirmation (story 16.1).
   */
  publish(
    id: string,
    ifMatch: string,
    ndaConfirmation?: NdaConfirmation,
  ): Promise<ApiResult<I>>;
}

/** The Project editor's calls to the API: an item's, plus list, create, unpublish and delete. */
export interface EditorApi extends ItemApi<ProjectSave, ProjectItem> {
  list(): Promise<ApiResult<readonly string[]>>;
  create(payload: ProjectSave): Promise<ApiResult<ProjectItem>>;
  /** Unpublish (story 12.1): a bodyless POST with If-Match. */
  unpublish(id: string, ifMatch: string): Promise<ApiResult<ProjectItem>>;
  /** Delete (story 12.1): a DELETE with If-Match, answered without a body. */
  remove(id: string, ifMatch: string): Promise<ApiResult<null>>;
}

/** The real API, same-origin (lib/api.ts). */
export function httpEditorApi(fetchImpl: typeof fetch = fetch): EditorApi {
  return {
    async list() {
      const result = await apiRequest(
        { method: "GET", path: "/api/projects", schema: projectListSchema },
        fetchImpl,
      );
      return result.kind === "ok"
        ? { ...result, data: result.data.items.map((item) => item.id) }
        : result;
    },
    read: (id) =>
      apiRequest(
        {
          method: "GET",
          path: `/api/projects/${encodeURIComponent(id)}`,
          schema: projectItemSchema,
        },
        fetchImpl,
      ),
    create: (payload) =>
      apiRequest(
        {
          method: "POST",
          path: "/api/projects",
          schema: projectItemSchema,
          body: payload,
        },
        fetchImpl,
      ),
    save: (id, ifMatch, payload) =>
      apiRequest(
        {
          method: "PUT",
          path: `/api/projects/${encodeURIComponent(id)}`,
          schema: projectItemSchema,
          body: payload,
          headers: { "if-match": ifMatch },
        },
        fetchImpl,
      ),
    discard: (id, ifMatch) =>
      apiRequest(
        {
          method: "POST",
          path: `/api/projects/${encodeURIComponent(id)}/discard`,
          schema: projectItemSchema,
          headers: { "if-match": ifMatch },
        },
        fetchImpl,
      ),
    publish: (id, ifMatch, ndaConfirmation) =>
      apiRequest(
        {
          method: "POST",
          path: `/api/projects/${encodeURIComponent(id)}/publish`,
          schema: projectItemSchema,
          headers: { "if-match": ifMatch },
          ...(ndaConfirmation === undefined
            ? {}
            : { body: { ndaConfirmation } }),
        },
        fetchImpl,
      ),
    unpublish: (id, ifMatch) =>
      apiRequest(
        {
          method: "POST",
          path: `/api/projects/${encodeURIComponent(id)}/unpublish`,
          schema: projectItemSchema,
          headers: { "if-match": ifMatch },
        },
        fetchImpl,
      ),
    remove: (id, ifMatch) =>
      apiRequest(
        {
          method: "DELETE",
          path: `/api/projects/${encodeURIComponent(id)}`,
          schema: NO_CONTENT,
          headers: { "if-match": ifMatch },
        },
        fetchImpl,
      ),
  };
}

/** What one Save attempt ended in; `unknown` is the state to keep after it. */
export type SaveOutcomeOf<C extends Content, F, Id extends string> =
  /** Nothing to save: the form equals the confirmed content. */
  | { readonly kind: "clean" }
  /**
   * Confirmed: `confirmed` is the new baseline, and `sent` the form it was
   * built from (for `mergeAfterSave`).
   */
  | {
      readonly kind: "saved";
      readonly confirmed: ConfirmedOf<C, F>;
      readonly sent: F;
    }
  /** Refused by validation (the browser's or a 422): nothing was saved. */
  | {
      readonly kind: "invalid";
      readonly issues: readonly FieldIssueOf<Id>[];
      readonly unknown: UnknownOf<C, F> | null;
    }
  /**
   * 412: the item changed; nothing was saved. `etag` is the current
   * version's, from the 412 (`null` when it carried none).
   */
  | {
      readonly kind: "stale";
      readonly reason: PreconditionReason;
      readonly savedAt: string | null;
      readonly etag: string | null;
      readonly unknown: UnknownOf<C, F> | null;
    }
  /** 401: the session ended. */
  | { readonly kind: "expired"; readonly unknown: UnknownOf<C, F> | null }
  /** 404: the item no longer exists. */
  | { readonly kind: "not_found" }
  /**
   * Not saved, or not known to be: with `unknown` set, the next attempt
   * reconciles first.
   */
  | { readonly kind: "failed"; readonly unknown: UnknownOf<C, F> | null }
  /** A create's outcome is still unknown after reconciliation. */
  | { readonly kind: "unresolved"; readonly unknown: UnknownOf<C, F> }
  /**
   * The request body is over the API's limit: refused before sending
   * (`bytes` measured) or by a 413 (`bytes` null). Nothing was written.
   */
  | {
      readonly kind: "too_large";
      readonly bytes: number | null;
      readonly unknown: UnknownOf<C, F> | null;
    };

export type SaveOutcome = SaveOutcomeOf<ProjectSave, ProjectForm, FieldId>;

export interface SaveInputOf<C extends Content, F> {
  readonly form: F;
  readonly confirmed: ConfirmedOf<C, F>;
  readonly unknown: UnknownOf<C, F> | null;
  /**
   * `save`: Save, Try again and Check again. `create-new`: the Owner's
   * explicit [Create as a new project] after an unresolved create.
   */
  readonly mode: "save" | "create-new";
}

export type SaveInput = SaveInputOf<ProjectSave, ProjectForm>;

/** An item response the editor can confirm: a body and an ETag. */
export function confirmable<I>(
  result: ApiResult<I>,
): result is { kind: "ok"; data: I; etag: string } {
  return result.kind === "ok" && typeof result.etag === "string";
}

/** The create calls only the Project editor's API has. */
interface CreateApi<C extends Content> {
  list(): Promise<ApiResult<readonly string[]>>;
  create(payload: C): Promise<ApiResult<ItemOf<C>>>;
}

/**
 * The Save flow of one content type's form. `runSave` creates only through
 * an API with `list` and `create` (the Project's); every other Save is a PUT.
 */
export function saveFlowFor<C extends Content, F, Id extends string>(
  kind: FormKind<C, F, Id>,
) {
  type Outcome = SaveOutcomeOf<C, F, Id>;
  type UnknownState = UnknownOf<C, F>;

  /** A loaded or saved item, with its ETag. */
  function confirmedFrom(item: ItemOf<C>, etag: string): ConfirmedOf<C, F> {
    const content = { body: item.body, governance: item.governance } as C;
    return {
      id: item.id,
      etag,
      contentState: item.contentState,
      savedAt: item.savedAt,
      nda: item.nda,
      content,
      form: kind.toForm(content),
      ...(item.adrNumbers === undefined ? {} : { adrNumbers: item.adrNumbers }),
    };
  }

  /** After an unknown create: adopt only an unambiguous match. */
  async function reconcileCreate(
    unknown: Extract<UnknownState, { kind: "create" }>,
    api: ItemApi<C> & CreateApi<C>,
  ): Promise<Outcome> {
    const list = await api.list();
    if (list.kind === "unauthenticated") return { kind: "expired", unknown };
    if (list.kind !== "ok") return { kind: "unresolved", unknown };
    const added = list.data.filter((id) => !unknown.before.includes(id));
    if (added.length !== 1) return { kind: "unresolved", unknown };
    const item = await api.read(added[0]);
    if (item.kind === "unauthenticated") return { kind: "expired", unknown };
    if (!confirmable(item)) return { kind: "unresolved", unknown };
    const stored = { body: item.data.body, governance: item.data.governance };
    if (!contentEqual(stored, unknown.sent.payload)) {
      return { kind: "unresolved", unknown };
    }
    return {
      kind: "saved",
      confirmed: confirmedFrom(item.data, item.etag),
      sent: unknown.sent.form,
    };
  }

  /** A known refusal of a write: what to show; the unknown state is kept. */
  function refused(
    result: Exclude<ApiResult<ItemOf<C>>, { kind: "ok" }>,
    unknown: UnknownState | null,
  ): Outcome {
    switch (result.kind) {
      case "unauthenticated":
        return { kind: "expired", unknown };
      case "invalid":
        return {
          kind: "invalid",
          issues: kind.serverIssues(result.errors as readonly FieldError[]),
          unknown,
        };
      case "stale":
        return {
          kind: "stale",
          reason: result.reason,
          savedAt: result.savedAt,
          etag: result.etag,
          unknown,
        };
      case "not_found":
        return { kind: "not_found" };
      case "too_large":
        return { kind: "too_large", bytes: null, unknown };
      default:
        return { kind: "failed", unknown };
    }
  }

  /**
   * `keep`: the unknown state to keep when this create writes nothing (the
   * earlier unresolved create of a [Create as a new project]), so it is never
   * forgotten and a later plain Save still only reconciles.
   */
  async function create(
    sent: SentOf<C, F>,
    keep: UnknownState | null,
    api: ItemApi<C> & CreateApi<C>,
  ): Promise<Outcome> {
    // The snapshot first: without it an unknown outcome could never be
    // reconciled, so nothing is sent.
    const list = await api.list();
    if (list.kind === "unauthenticated")
      return { kind: "expired", unknown: keep };
    if (list.kind !== "ok") return { kind: "failed", unknown: keep };
    const result = await api.create(sent.payload);
    if (confirmable(result)) {
      return {
        kind: "saved",
        confirmed: confirmedFrom(result.data, result.etag),
        sent: sent.form,
      };
    }
    if (result.kind === "ok" || result.kind === "unavailable") {
      return {
        kind: "failed",
        unknown: { kind: "create", sent, before: list.data },
      };
    }
    return refused(result, keep);
  }

  /**
   * One PUT with `ifMatch`. With `unknown` set (a retry), a 412
   * `saved_elsewhere` is reconciled by an exact content match.
   */
  async function put(
    id: string,
    sent: SentOf<C, F>,
    ifMatch: string,
    unknown: Extract<UnknownState, { kind: "put" }> | null,
    api: ItemApi<C>,
  ): Promise<Outcome> {
    const result = await api.save(id, ifMatch, sent.payload);
    if (confirmable(result)) {
      return {
        kind: "saved",
        confirmed: confirmedFrom(result.data, result.etag),
        sent: sent.form,
      };
    }
    if (result.kind === "ok" || result.kind === "unavailable") {
      return {
        kind: "failed",
        unknown: {
          kind: "put",
          ifMatch,
          sent: [...(unknown?.sent ?? []), sent],
        },
      };
    }
    if (
      result.kind === "stale" &&
      result.reason === "saved_elsewhere" &&
      unknown !== null
    ) {
      // Was it our own earlier Save? Only an exact content match says so.
      const current = await api.read(id);
      if (current.kind === "unauthenticated") {
        return { kind: "expired", unknown };
      }
      if (!confirmable(current)) return { kind: "failed", unknown };
      const stored = {
        body: current.data.body,
        governance: current.data.governance,
      };
      const match = unknown.sent.find((entry) =>
        contentEqual(stored, entry.payload),
      );
      if (match !== undefined) {
        return {
          kind: "saved",
          confirmed: confirmedFrom(current.data, current.etag),
          sent: match.form,
        };
      }
    }
    return refused(result, unknown);
  }

  /** One Save attempt. Never throws; never retries. */
  async function runSave(
    { form, confirmed, unknown, mode }: SaveInputOf<C, F>,
    api: ItemApi<C> & Partial<CreateApi<C>>,
  ): Promise<Outcome> {
    const creator =
      api.list !== undefined && api.create !== undefined
        ? (api as ItemApi<C> & CreateApi<C>)
        : null;
    if (mode === "save" && unknown?.kind === "create") {
      return creator === null
        ? { kind: "unresolved", unknown }
        : reconcileCreate(unknown, creator);
    }
    const pending = mode === "create-new" ? null : unknown;
    if (
      pending === null &&
      mode === "save" &&
      kind.formsEqual(form, confirmed.form)
    ) {
      return { kind: "clean" };
    }
    const payload = kind.toPayload(form, confirmed);
    const issues = kind.validateForm(form, payload);
    // Nothing is sent: an unresolved create stays unresolved.
    if (issues.length > 0) return { kind: "invalid", issues, unknown };
    // The exact body `fetch` would send, against the API's limit: a request
    // the server would refuse is never sent.
    const bytes = jsonBodyBytes(payload);
    if (bytes > REQUEST_BODY_LIMIT_BYTES) {
      return { kind: "too_large", bytes, unknown };
    }
    const sent = { payload, form };
    if (
      confirmed.id === null ||
      confirmed.etag === null ||
      mode === "create-new"
    ) {
      if (creator === null) return { kind: "failed", unknown };
      return create(sent, mode === "create-new" ? unknown : null, creator);
    }
    const ifMatch = pending?.kind === "put" ? pending.ifMatch : confirmed.etag;
    return put(
      confirmed.id,
      sent,
      ifMatch,
      pending?.kind === "put" ? pending : null,
      api,
    );
  }

  return { confirmedFrom, refused, put, runSave };
}

const project = saveFlowFor(PROJECT_FORM_KIND);

/** A loaded or saved Project, with its ETag. */
export const confirmedFrom: (item: ProjectItem, etag: string) => Confirmed =
  project.confirmedFrom;

/** The baseline of a Project not created yet. */
export const NEW_PROJECT: Confirmed = {
  id: null,
  etag: null,
  contentState: "draft",
  savedAt: null,
  // Never asked: a Publish needs a saved item, whose answer replaces this.
  nda: { review: "none", confirmedAt: null },
  content: EMPTY_CONTENT,
  form: PROJECT_FORM_KIND.toForm(EMPTY_CONTENT),
};

/** A known refusal of a Project write (see `saveFlowFor`). */
export const refused: (
  result: Exclude<ApiResult<ProjectItem>, { kind: "ok" }>,
  unknown: Unknown | null,
) => SaveOutcome = project.refused;

/** One Project PUT (see `saveFlowFor`). */
export const put: (
  id: string,
  sent: Sent,
  ifMatch: string,
  unknown: Extract<Unknown, { kind: "put" }> | null,
  api: EditorApi,
) => Promise<SaveOutcome> = project.put;

/** One Project Save attempt. Never throws; never retries. */
export const runSave: (
  input: SaveInput,
  api: EditorApi,
) => Promise<SaveOutcome> = project.runSave;
