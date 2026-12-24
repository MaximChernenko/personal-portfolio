// Unpublish and Delete in the editor, and how a removal reads (story 12.1;
// EXPERIENCE.md "Item actions", "Publication visibility and removal
// statuses"; AD-4, AD-11). As functions over the injected API, like
// `runDiscard`, so each path is unit-tested without a browser. The component
// owns the state.
//
// Rules:
// - Each request carries the confirmed ETag and is sent once. When its answer
//   is lost, one read decides what happened; nothing is sent again.
// - A removal's status is the API's. The CMS never concludes that pages are
//   gone from a deployment, a time or its own state, and shows a status it
//   could not read as unavailable.
import {
  REMOVAL_PRESENTATION,
  removalOffersRebuild,
  type ContentState,
  type ItemReferrer,
  type PreconditionReason,
  type RemovalItem,
  type RemovalStatus,
} from "@portfolio/contracts";
import { VISIBILITY_EXPLANATION, type StatusChange } from "./publish-flow";
import {
  confirmable,
  confirmedFrom,
  type Confirmed,
  type EditorApi,
} from "./save-flow";

// -------------------------------------------------------------------- copy

/** EXPERIENCE.md's strings where it has them; Draft copy otherwise. */
export const UNPUBLISH_COPY = {
  action: "Unpublish",
  hint: "Withdraws the project from the public site. It stays here, and you can publish it again.",
  title: (title: string) => `Unpublish project: ${title}`,
  body: "Its pages are removed from the public site at the next update and checked from outside. Until then they are still publicly reachable.",
  pending: "Your saved Pending Changes are kept as the project's content.",
  dirty:
    "Your unsaved edits on this page stay on this page. They are not saved.",
  confirm: "Unpublish project",
  busy: "Unpublishing…",
  refused: "Not unpublished. Nothing changed.",
  notPublished:
    "Not unpublished: the project is not published. Nothing changed.",
  blockedTitle: (title: string) => `Cannot unpublish: ${title}`,
  unknown:
    "Could not confirm whether the project was unpublished. Your edits are still here. Nothing is sent again on its own.",
} as const;

/** EXPERIENCE.md's strings where it has them; Draft copy otherwise. */
export const DELETE_COPY = {
  action: "Delete",
  hint: "Deletes the project for good. This cannot be undone.",
  title: (title: string) => `Delete project: ${title}`,
  body: "The project, its saved content and its published versions are deleted for good. This cannot be undone. Its images stay in the image library, and its public address is never used again.",
  draftBody:
    "The project and its saved content are deleted for good. This cannot be undone. Its images stay in the image library.",
  dirty: "Your unsaved edits on this page are lost too.",
  confirm: "Delete project",
  busy: "Deleting…",
  /** EXPERIENCE.md "Unavailable action". */
  published: "To delete, unpublish first.",
  unverified:
    "To delete, wait until its removal from the public site is verified.",
  refused: "Not deleted. Nothing changed.",
  blockedTitle: (title: string) => `Cannot delete: ${title}`,
  unknown:
    "Could not confirm whether the project was deleted. Nothing is sent again on its own.",
  done: "Opening projects…",
} as const;

/** The blocked dialog (EXPERIENCE.md "Blocked operation"; Draft copy). */
export const BLOCKED_COPY = {
  body: "Remove it there and publish that change first. Nothing was changed.",
  draftBody: "Remove it there first. Nothing was changed.",
  open: "Open",
  close: "Close",
  profile: "Profile",
  project: "Project",
} as const;

export const ITEM_ACTIONS_TITLE = "Item actions";

/** Where a referring item is edited. */
export const referrerPath = (referrer: ItemReferrer) =>
  referrer.type === "profile"
    ? "/profile/"
    : `/projects/edit/?id=${referrer.id}`;

/** Draft copy: which of its versions refers to the project. */
export function referrerText({ slots }: Pick<ItemReferrer, "slots">): string {
  const live = slots.includes("live");
  const working = slots.includes("working");
  if (live && working) {
    return "Its published version and its saved draft feature this project.";
  }
  return live
    ? "Its published version features this project."
    : "Its saved draft features this project.";
}

/** The blocked dialog's advice: a live reference ends only by a Publish. */
export const blockedBody = (referrers: readonly ItemReferrer[]) =>
  referrers.some(({ slots }) => slots.includes("live"))
    ? BLOCKED_COPY.body
    : BLOCKED_COPY.draftBody;

// ------------------------------------------------------- the removal status

const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The status explanations (EXPERIENCE.md Draft copy). */
export const REMOVAL_EXPLANATION: Readonly<Record<RemovalStatus, string>> = {
  requested:
    "Its pages are still publicly reachable until the removal deployment finishes and is verified.",
  verified:
    "Every checked public address returned not-found. Copies cached elsewhere can last up to about 7 days.",
  failed:
    "Its pages may still be publicly reachable. Follow the emergency takedown procedure now.",
};

export const REMOVAL_COPY = {
  notStarted:
    "No site deployment has started since, so its pages are still publicly reachable.",
  unconfirmed:
    "The CMS could not confirm that a site deployment started. Its pages may still be publicly reachable.",
  takedown: "Emergency takedown procedure",
  checking: "Checking the removal from the public site…",
} as const;

/** How one removal reads in the state block and the list. */
export interface RemovalText {
  /** `null`: the API could not answer, or knows no removal. */
  readonly status: RemovalStatus | null;
  readonly label: string;
  readonly explanation: string;
  readonly rebuild: boolean;
  readonly assertive: boolean;
}

/** `item` is `null` when the API could not answer: Status unavailable. */
export function removalText(item: RemovalItem | null): RemovalText {
  if (item === null) {
    return {
      status: null,
      label: "Status unavailable",
      explanation: VISIBILITY_EXPLANATION.status_unavailable,
      rebuild: false,
      assertive: false,
    };
  }
  const { label } = REMOVAL_PRESENTATION[item.status];
  const base = {
    status: item.status,
    label,
    rebuild: removalOffersRebuild(item),
    assertive: item.status === "failed",
  };
  if (item.status === "verified" && item.verifiedAt !== undefined) {
    const at = DATE_TIME.format(new Date(item.verifiedAt));
    return {
      ...base,
      label: `${label} ${at}`,
      explanation: `Every checked address returned not-found on ${at}. Copies cached elsewhere can last up to about 7 days.`,
    };
  }
  return {
    ...base,
    explanation:
      item.reason === "not_started"
        ? REMOVAL_COPY.notStarted
        : item.reason === "dispatch_unconfirmed"
          ? REMOVAL_COPY.unconfirmed
          : REMOVAL_EXPLANATION[item.status],
  };
}

// --------------------------------------------------------- the item actions

export type ItemAction =
  | { readonly kind: "available" }
  /** `reason` shows beside it; empty while another request runs. */
  | { readonly kind: "unavailable"; readonly reason: string };

export interface ItemActions {
  /** `null`: not shown (EXPERIENCE.md State × action matrix). */
  readonly unpublish: ItemAction | null;
  readonly delete: ItemAction;
}

/**
 * What the item actions do now. `removal` is the Unpublished item's removal
 * as last read, `undefined` while it is not known: Delete then stays
 * available, and the API decides.
 */
export function itemActions({
  contentState,
  removal,
  busy,
}: {
  readonly contentState: ContentState;
  readonly removal: RemovalItem | undefined;
  readonly busy: boolean;
}): ItemActions {
  const available: ItemAction = busy
    ? { kind: "unavailable", reason: "" }
    : { kind: "available" };
  switch (contentState) {
    case "draft":
      return { unpublish: null, delete: available };
    case "published":
    case "published_with_pending_changes":
      return {
        unpublish: available,
        delete: { kind: "unavailable", reason: DELETE_COPY.published },
      };
    case "unpublished":
      return {
        unpublish: null,
        delete:
          removal !== undefined && removal.status !== "verified"
            ? { kind: "unavailable", reason: DELETE_COPY.unverified }
            : available,
      };
  }
}

// ------------------------------------------------------------- the requests

/** What either request can end in besides its success. */
export type WithdrawRefusal =
  /** Nothing changed; `message` shows in the dialog. */
  | { readonly kind: "refused"; readonly message: string }
  /** Nothing changed: these items refer to the project. */
  | { readonly kind: "blocked"; readonly referrers: readonly ItemReferrer[] }
  /** The item changed since; `current` when the check read it. */
  | {
      readonly kind: "stale";
      readonly reason: PreconditionReason;
      readonly savedAt: string | null;
      readonly etag: string | null;
      readonly current?: Confirmed;
    }
  | { readonly kind: "expired" }
  /** Not known whether it happened: only a check may follow. */
  | { readonly kind: "unknown" };

export type UnpublishOutcome =
  | { readonly kind: "unpublished"; readonly confirmed: Confirmed }
  | { readonly kind: "not_found" }
  | WithdrawRefusal;

export type DeleteOutcome =
  /** Deleted, now or already: there is nothing left to edit. */
  { readonly kind: "deleted" } | WithdrawRefusal;

/** After a lost answer: the item as it is now; nothing is sent again. */
async function readBack(
  id: string,
  ifMatch: string,
  api: Pick<EditorApi, "read">,
  refused: string,
): Promise<
  | { readonly kind: "changed"; readonly current: Confirmed }
  | { readonly kind: "not_found" }
  | WithdrawRefusal
> {
  const result = await api.read(id);
  if (result.kind === "not_found") return { kind: "not_found" };
  if (result.kind === "unauthenticated") return { kind: "expired" };
  if (!confirmable(result)) return { kind: "unknown" };
  // Both change the version: the same one means it did not happen.
  if (result.etag === ifMatch) return { kind: "refused", message: refused };
  return {
    kind: "changed",
    current: confirmedFrom(result.data, result.etag),
  };
}

const changedElsewhere = (current: Confirmed): WithdrawRefusal => ({
  kind: "stale",
  reason: "saved_elsewhere",
  savedAt: current.savedAt,
  etag: current.etag,
  current,
});

export async function checkUnpublish(
  id: string,
  ifMatch: string,
  api: Pick<EditorApi, "read">,
): Promise<UnpublishOutcome> {
  const result = await readBack(id, ifMatch, api, UNPUBLISH_COPY.refused);
  if (result.kind !== "changed") return result;
  return result.current.contentState === "unpublished"
    ? { kind: "unpublished", confirmed: result.current }
    : changedElsewhere(result.current);
}

/** The confirmed Unpublish: one POST. Never throws; never retries. */
export async function runUnpublish(
  id: string,
  ifMatch: string,
  api: Pick<EditorApi, "read" | "unpublish">,
): Promise<UnpublishOutcome> {
  const result = await api.unpublish(id, ifMatch);
  if (confirmable(result)) {
    return {
      kind: "unpublished",
      confirmed: confirmedFrom(result.data, result.etag),
    };
  }
  switch (result.kind) {
    case "ok":
    case "unavailable":
      return checkUnpublish(id, ifMatch, api);
    case "not_found":
      return { kind: "not_found" };
    case "unauthenticated":
      return { kind: "expired" };
    case "stale":
      return {
        kind: "stale",
        reason: result.reason,
        savedAt: result.savedAt,
        etag: result.etag,
      };
    case "rejected":
      if (result.referrers !== undefined) {
        return { kind: "blocked", referrers: result.referrers };
      }
      return {
        kind: "refused",
        message:
          result.code === "conflict"
            ? UNPUBLISH_COPY.notPublished
            : UNPUBLISH_COPY.refused,
      };
    default:
      return { kind: "refused", message: UNPUBLISH_COPY.refused };
  }
}

export async function checkDelete(
  id: string,
  ifMatch: string,
  api: Pick<EditorApi, "read">,
): Promise<DeleteOutcome> {
  const result = await readBack(id, ifMatch, api, DELETE_COPY.refused);
  if (result.kind === "not_found") return { kind: "deleted" };
  return result.kind === "changed" ? changedElsewhere(result.current) : result;
}

/** The confirmed Delete: one DELETE. Never throws; never retries. */
export async function runDelete(
  id: string,
  ifMatch: string,
  api: Pick<EditorApi, "read" | "remove">,
): Promise<DeleteOutcome> {
  const result = await api.remove(id, ifMatch);
  switch (result.kind) {
    case "ok":
    case "not_found":
      return { kind: "deleted" };
    case "unavailable":
      return checkDelete(id, ifMatch, api);
    case "unauthenticated":
      return { kind: "expired" };
    case "stale":
      return {
        kind: "stale",
        reason: result.reason,
        savedAt: result.savedAt,
        etag: result.etag,
      };
    case "rejected":
      if (result.referrers !== undefined) {
        return { kind: "blocked", referrers: result.referrers };
      }
      return {
        kind: "refused",
        message:
          result.code === "removal_unverified"
            ? `${DELETE_COPY.refused} ${DELETE_COPY.unverified}`
            : result.code === "conflict"
              ? `${DELETE_COPY.refused} ${DELETE_COPY.published}`
              : DELETE_COPY.refused,
      };
    default:
      return { kind: "refused", message: DELETE_COPY.refused };
  }
}

/**
 * The removals whose status differs between two reads, for the announcement,
 * as `statusChanges` finds the live items'. `null` stands for a read that
 * failed. An item without a removal in either read is no change.
 */
export function removalChanges(
  previous: readonly RemovalItem[] | null,
  next: readonly RemovalItem[] | null,
  ids: readonly string[],
): StatusChange[] {
  const find = (items: readonly RemovalItem[] | null, id: string) =>
    items === null ? null : items.find((item) => item.id === id);
  return ids.flatMap((id) => {
    const before = find(previous, id);
    const after = find(next, id);
    if (before === undefined || after === undefined) return [];
    const a = removalText(before);
    const b = removalText(after);
    return a.label === b.label && a.explanation === b.explanation
      ? []
      : [{ id, text: { label: b.label, assertive: b.assertive } }];
  });
}
