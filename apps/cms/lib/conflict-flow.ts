// The stale-write conflict and Discard Pending Changes in the editor (story
// 8.5; EXPERIENCE.md "Stale-write conflict", UX-H9; AD-5), as functions over
// the injected editor API, like `runSave`, so each path is unit-tested
// without a browser. The component owns the state and decides when a result
// may replace the form (plan D2, D4); these decide what one request sends
// and what its answer means.
//
// Rules (plan Boundaries, Owner Decisions D1–D3):
// - Nothing here clears, replaces or reloads the form, and nothing retries.
// - [Keep my version] sends the whole editor version (`toPayload` against the
//   loaded version) with the ETag of the 412 the banner describes, never a
//   newer one; another 412 is a new conflict, never an automatic overwrite.
// - Discard sends the confirmed ETag once. An unknown outcome (no answer,
//   another 5xx) is never repeated: the item is read again, and only that
//   read decides. Same ETag: nothing changed, and the Owner may try again.
//   Published with no Working Copy: it was discarded. Anything else: the
//   item changed, a `saved_elsewhere` conflict with the read's ETag.
import {
  jsonBodyBytes,
  REQUEST_BODY_LIMIT_BYTES,
  type PreconditionReason,
} from "@portfolio/contracts";
import {
  formsEqual,
  toPayload,
  validateForm,
  type ProjectForm,
} from "./project-form";
import {
  confirmable,
  confirmedFrom,
  put,
  type Confirmed,
  type EditorApi,
  type SaveOutcome,
} from "./save-flow";

const TIME = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "HH:MM" in local time. */
export const clock = (iso: string) => TIME.format(new Date(iso));

const at = (savedAt: string | null) =>
  savedAt === null ? "" : ` at ${clock(savedAt)}`;

/** Draft copy: a reason in words, for the no-edits banner. */
export const REASON_WORDS: Readonly<Record<PreconditionReason, string>> = {
  saved_elsewhere: "saved elsewhere",
  published: "published",
  discarded: "discarded",
  unpublished: "unpublished",
  restored: "restored from a backup",
};

/**
 * The conflict banner's text (EXPERIENCE.md Draft copy; the `restored`
 * line is new Draft copy). `savedFrom` is always null today, so the
 * "(‹where›)" part is omitted; a missing time is omitted too.
 */
export function conflictMessage(
  reason: PreconditionReason,
  savedAt: string | null,
  hasEdits: boolean,
): string {
  const time = at(savedAt);
  if (!hasEdits) {
    return `This item changed${time} (${REASON_WORDS[reason]}). The editor now shows the current version.`;
  }
  const kept = "Your edits are still here and were not saved.";
  switch (reason) {
    case "saved_elsewhere":
      return `This item was saved elsewhere${time}. ${kept}`;
    case "published":
      return `This item was published${time}, after you started editing. ${kept}`;
    case "discarded":
      return `The Pending Changes you were editing were discarded${time}. ${kept}`;
    case "unpublished":
      return `This item was unpublished${time}. ${kept}`;
    case "restored":
      return `This item was restored from a backup${time}. ${kept}`;
  }
}

/**
 * Draft copy: a 412 without unsaved edits whose quiet reload did not go
 * through. Nothing of the Owner's is at stake, so the banner offers only
 * [Load the saved version], never Keep.
 */
export function reloadFailedMessage(
  reason: PreconditionReason,
  savedAt: string | null,
): string {
  return `This item changed${at(savedAt)} (${REASON_WORDS[reason]}). Could not load the current version.`;
}

/** Draft copy: Keep's confirmation always starts with the overwrite risk (D1). */
export const KEEP_WARNING = "This may overwrite changes saved elsewhere.";

/** Draft copy: what [Keep my version] does, by reason (plan Design Notes). */
export function keepConsequence(
  reason: PreconditionReason,
  savedAt: string | null,
): string {
  switch (reason) {
    case "saved_elsewhere":
    case "restored":
      return savedAt === null
        ? "Your version replaces the saved version."
        : `Your version replaces the version saved at ${clock(savedAt)}.`;
    case "published":
      return "Your version is saved as Pending Changes. The published version stays live.";
    case "discarded":
      return "Your version is saved as new Pending Changes. The published version is unchanged.";
    case "unpublished":
      return "Your version replaces the saved version. The project stays unpublished.";
  }
}

export interface KeepInput {
  readonly form: ProjectForm;
  /** The loaded version: its id, and the base of `toPayload`. */
  readonly confirmed: Confirmed;
  /** The ETag of the 412 the Owner confirmed Keep for. */
  readonly etag: string;
}

/**
 * [Keep my version], confirmed: one PUT of the whole editor version with
 * the conflict's ETag. Its outcome is a Save outcome: `saved`; `stale` (a
 * newer change: a new decision); `failed` with `unknown` (no answer: the
 * 8.3 [Try again] reconciliation, with this ETag); or a refusal that wrote
 * nothing (`unknown: null`; the component keeps its own unknown state).
 */
export async function runKeep(
  { form, confirmed, etag }: KeepInput,
  api: EditorApi,
): Promise<SaveOutcome> {
  if (confirmed.id === null) return { kind: "failed", unknown: null };
  const payload = toPayload(form, confirmed);
  const issues = validateForm(form, payload);
  if (issues.length > 0) return { kind: "invalid", issues, unknown: null };
  const bytes = jsonBodyBytes(payload);
  if (bytes > REQUEST_BODY_LIMIT_BYTES) {
    return { kind: "too_large", bytes, unknown: null };
  }
  return put(confirmed.id, { payload, form }, etag, null, api);
}

/** What to do with a version that arrived after a request (plan D2, D4). */
export type Arrival =
  /** The form is as it was when the request started: show `confirmed`. */
  | { readonly kind: "replace"; readonly confirmed: Confirmed }
  /**
   * The Owner typed meanwhile: the form stays, `confirmed` is the new
   * version with the previous If-Match (a plain Save stays stale), and the
   * banner asks again with `etag` for Keep. `base` is the baseline the
   * Owner's edits started from, for [Copy my changes].
   */
  | {
      readonly kind: "keep_edits";
      readonly confirmed: Confirmed;
      readonly etag: string | null;
      readonly base: ProjectForm;
    };

/**
 * A quiet reload, Load or Discard answered with `next`. `snapshot` is the
 * form when the request started (Load and Discard: at the confirmation),
 * `now` the form when the answer arrived, `previous` the baseline then.
 */
export function arrival(
  now: ProjectForm,
  snapshot: ProjectForm,
  next: Confirmed,
  previous: Confirmed,
): Arrival {
  if (formsEqual(now, snapshot)) return { kind: "replace", confirmed: next };
  return {
    kind: "keep_edits",
    confirmed: { ...next, etag: previous.etag },
    etag: next.etag,
    base: previous.form,
  };
}

/**
 * The reason and time a banner shows for `next`, a version read after a
 * 412: the 412's own when `next` is the version it named (same ETag);
 * otherwise `saved_elsewhere` at `next`'s time, so the banner and Keep's
 * confirmation always describe the version whose ETag Keep would use (D1).
 */
export function describeRead(
  stale: {
    readonly reason: PreconditionReason;
    readonly savedAt: string | null;
    readonly etag: string | null;
  },
  next: Confirmed,
): { readonly reason: PreconditionReason; readonly savedAt: string | null } {
  return next.etag === stale.etag
    ? { reason: stale.reason, savedAt: stale.savedAt }
    : { reason: "saved_elsewhere", savedAt: next.savedAt };
}

/** What a read of the current version ended in. */
export type LoadOutcome =
  | { readonly kind: "loaded"; readonly confirmed: Confirmed }
  | { readonly kind: "expired" }
  | { readonly kind: "not_found" }
  | { readonly kind: "failed" };

/** [Load the saved version] and the quiet reload: one GET, never a write. */
export async function runLoad(
  id: string,
  api: EditorApi,
): Promise<LoadOutcome> {
  const result = await api.read(id);
  if (confirmable(result)) {
    return {
      kind: "loaded",
      confirmed: confirmedFrom(result.data, result.etag),
    };
  }
  if (result.kind === "unauthenticated") return { kind: "expired" };
  if (result.kind === "not_found") return { kind: "not_found" };
  return { kind: "failed" };
}

/** What one Discard (or its check) ended in. */
export type DiscardOutcome =
  /** Discarded: `confirmed` is the live revision, the new baseline. */
  | { readonly kind: "discarded"; readonly confirmed: Confirmed }
  /**
   * The item changed: a 412, or a check that found another version.
   * `current` is that version when it was read (the check), else absent.
   */
  | {
      readonly kind: "stale";
      readonly reason: PreconditionReason;
      readonly savedAt: string | null;
      readonly etag: string | null;
      readonly current?: Confirmed;
    }
  /** Known not to have happened: the Owner may try again. */
  | { readonly kind: "refused" }
  /** Not known whether it happened: only a check may follow. */
  | { readonly kind: "unknown" }
  /** 401; `unknown`: the outcome is still to be checked. */
  | { readonly kind: "expired"; readonly unknown: boolean }
  | { readonly kind: "not_found" };

/**
 * After a Discard with an unknown outcome: one read decides, and nothing
 * is sent again. `ifMatch` is the ETag that Discard was sent with.
 */
export async function checkDiscard(
  id: string,
  ifMatch: string,
  api: EditorApi,
): Promise<DiscardOutcome> {
  const result = await api.read(id);
  if (result.kind === "unauthenticated") {
    return { kind: "expired", unknown: true };
  }
  if (result.kind === "not_found") return { kind: "not_found" };
  if (!confirmable(result)) return { kind: "unknown" };
  // A Discard changes the version: the same one means it did not happen.
  if (result.etag === ifMatch) return { kind: "refused" };
  const current = confirmedFrom(result.data, result.etag);
  if (
    result.data.contentState === "published" &&
    result.data.savedAt === null
  ) {
    return { kind: "discarded", confirmed: current };
  }
  return {
    kind: "stale",
    reason: "saved_elsewhere",
    savedAt: result.data.savedAt,
    etag: result.etag,
    current,
  };
}

/** Discard Pending Changes, confirmed: one POST with the confirmed ETag. */
export async function runDiscard(
  id: string,
  ifMatch: string,
  api: EditorApi,
): Promise<DiscardOutcome> {
  const result = await api.discard(id, ifMatch);
  if (confirmable(result)) {
    return {
      kind: "discarded",
      confirmed: confirmedFrom(result.data, result.etag),
    };
  }
  switch (result.kind) {
    case "ok":
    case "unavailable":
      return checkDiscard(id, ifMatch, api);
    case "stale":
      return {
        kind: "stale",
        reason: result.reason,
        savedAt: result.savedAt,
        etag: result.etag,
      };
    case "unauthenticated":
      return { kind: "expired", unknown: false };
    case "not_found":
      return { kind: "not_found" };
    default:
      // 409, 428, 429, the 503 `lock_timeout`…: nothing was written.
      return { kind: "refused" };
  }
}
