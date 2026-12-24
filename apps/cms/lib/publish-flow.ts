// Publish and the publication status in the editor and the list (story
// 9.12; EXPERIENCE.md "Publish gate order", Publish Review, "Publication
// visibility and removal statuses", live regions; AD-10, AD-11). As
// functions over the injected API, like `runSave`, so each path is
// unit-tested without a browser. The components own the state.
//
// Rules:
// - Gate order: (1) unsaved changes or an unknown Save outcome → [Save and
//   review publish] / [Cancel], never a Publish of unsaved edits; (2) the
//   publish tier on the saved version, in the browser → the error summary,
//   nothing opens; (3) Publish Review; (4) one Publish request with the
//   reviewed ETag, never repeated on its own.
// - Publish Review shows the NDA checklist when the API says the saved
//   version needs it (story 16.1), and the one request carries its
//   confirmation. The ticks belong to one saved version (its ETag) and live
//   only while the review is open; nothing stores them. A refusal that says
//   nothing about them (a lock timeout, 429) keeps them; a 409
//   `nda_publish_blocked` clears them.
// - Its answer: published; refused with nothing changed (422 → the error
//   summary, 409 `nda_publish_blocked` or any other refusal → the message in
//   Publish Review, 412 → the stale-write conflict); or unknown after a lost
//   response → the item is read again and its actual state shown, never a
//   guessed success or failure.
// - Statuses come from the API only (the served version is authoritative);
//   the CMS never derives or remembers one. A status that changes on a
//   refresh is announced, assertively for a failure, without moving focus.
// - Polling: every 15 s while any shown status is Deploying or Status
//   unavailable (or the status read failed) and the page is visible, for at
//   most 15 minutes from the page's load or the Owner's last Publish or
//   Rebuild (then a reload checks again), so an unavailable reading turns
//   Live by itself once the site serves it.
//
// Story 13.1: gates (2) and (4) are built from a content type's form
// (`publishFlowFor`), so the Profile editor publishes the same way; the
// exports below are the Project's, unchanged.
import {
  NDA_CHECKLIST,
  NDA_CHECKLIST_VERSION,
  routePath,
  VISIBILITY_PRESENTATION,
  offersRebuild,
  type ContentState,
  type FieldError,
  type ItemNda,
  type NdaConfirmation,
  type PreconditionReason,
  type PublicationItem,
  type ProjectSave,
  type VisibilityStatus,
} from "@portfolio/contracts";
import type { Content, FieldIssueOf, FormKind } from "./form-kind";
import {
  GENERIC_FIELD_MESSAGE,
  PROJECT_FORM_KIND,
  type FieldId,
  type FieldIssue,
  type ProjectForm,
} from "./project-form";
import {
  confirmable,
  saveFlowFor,
  type ConfirmedOf,
  type EditorApi,
  type ItemApi,
} from "./save-flow";

export { publishMessage } from "./project-form";

// -------------------------------------------------------------------- copy

/**
 * EXPERIENCE.md's strings where it has them (action bar, confirmation
 * buttons, busy state, refusals, the publish-tier summary); Draft copy
 * otherwise.
 */
export const PUBLISH_COPY = {
  publish: "Publish",
  publishChanges: "Publish changes",
  /** Confirmation buttons. */
  confirmProject: "Publish project",
  /** The Profile's (story 13.1, Draft copy). */
  confirmProfile: "Publish profile",
  confirmChanges: "Publish changes",
  publishing: "Publishing…",
  cancel: "Cancel",
  reviewTitle: (title: string) => `Publish project: ${title}`,
  profileReviewTitle: (name: string) => `Publish profile: ${name}`,
  changesTitle: (title: string) => `Publish changes: ${title}`,
  /** What will happen (Draft copy). */
  firstPublish:
    "Your saved version becomes the published version. The public site updates afterwards; the status in the state block says when it is live.",
  changesPublish:
    "Your saved Pending Changes become the published version. The public site keeps showing the previous version until it updates; the status in the state block says when.",
  /** With unsaved changes (EXPERIENCE.md buttons; Draft copy text). */
  saveTitle: "Save before publishing?",
  saveBody:
    "Publish uses the saved version. Save your changes, then review the Publish.",
  saveAndReview: "Save and review publish",
  neverSaved: "Save the project to publish it.",
  nothingToPublish:
    "Nothing to publish: the published version matches your saved version.",
  /** Refusals in Publish Review. */
  refused: "Not published. Nothing changed and your content is kept.",
  /** Owner-approved copy (2026-12-23): the checklist sent was not accepted. */
  ndaBlocked:
    "Not published. The NDA-safe Publishing Checklist was not accepted and your confirmations were cleared. Reload the page, then review again.",
  /** A lost response the item's read could not resolve (Draft copy). */
  unresolved:
    "Could not confirm whether Publish went through, and the item could not be read. Nothing is sent again on its own.",
  checkAgain: "Check again",
} as const;

/** Owner-approved copy (2026-12-23, story 16.1): the NDA part of Publish Review and state block. */
export const NDA_COPY = {
  title: "NDA-safe Publishing Checklist",
  why: {
    content: "This version is NDA-sensitive.",
    previous_version:
      "The last published version was NDA-sensitive, so this change is reviewed too.",
  },
  disclaimer:
    "This records your own review. It does not replace any required approval from your employer or client, or compliance with your confidentiality obligations.",
  unverifiable:
    "Not published. The CMS cannot verify the NDA status of this item or its last published version. The checklist cannot resolve this; see the operations runbook.",
  pendingNotConfirmed: "Not confirmed yet for your pending changes.",
} as const;

/** EXPERIENCE.md "Publish validation", the error summary's title. */
export function publishSummaryTitle(count: number): string {
  return `Fix ${count} field${count === 1 ? "" : "s"} before publishing`;
}

/** The status explanations (EXPERIENCE.md Draft copy). */
export const VISIBILITY_EXPLANATION: Readonly<
  Record<Exclude<VisibilityStatus, "live">, string>
> = {
  deploying:
    "Your published revision is saved. The public site still shows the previous version until the deployment finishes.",
  not_yet_deployed:
    "Your published revision is saved, but no site deployment has started. The public site still shows the previous version.",
  deployment_failed:
    "The site deployment failed. The public site still shows the previous version and your published revision is kept.",
  status_unavailable: "The CMS cannot check the public site right now.",
};

/** Draft copy: Live's one-line explanation (its state-block line is dated). */
export const LIVE_EXPLANATION = "The public site shows the published version.";

/**
 * Owner-approved copy (2026-12-21): the state block while the status is
 * read (on arrival, and after Publish until the read answers). A placeholder
 * chip (StateChip.tsx) and this line hold the places the status's chip and
 * line take, so it arrives in place; the line is about as long as Live's
 * dated line ("Live · published 21 Dec 2026, 20:46 · View live page"), so it
 * wraps the same way at each width. Plain text, not announced: the result
 * is not either.
 */
export const CHECKING_COPY = {
  text: "Checking the public site for the published version…",
} as const;

/** Draft copy (Owner D6): a dispatch whose outcome is unknown. */
export const UNCONFIRMED_EXPLANATION =
  "The CMS could not confirm that a site deployment started.";

export const REBUILD_COPY = {
  rebuild: "Rebuild site",
  rebuilding: "Rebuilding…",
  /** EXPERIENCE.md Draft copy. */
  consequence:
    "Deploys the public site from what is already published. No content is changed or needed.",
  /**
   * Draft copy: the request did not answer, so whether it started a
   * deployment is unknown; the status was read again.
   */
  failed:
    "Could not confirm whether Rebuild started a site deployment. The status shown is current; nothing is sent again on its own.",
  viewRun: "View the failed run",
  viewLivePage: "View live page",
  newTab: "(opens in a new tab)",
} as const;

const PUBLISHED_AT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "Live · published ‹date time›", before "· View live page". */
export function liveText(publishedAt: string): string {
  return `Live · published ${PUBLISHED_AT.format(new Date(publishedAt))}`;
}

/**
 * The state block's NDA line: when the checklist was confirmed for the
 * published version, and that Pending Changes are not covered by it; `null`
 * without a confirmation. Whether that version is public is the status's to
 * say.
 */
export function ndaStateLine(
  nda: ItemNda,
  contentState: ContentState,
): string | null {
  if (nda.confirmedAt === null) return null;
  const confirmed = `${NDA_COPY.title} confirmed ${PUBLISHED_AT.format(new Date(nda.confirmedAt))} for the published version.`;
  return contentState === "published_with_pending_changes" &&
    nda.review !== "none"
    ? `${confirmed} ${NDA_COPY.pendingNotConfirmed}`
    : confirmed;
}

/** The item's English public page on the public site. */
export function livePageUrl(publicOrigin: string, slug: string): string {
  return `${publicOrigin}${routePath({ kind: "project", locale: "en", slug })}`;
}

/** How one item's status reads in the state block. */
export interface StatusText {
  readonly status: VisibilityStatus;
  readonly label: string;
  /** Empty for Live, whose line is `liveText`. */
  readonly explanation: string;
  readonly rebuild: boolean;
  readonly assertive: boolean;
}

/** `item` is `null` when the API could not answer: Status unavailable. */
export function statusText(
  item: Pick<PublicationItem, "status" | "reason"> | null,
): StatusText {
  const shown = item ?? { status: "status_unavailable" as const };
  const presentation = VISIBILITY_PRESENTATION[shown.status];
  return {
    status: shown.status,
    label: presentation.label,
    explanation:
      shown.status === "live"
        ? ""
        : shown.reason === "dispatch_unconfirmed"
          ? UNCONFIRMED_EXPLANATION
          : VISIBILITY_EXPLANATION[shown.status],
    rebuild: offersRebuild(shown),
    assertive: presentation.announce === "assertive",
  };
}

/** Whether an item in this Content State has a publication status. */
export const hasVisibility = (state: ContentState) =>
  state === "published" || state === "published_with_pending_changes";

// --------------------------------------------------------- the action bar

/** What [Publish] does now. */
export type PublishAction =
  | { readonly kind: "review" }
  /** Unsaved changes, or a Save whose outcome is unknown. */
  | { readonly kind: "ask" }
  /** Nothing to publish; `reason` shows beside it (empty while busy). */
  | { readonly kind: "unavailable"; readonly reason: string };

export interface PublishActionInput {
  readonly id: string | null;
  readonly contentState: ContentState;
  readonly dirty: boolean;
  readonly unknownSave: boolean;
  readonly busy: boolean;
}

export function publishAction({
  id,
  contentState,
  dirty,
  unknownSave,
  busy,
}: PublishActionInput): PublishAction {
  if (busy) return { kind: "unavailable", reason: "" };
  if (dirty || unknownSave) return { kind: "ask" };
  if (id === null)
    return { kind: "unavailable", reason: PUBLISH_COPY.neverSaved };
  if (contentState === "published") {
    return { kind: "unavailable", reason: PUBLISH_COPY.nothingToPublish };
  }
  return { kind: "review" };
}

/** The action bar's label: "Publish changes" with Pending Changes. */
export const publishLabel = (state: ContentState) =>
  state === "published_with_pending_changes"
    ? PUBLISH_COPY.publishChanges
    : PUBLISH_COPY.publish;

/**
 * The one line of reasons beside the bar: Preview's and Publish's, merged
 * where they say the same thing (Draft copy).
 */
export function unavailableReasons(
  preview: string,
  publish: string,
  known: {
    readonly previewNeverSaved: string;
    readonly previewPublished: string;
  },
): string {
  if (
    preview === known.previewNeverSaved &&
    publish === PUBLISH_COPY.neverSaved
  ) {
    return "Save the project to preview or publish it.";
  }
  if (
    preview === known.previewPublished &&
    publish === PUBLISH_COPY.nothingToPublish
  ) {
    return "Nothing to preview or publish: the published version matches your saved version.";
  }
  return [preview, publish].filter((reason) => reason !== "").join(" ");
}

// ------------------------------------------------- the NDA checklist's ticks

/** The items ticked in one review, for the saved version it opened on. */
export interface NdaTicks {
  /** The reviewed version's ETag; `null` before any tick. */
  readonly etag: string | null;
  readonly items: readonly string[];
}

export const NO_TICKS: NdaTicks = { etag: null, items: [] };

/** The ticked items of this version: another version's ticks are none. */
export const tickedFor = (
  ticks: NdaTicks,
  etag: string | null,
): readonly string[] => (ticks.etag === etag ? ticks.items : []);

export function tick(
  ticks: NdaTicks,
  etag: string | null,
  item: string,
  checked: boolean,
): NdaTicks {
  const others = tickedFor(ticks, etag).filter((id) => id !== item);
  return { etag, items: checked ? [...others, item] : others };
}

/** The checklist's items not ticked yet, in its order. */
export const openItems = (ticked: readonly string[]): readonly string[] =>
  NDA_CHECKLIST.map(({ id }) => id).filter((id) => !ticked.includes(id));

/** EXPERIENCE.md: the fieldset's progress. */
export const progressText = (ticked: readonly string[]) =>
  `${NDA_CHECKLIST.length - openItems(ticked).length} of ${NDA_CHECKLIST.length} confirmed`;

/** EXPERIENCE.md: an attempt to publish with items open. */
export const incompleteText = (open: number) =>
  `Confirm all ${NDA_CHECKLIST.length} items – ${open} left`;

/** What the Publish request says about a completed checklist. */
export const confirmationOf = (ticked: readonly string[]): NdaConfirmation => ({
  checklistVersion: NDA_CHECKLIST_VERSION,
  confirmedItems: [...ticked],
});

// ------------------------------------------- gates (2) and (4), by content type

export type PublishOutcomeOf<C extends Content, F, Id extends string> =
  /** Committed: `confirmed` is the new baseline (Published, no edits). */
  | { readonly kind: "published"; readonly confirmed: ConfirmedOf<C, F> }
  /** 422: the publish tier refused; nothing changed. */
  | { readonly kind: "invalid"; readonly issues: readonly FieldIssueOf<Id>[] }
  /** Refused with nothing changed; `message` shows in Publish Review. */
  | {
      readonly kind: "refused";
      readonly message: string;
      /** 409 `nda_publish_blocked`: the ticks no longer hold. */
      readonly ndaBlocked?: true;
    }
  /** 412: the item changed since the review. */
  | {
      readonly kind: "stale";
      readonly reason: PreconditionReason;
      readonly savedAt: string | null;
      readonly etag: string | null;
    }
  | { readonly kind: "expired" }
  | { readonly kind: "not_found" }
  /**
   * The answer was lost and the item was read again: `confirmed` is its
   * actual state, whichever it is.
   */
  | { readonly kind: "reread"; readonly confirmed: ConfirmedOf<C, F> }
  /** The answer was lost and the item could not be read. */
  | { readonly kind: "unresolved" };

export type PublishOutcome = PublishOutcomeOf<
  ProjectSave,
  ProjectForm,
  FieldId
>;

/** The publish gates of one content type's form. */
export function publishFlowFor<C extends Content, F, Id extends string>(
  kind: FormKind<C, F, Id>,
) {
  const { confirmedFrom } = saveFlowFor(kind);
  type Outcome = PublishOutcomeOf<C, F, Id>;

  /** Publish-tier field errors (the browser's or a 422's) as issues. */
  function publishIssues(errors: readonly FieldError[]): FieldIssueOf<Id>[] {
    if (errors.length === 0) {
      return [{ field: null, message: GENERIC_FIELD_MESSAGE }];
    }
    return errors.map((error) => ({
      field: kind.fieldOfPath(error.path),
      message: kind.publishMessage(error.message),
    }));
  }

  /**
   * Gate (2), the publish tier on the saved version, in the browser: what
   * blocks Publish before anything opens. The API checks the same schema
   * again.
   */
  function checkPublishable(saved: C): FieldIssueOf<Id>[] {
    const parsed = kind.publishSchema.safeParse(saved);
    if (parsed.success) return [];
    return publishIssues(
      parsed.error.issues.map((issue) => ({
        path: issue.path.filter(
          (segment): segment is string | number => typeof segment !== "symbol",
        ),
        message: issue.message,
      })),
    );
  }

  /** The item as it is now, after a lost answer; nothing is sent again. */
  async function checkPublish(
    id: string,
    api: Pick<ItemApi<C>, "read">,
  ): Promise<Outcome> {
    const current = await api.read(id);
    if (confirmable(current)) {
      return {
        kind: "reread",
        confirmed: confirmedFrom(current.data, current.etag),
      };
    }
    if (current.kind === "unauthenticated") return { kind: "expired" };
    if (current.kind === "not_found") return { kind: "not_found" };
    return { kind: "unresolved" };
  }

  /** Gate (4): one Publish with the reviewed ETag. Never throws; never retries. */
  async function runPublish(
    id: string,
    etag: string,
    api: Pick<ItemApi<C>, "publish" | "read">,
    ndaConfirmation?: NdaConfirmation,
  ): Promise<Outcome> {
    const result = await api.publish(id, etag, ndaConfirmation);
    if (confirmable(result)) {
      return {
        kind: "published",
        confirmed: confirmedFrom(result.data, result.etag),
      };
    }
    switch (result.kind) {
      case "ok":
      case "unavailable":
        // The Publish may have committed: read, never guess.
        return checkPublish(id, api);
      case "invalid":
        return {
          kind: "invalid",
          issues: publishIssues(result.errors as readonly FieldError[]),
        };
      case "stale":
        return {
          kind: "stale",
          reason: result.reason,
          savedAt: result.savedAt,
          etag: result.etag,
        };
      case "unauthenticated":
        return { kind: "expired" };
      case "not_found":
        return { kind: "not_found" };
      case "rejected":
        if (result.code === "nda_publish_blocked") {
          return {
            kind: "refused",
            message: PUBLISH_COPY.ndaBlocked,
            ndaBlocked: true,
          };
        }
        if (result.code === "conflict") {
          return {
            kind: "refused",
            message: `${PUBLISH_COPY.refused} ${PUBLISH_COPY.nothingToPublish}`,
          };
        }
        return { kind: "refused", message: PUBLISH_COPY.refused };
      case "rate_limited":
      case "too_large":
        return { kind: "refused", message: PUBLISH_COPY.refused };
    }
  }

  return { publishIssues, checkPublishable, checkPublish, runPublish };
}

const project = publishFlowFor(PROJECT_FORM_KIND);

/** Publish-tier field errors of a Project as issues. */
export const publishIssues: (errors: readonly FieldError[]) => FieldIssue[] =
  project.publishIssues;

/** Gate (2) on a Project's saved version, in the browser. */
export const checkPublishable: (saved: ProjectSave) => FieldIssue[] =
  project.checkPublishable;

/** A Project as it is now, after a lost Publish answer. */
export const checkPublish: (
  id: string,
  api: Pick<EditorApi, "read">,
) => Promise<PublishOutcome> = project.checkPublish;

/** One Project Publish with the reviewed ETag. */
export const runPublish: (
  id: string,
  etag: string,
  api: Pick<EditorApi, "publish" | "read">,
  ndaConfirmation?: NdaConfirmation,
) => Promise<PublishOutcome> = project.runPublish;

// ------------------------------------------------------ polling and changes

export const POLL_INTERVAL_MS = 15_000;
export const POLL_LIMIT_MS = 15 * 60_000;

/**
 * Whether to read the statuses again in `POLL_INTERVAL_MS`: some shown
 * status is Deploying or Status unavailable, or the read failed (`null`:
 * every item reads Status unavailable); the page is visible; and the window
 * that started at `since` (page load, or the Owner's last Publish or
 * Rebuild) is open.
 */
export function shouldPoll(
  items: readonly Pick<PublicationItem, "status">[] | null,
  since: number,
  now: number,
  visible: boolean,
  /** Some removal's status can still change on its own (story 12.1). */
  removalMayChange = false,
): boolean {
  return (
    visible &&
    now - since < POLL_LIMIT_MS &&
    (items === null ||
      removalMayChange ||
      items.some(
        (item) =>
          item.status === "deploying" || item.status === "status_unavailable",
      ))
  );
}

/** A status, or a removal's, that changed between two reads. */
export interface StatusChange {
  readonly id: string;
  readonly text: Pick<StatusText, "label" | "assertive">;
}

/**
 * The items whose status (or its reason) differs between two reads, for
 * the announcement; an item new in `next` is not a change. `null` stands
 * for a read that failed: every item then reads Status unavailable.
 */
export function statusChanges(
  previous: readonly PublicationItem[] | null,
  next: readonly PublicationItem[] | null,
  ids: readonly string[],
): StatusChange[] {
  const find = (items: readonly PublicationItem[] | null, id: string) =>
    items === null ? null : (items.find((item) => item.id === id) ?? undefined);
  const changes: StatusChange[] = [];
  for (const id of ids) {
    const before = find(previous, id);
    const after = find(next, id);
    if (before === undefined || after === undefined) continue;
    const a = statusText(before);
    const b = statusText(after);
    if (a.status !== b.status || a.explanation !== b.explanation) {
      changes.push({ id, text: b });
    }
  }
  return changes;
}
