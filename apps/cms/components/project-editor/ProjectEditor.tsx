"use client";

// The Project editor (story 8.3; EXPERIENCE.md Editor, Field, Action bar,
// Error summary, Banner; DESIGN.md CMS register; the UX upgrade: rich text,
// chips, Select, MonthYearPicker, Checkbox, a per-field EN / УКР switch,
// Back to projects and a compact action bar). `?id=` opens a Project;
// no id starts a new one, created on its first explicit Save (D12). The
// form is local state; Save sends the whole body and governance with the
// ETag of the last confirmed load or Save (lib/save-flow.ts), and every
// failure keeps every input exactly as entered (D11). No autosave, no
// automatic retry, nothing in browser storage.
//
// Story 8.5: a 412 shows the conflict banner (ConflictBanner.tsx) with
// [Copy my changes] and the confirmed [Keep my version] / [Load the saved
// version], or, without unsaved edits, reloads quietly; Pending Changes
// get [Discard changes] in the state block, confirmed. A result replaces
// the form only if the form still equals what it was when the request
// started (Load and Discard: at the confirmation); otherwise the edits stay
// and the Owner decides again in the banner (plan D2, D4). The If-Match of
// a plain Save is never replaced by a conflict: Keep alone uses the ETag
// of the conflict the Owner confirmed (D1).
//
// Story 9.12: [Publish] in the action bar through the gate order of
// lib/publish-flow.ts (Save offer, the publish tier's error summary,
// Publish Review, one request); the state block shows the item's
// publication status from the API beside its Content State, with Live's
// link, the failed run's link and [Rebuild site] where they apply. Focus
// moves to the status after Publish and Rebuild; a status that changes on
// its own is announced (assertively for a failure) and focus stays. Story
// 16.1: the review carries the NDA checklist when the API asks for it, and the
// state block says when it was confirmed for the published version.
//
// Story 12.1: [Unpublish] and [Delete] at the end of the editor
// (ItemActions.tsx, lib/removal-flow.ts), each confirmed. An Unpublish keeps
// the unsaved edits: the stored content is the same, so they still apply to
// it. The state block then shows the removal's status, from the API. A Delete
// leaves for the Projects list. Other content that prevents either is named in
// a dialog of its own.
import {
  contentItemIdSchema,
  REQUEST_BODY_LIMIT_BYTES,
  type ItemReferrer,
  type Locale,
  type NdaConfirmation,
  type PreconditionReason,
  type RichText,
} from "@portfolio/contracts";
import { ExternalLink } from "@portfolio/public-ui";
import { useTheme } from "@portfolio/public-ui/theme";
import { clsx } from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { Checkbox } from "@/components/checkbox/Checkbox";
import { PageHeading } from "@/components/cms-shell/CmsShell";
import {
  PageLoadError,
  PageLoading,
} from "@/components/delayed-loading/DelayedLoading";
import { ArrowLeftIcon } from "@/components/icons/Icons";
import {
  formatYearMonth,
  MonthYearPicker,
} from "@/components/month-year-picker/MonthYearPicker";
import { Select } from "@/components/select/Select";
import {
  RemovalChip,
  StateChip,
  VisibilityChip,
} from "@/components/state-chip/StateChip";
import { TranslationStatus } from "@/components/translation-status/TranslationStatus";
import { TechnologiesInput } from "@/components/technologies-input/TechnologiesInput";
import { EditorSection } from "@/components/section-nav/EditorSection";
import { PRODUCT_NAME } from "@/lib/copy";
import { CONTENT_STATE_TEXT } from "@/lib/content-states";
import {
  checkDiscard,
  clock,
  arrival,
  conflictMessage,
  describeRead,
  KEEP_WARNING,
  keepConsequence,
  runDiscard,
  runKeep,
  reloadFailedMessage,
  runLoad,
  type DiscardOutcome,
} from "@/lib/conflict-flow";
import {
  changedFieldsText,
  entryOfField,
  errorCount,
  fieldName,
  formsEqual,
  groupIssues,
  isRichTextField,
  localeOf,
  mergeAfterSave,
  PROJECT_FORM_KIND,
  type FieldErrors,
  type FieldId,
  type FieldIssue,
  type LocalizedField as LocalizedFieldName,
  type ProjectCollection,
  type ProjectForm,
  type RichTextKey,
  type TitleKey,
} from "@/lib/project-form";
import {
  currentIssues,
  editedSinceFor,
  liveCheckFor,
  validationAttempt,
  type ValidationAttempt,
  type ValidationTier,
} from "@/lib/live-errors";
import { previewPath } from "@/lib/preview";
import {
  checkPublish,
  checkPublishable,
  hasVisibility,
  livePageUrl,
  liveText,
  ndaStateLine,
  publishAction,
  publishLabel,
  publishSummaryTitle,
  PUBLISH_COPY,
  CHECKING_COPY,
  REBUILD_COPY,
  runPublish,
  statusText,
  unavailableReasons,
  type PublishOutcome,
  type StatusChange,
} from "@/lib/publish-flow";
import {
  checkDelete,
  checkUnpublish,
  DELETE_COPY,
  itemActions,
  REMOVAL_COPY,
  removalNeedsFollowing,
  removalText,
  runDelete,
  runUnpublish,
  UNPUBLISH_COPY,
  type DeleteOutcome,
  type UnpublishOutcome,
  type WithdrawRefusal,
} from "@/lib/removal-flow";
import { usePublication } from "@/lib/use-publication";
import { editorPath, UNTITLED } from "@/lib/projects";
import { focusFor } from "@/lib/focus";
import {
  describedVersion,
  gapFields,
  projectGaps,
} from "@/lib/translation-status";
import {
  confirmedFrom,
  httpEditorApi,
  NEW_PROJECT,
  runSave,
  type Confirmed,
  type SaveOutcome,
  type Unknown,
} from "@/lib/save-flow";
import { useSession } from "@/lib/session";
import { refreshAfterRefusal } from "@/lib/media";
import { placedInForm, usePlacedImages } from "@/lib/placed-images";
import { useSessionExpired } from "@/lib/session-expired";
import {
  isPlainClick,
  useLeaveGuard,
  useUnsavedChanges,
} from "@/lib/unsaved-guard";
import { BlockedDialog } from "./BlockedDialog";
import { CaseStudyFields } from "./CaseStudyFields";
import { ConfirmDialog } from "./ConfirmDialog";
import { CONFLICT_COPY, ConflictBanner } from "./ConflictBanner";
import {
  EditorActions,
  type PreviewAction,
  savedStatus,
  STATUS_UNSAVED,
} from "./EditorActions";
import { EditorField } from "./EditorField";
import { ErrorSummary, focusField } from "./ErrorSummary";
import { ItemActions } from "./ItemActions";
import { LocalizedField } from "./LocalizedField";
import { PublishReview } from "./PublishReview";
import { SessionBanner } from "./SessionBanner";
import styles from "./ProjectEditor.module.scss";

/** The browser-side re-check of the Project form (lib/live-errors.ts). */
const projectLiveCheck = liveCheckFor(PROJECT_FORM_KIND);
const projectEditedSince = editedSinceFor(PROJECT_FORM_KIND);

/** Copy: EXPERIENCE.md's where it has the string, else Draft copy. */
export const EDITOR_COPY = {
  newTitle: "New project",
  editTitle: "Edit project",
  loading: "Loading project…",
  loadFailed: "Could not load this project.",
  notFound: "Project not found.",
  backToProjects: "Back to projects",
  saveFailed: "Could not save. Your changes are still here.",
  gone: "Not saved: this project no longer exists. Your changes are still here.",
  unresolved:
    "Could not confirm whether this project was created. Your changes are still here. Check the Projects list before you create it again.",
  projectsNewTab: "Projects (opens in a new tab)",
  checkAgain: "Check again",
  createNew: "Create as a new project",
  tryAgain: "Try again",
} as const;

/**
 * Preview from the editor (story 8.8): the dialog's buttons are
 * EXPERIENCE.md's; the title, body and the reasons Preview is unavailable
 * are Draft copy, except the Published reason (EXPERIENCE.md).
 */
export const PREVIEW_COPY = {
  title: "Save before previewing?",
  body: "Preview shows the saved version. Save your changes to see them in Preview.",
  saveAndPreview: "Save and preview",
  cancel: "Cancel",
  neverSaved: "Save the project to preview it.",
  published:
    "Nothing to preview: the published version matches your saved version.",
} as const;

/** Discard Pending Changes (EXPERIENCE.md button and title; Draft copy). */
export const DISCARD_COPY = {
  discard: "Discard changes",
  discarding: "Discarding…",
  consequence:
    "Returns the project to its published version. The live version does not change.",
  title: (title: string) => `Discard Pending Changes: ${title}`,
  body: "Your saved edits are removed and the project returns to its published version. The live version does not change.",
  dirty: "Your unsaved edits on this page are lost too.",
  refused: "Could not discard. Nothing changed.",
  unknown:
    "Could not confirm whether the Pending Changes were discarded. Your edits are still here.",
  checkAgain: "Check again",
} as const;

const kilobytes = (bytes: number) =>
  `${Math.ceil(bytes / 1024).toLocaleString("en-GB")} KB`;

/**
 * Draft copy: a Save over the API's request size limit, with the measured
 * size when the editor measured it (null: the server refused it).
 */
export function tooLargeMessage(bytes: number | null): string {
  const size =
    bytes === null
      ? `the limit is ${kilobytes(REQUEST_BODY_LIMIT_BYTES)}`
      : `${kilobytes(bytes)}; the limit is ${kilobytes(REQUEST_BODY_LIMIT_BYTES)}`;
  return `Not saved: this project is too large to save at once (${size}). Shorten the longest texts or remove some links or formatting, then Save again. Your changes are still here.`;
}

const LABEL_OPTIONS = [
  { value: "", label: "Not chosen yet" },
  { value: "commercial", label: "Commercial" },
  { value: "personal", label: "Personal" },
] as const satisfies readonly {
  value: ProjectForm["evidenceLabel"];
  label: string;
}[];

const TIER1 = "Translate (Tier-1)";
const NOT_TRANSLATED = "Not translated";
/** Draft copy. */
const RICH_TEXT_HINT =
  "Format with the toolbar or keyboard shortcuts. Tab moves out of the field.";
const TECHNOLOGIES_HINT =
  "Press Enter to add. Add several at once separated by commas: React, TypeScript. Drag a technology, or use its menu, to reorder.";
const PERIOD_HINT =
  "Month and year. Choose Ongoing if the project has not ended.";
/** Draft copy: the end date while Ongoing is on. */
export const ONGOING_NO_END = "Ongoing: no end date.";
export const ongoingKeepsEnd = (end: string) =>
  `${end} is kept here but not saved while Ongoing is on.`;

/** No ADR has a number before the first Publish. */
const NO_NUMBERS: Readonly<Record<string, number>> = {};

/** Draft copy (EXPERIENCE.md): the Commercial lock, as text. */
export const NDA_LOCKED =
  "Always NDA-sensitive — set by the Commercial Evidence Label";

type Load =
  | { readonly kind: "loading" }
  | { readonly kind: "ready" }
  | { readonly kind: "failed" }
  | { readonly kind: "not_found" }
  /** Deleted here: the page is on its way to the list. */
  | { readonly kind: "deleted" };

/** The item actions, as requests (story 12.1). */
type Withdrawal = "unpublish" | "delete";

type Alert =
  | { readonly kind: "failure"; readonly key: number }
  | { readonly kind: "gone"; readonly key: number }
  | { readonly kind: "unresolved"; readonly key: number }
  | {
      readonly kind: "too_large";
      readonly key: number;
      readonly bytes: number | null;
    }
  /** A Publish whose answer was lost and whose item could not be read. */
  | { readonly kind: "publish_unresolved"; readonly key: number }
  /** An Unpublish or a Delete whose outcome is unknown: only a check follows. */
  | {
      readonly kind: "withdrawal_unknown";
      readonly key: number;
      readonly action: Withdrawal;
      /** The ETag it was sent with. */
      readonly ifMatch: string;
    }
  | {
      /** A Discard known not to have happened: [Try again] sends it again. */
      readonly kind: "discard_refused" | "discard_unknown";
      readonly key: number;
      /** The form at the Discard's confirmation (D2, D4). */
      readonly snapshot: ProjectForm;
      /** The ETag the Discard was sent with. */
      readonly ifMatch: string;
    };

/** A 412's facts: the reason, when, and the current version's ETag. */
interface Stale {
  readonly reason: PreconditionReason;
  readonly savedAt: string | null;
  readonly etag: string | null;
}

/** The conflict banner's state (plan I/O matrix). */
interface Conflict extends Stale {
  readonly key: number;
  /**
   * `choice`: unsaved edits, the Owner chooses. `reloaded`: no edits, the
   * editor reloaded quietly. `unloaded`: no edits, but the quiet reload did
   * not go through; only [Load the saved version] is offered.
   */
  readonly mode: ConflictMode;
  /** What [Copy my changes] compares the form with. */
  readonly base: ProjectForm;
  /** A Copy, Keep or Load that did not go through. */
  readonly notice: { readonly key: number; readonly text: string } | null;
}

type Busy = "save" | "keep" | "load" | "discard" | "publish" | Withdrawal;
type ConflictMode = "choice" | "reloaded" | "unloaded";
type DialogKind =
  | "keep"
  | "load"
  | "discard"
  | "preview"
  | "publish-save"
  | "publish"
  | Withdrawal;

/** A status change to announce; `key` repeats an announcement. */
interface Announcement {
  readonly key: number;
  readonly text: string;
  readonly assertive: boolean;
}

/** The action bar's place: top from bp-medium, bottom (sticky) below it. */
const WIDE = "(min-width: 720px)";
function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const isWide = () => window.matchMedia(WIDE).matches;

export interface ProjectEditorProps {
  /** `?id=` when opened on a Project; `null` for a new one. */
  readonly initialId: string | null;
  /** A new Project was created: the URL is about to gain its id. */
  onCreated(id: string): void;
}

export function ProjectEditor({ initialId, onCreated }: ProjectEditorProps) {
  const router = useRouter();
  const guard = useLeaveGuard();
  const { signedOut } = useSession();
  const api = useMemo(() => httpEditorApi(), []);
  const wide = useSyncExternalStore(subscribeWide, isWide, () => true);

  const [load, setLoad] = useState<Load>(
    initialId === null ? { kind: "ready" } : { kind: "loading" },
  );
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [confirmed, setConfirmed] = useState<Confirmed>(NEW_PROJECT);
  const [form, setForm] = useState<ProjectForm>(NEW_PROJECT.form);
  // The latest form, for answers that arrive after the Owner typed (D4).
  const formRef = useRef(form);
  useLayoutEffect(() => {
    formRef.current = form;
  });
  // The images of the text as it is now: the image dialog asks.
  usePlacedImages(useCallback(() => placedInForm(formRef.current), []));
  // One request at a time: Save, Keep, Load and Discard share the guard.
  const [busy, setBusy] = useState<Busy | null>(null);
  const inFlight = useRef(false);
  const [unknown, setUnknown] = useState<Unknown | null>(null);
  // The last failed validation attempt; its errors are re-checked as the
  // Owner edits (lib/live-errors.ts).
  const [attempt, setAttempt] = useState<ValidationAttempt<FieldId> | null>(
    null,
  );
  // Which gate the shown errors come from: a Save, or the publish tier.
  const [alert, setAlert] = useState<Alert | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  // The form [Copy my changes] copied; the status says so until it changes.
  const [copiedForm, setCopiedForm] = useState<ProjectForm | null>(null);
  const keys = useRef(0);
  const nextKey = () => (keys.current += 1);
  const [expired, setExpired] = useState(0);
  const [savedTime, setSavedTime] = useState<string | null>(null);
  // The item to preview after a confirmed [Save and preview], until it opens.
  const previewAfterSave = useRef<string | null>(null);
  // Every Preview starts in the CMS's theme (story 14.2), read as it opens.
  const { theme } = useTheme();
  // Which locale each localized field shows (its own switch; not saved).
  const [locales, setLocales] = useState<Readonly<Record<string, Locale>>>({});
  // The one expanded card of each repeatable section (story 14.2), by its
  // entry id (none: all collapsed); cards load collapsed.
  const [expanded, setExpanded] = useState<
    Readonly<Partial<Record<ProjectCollection, string>>>
  >({});
  // A render that applies a pending focus when nothing else changed.
  const [, setFocusRequest] = useState(0);
  // Publish Review's refusal (nothing changed), and [Rebuild site].
  const [refusal, setRefusal] = useState<{
    readonly key: number;
    readonly text: string;
    readonly ndaBlocked: boolean;
  } | null>(null);
  // An item action's refusal, in its confirmation, and what blocks it.
  const [withdrawRefusal, setWithdrawRefusal] = useState<{
    readonly key: number;
    readonly text: string;
  } | null>(null);
  const [blocked, setBlocked] = useState<{
    readonly action: Withdrawal;
    readonly referrers: readonly ItemReferrer[];
  } | null>(null);
  const [rebuilding, setRebuilding] = useState(false);
  const [rebuildFailed, setRebuildFailed] = useState(false);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  const summaryRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const conflictRef = useRef<HTMLDivElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const stateTextRef = useRef<HTMLParagraphElement>(null);
  const statusTextRef = useRef<HTMLParagraphElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  // What to focus after the next render: a message, a field, or (a card's
  // toggle or menu, after a structural edit) an element by its id.
  const pendingFocus = useRef<
    RefObject<HTMLElement | null> | FieldId | { readonly id: string } | null
  >(null);

  const dirty = load.kind === "ready" && !formsEqual(form, confirmed.form);
  // The missing Ukrainian (story 18.2): of what the form holds now, for the
  // summary and the fields, and of the saved version, for Publish Review.
  const gaps = useMemo(() => projectGaps(form, confirmed), [form, confirmed]);
  const missing = useMemo(() => gapFields(gaps), [gaps]);
  const savedGaps = useMemo(
    () => projectGaps(confirmed.form, confirmed),
    [confirmed],
  );
  const id = confirmed.id ?? initialId;
  useUnsavedChanges(dirty, editorPath(id));

  // The statuses (story 9.12): this item's changes are announced.
  const itemId = confirmed.id;
  const publication = usePublication(
    useCallback(() => (itemId === null ? [] : [itemId]), [itemId]),
    useCallback((changes: readonly StatusChange[]) => {
      const [change] = changes;
      if (change === undefined) return;
      // A later read changed the status: Rebuild's message no longer holds.
      setRebuildFailed(false);
      setAnnouncement((current) => ({
        key: (current?.key ?? 0) + 1,
        text: change.text.label,
        assertive: change.text.assertive,
      }));
    }, []),
  );

  // After the clean state is reported (the effect above runs first), open
  // Preview through the leave guard, which would still ask if anything were
  // unsaved: it is never bypassed. One chance only: an edit that is still
  // unsaved by then cancels it.
  useEffect(() => {
    const saved = previewAfterSave.current;
    if (saved === null) return;
    previewAfterSave.current = null;
    if (!dirty) guard.go(previewPath({ id: saved, theme }));
  });

  // After a Delete: the editor is clean by now (nothing is left to save), so
  // this leaves without asking.
  const deleted = load.kind === "deleted";
  const { go } = guard;
  useEffect(() => {
    if (deleted) go("/projects/");
  }, [deleted, go]);

  // D8: the title is "Portfolio CMS", marked "• " only while unsaved.
  useEffect(() => {
    const title = dirty ? `• ${PRODUCT_NAME}` : PRODUCT_NAME;
    if (document.title !== title) document.title = title;
  }, [dirty]);
  useEffect(
    () => () => {
      if (document.title !== PRODUCT_NAME) document.title = PRODUCT_NAME;
    },
    [],
  );

  // Load `?id=`: a malformed id names no Project, without a request.
  useEffect(() => {
    if (initialId === null) return;
    let active = true;
    const done = (next: Load) => {
      if (active) setLoad(next);
    };
    if (!contentItemIdSchema.safeParse(initialId).success) {
      queueMicrotask(() => done({ kind: "not_found" }));
      return () => {
        active = false;
      };
    }
    void api.read(initialId).then((result) => {
      if (!active) return;
      if (result.kind === "ok" && typeof result.etag === "string") {
        const loaded = confirmedFrom(result.data, result.etag);
        setConfirmed(loaded);
        setForm(loaded.form);
        done({ kind: "ready" });
      } else if (result.kind === "not_found") {
        done({ kind: "not_found" });
      } else if (result.kind === "unauthenticated") {
        // Nothing is entered yet: the sign-in gate shows in place.
        signedOut("expired");
      } else {
        done({ kind: "failed" });
      }
    });
    return () => {
      active = false;
    };
  }, [api, initialId, loadAttempt, signedOut]);

  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (target === null) return;
    // A field gets native focus; a message or Save shows its ring only for
    // keyboard use (lib/focus.ts).
    if (typeof target === "string") focusField(target);
    else if ("id" in target) focusFor(document.getElementById(target.id));
    else focusFor(target.current);
  });

  const update = useCallback(
    <K extends keyof ProjectForm>(key: K, value: ProjectForm[K]) => {
      setForm((current) => {
        const next = { ...current, [key]: value };
        // Commercial ⇒ NDA-sensitive; it stays checked if the label changes back.
        if (key === "evidenceLabel" && value === "commercial") {
          next.ndaSensitive = true;
        }
        return next;
      });
    },
    [],
  );

  const onText = useCallback(
    (key: TitleKey, value: string) => update(key, value),
    [update],
  );
  const onRichText = useCallback(
    (key: RichTextKey, value: RichText) => update(key, value),
    [update],
  );

  /** Expands a card, collapsing the section's open one. */
  const expand = useCallback((collection: ProjectCollection, id: string) => {
    setExpanded((current) =>
      current[collection] === id ? current : { ...current, [collection]: id },
    );
  }, []);

  const toggle = useCallback((collection: ProjectCollection, id: string) => {
    setExpanded((current) => ({
      ...current,
      [collection]: current[collection] === id ? undefined : id,
    }));
  }, []);

  /** A structural edit of a repeatable section, then what to focus. */
  const edit = useCallback(
    (change: (form: ProjectForm) => ProjectForm, focus: string | null) => {
      setForm(change);
      if (focus !== null) pendingFocus.current = { id: focus };
    },
    [],
  );

  /**
   * Shows a field (its card, expanded; its locale, if localized) and focuses
   * it after render.
   */
  const reveal = useCallback(
    (field: FieldId) => {
      const owner = entryOfField(field);
      if (owner !== null) expand(owner.collection, owner.id);
      const locale = localeOf(field);
      if (locale !== null) {
        const name = field.slice(0, -3);
        setLocales((current) =>
          (current[name] ?? "en") === locale
            ? current
            : { ...current, [name]: locale },
        );
      }
      pendingFocus.current = field;
      setFocusRequest((count) => count + 1);
    },
    [expand],
  );

  /** Focuses `target` after the next render, even if nothing else changed. */
  /**
   * A failed attempt at `tier`: its issues grouped, and the browser's check
   * of the current form, which later re-checks them.
   */
  function failed(
    tier: ValidationTier,
    issues: readonly FieldIssue[],
    base: Confirmed = confirmed,
  ): FieldErrors {
    const current = formRef.current;
    const found = groupIssues(issues, current);
    const check = groupIssues(projectLiveCheck(tier, current, base), current);
    setAttempt(validationAttempt(nextKey(), tier, found, check, current));
    return found;
  }

  function focusNext(target: RefObject<HTMLElement | null>) {
    pendingFocus.current = target;
    setFocusRequest((count) => count + 1);
  }

  // An image upload that found the session expired (story 15.1).
  useSessionExpired(() => {
    setExpired((count) => count + 1);
    focusNext(bannerRef);
  });

  function apply(outcome: SaveOutcome, fromAlert: boolean) {
    switch (outcome.kind) {
      case "clean":
        return;
      case "saved": {
        const created = confirmed.id === null && outcome.confirmed.id !== null;
        setConfirmed(outcome.confirmed);
        setForm((current) =>
          mergeAfterSave(current, outcome.sent, outcome.confirmed.form),
        );
        setUnknown(null);
        setAttempt(null);
        setAlert(null);
        setConflict(null);
        setExpired(0);
        setSavedTime(
          clock(outcome.confirmed.savedAt ?? new Date().toISOString()),
        );
        if (fromAlert) pendingFocus.current = saveRef;
        if (created && outcome.confirmed.id !== null) {
          onCreated(outcome.confirmed.id);
          router.replace(editorPath(outcome.confirmed.id), { scroll: false });
        }
        return;
      }
      case "invalid": {
        const grouped = failed("save", outcome.issues);
        refreshAfterRefusal(outcome.issues);
        setUnknown(outcome.unknown);
        // An unresolved create and an unchecked Discard stay until
        // resolved (the conflict too: it is not an alert).
        if (alert?.kind !== "unresolved" && alert?.kind !== "discard_unknown") {
          setAlert(null);
        }
        const [first] = grouped.byField.keys();
        if (errorCount(grouped) === 1 && first !== undefined) reveal(first);
        else pendingFocus.current = summaryRef;
        return;
      }
      case "stale":
        // Handled by `conflicted` (it may read the item); never here.
        return;
      case "expired":
        setUnknown(outcome.unknown);
        setExpired((count) => count + 1);
        pendingFocus.current = bannerRef;
        return;
      case "not_found":
        setConflict(null);
        setAlert({ kind: "gone", key: nextKey() });
        if (fromAlert) pendingFocus.current = alertRef;
        return;
      case "failed":
        setUnknown(outcome.unknown);
        setAttempt(null);
        setAlert({ kind: "failure", key: nextKey() });
        if (fromAlert) pendingFocus.current = alertRef;
        return;
      case "too_large":
        // Nothing was sent or written: content, dirty state and the
        // If-Match stay; an unresolved create stays unresolved.
        setUnknown(outcome.unknown);
        setAttempt(null);
        setAlert({ kind: "too_large", key: nextKey(), bytes: outcome.bytes });
        pendingFocus.current = alertRef;
        return;
      case "unresolved":
        setUnknown(outcome.unknown);
        setAttempt(null);
        setAlert({ kind: "unresolved", key: nextKey() });
        if (fromAlert || alert?.kind !== "unresolved") {
          pendingFocus.current = alertRef;
        }
        return;
    }
  }

  /** Runs one request under the shared guard; a second press does nothing. */
  async function run(kind: Busy, task: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    try {
      await task();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  /** One Save through the shared flow; its outcome, or `null` if none ran. */
  async function save(
    mode: "save" | "create-new",
    fromAlert = false,
  ): Promise<SaveOutcome | null> {
    let result: SaveOutcome | null = null;
    await run("save", async () => {
      const outcome = await runSave({ form, confirmed, unknown, mode }, api);
      result = outcome;
      if (outcome.kind === "stale") {
        setUnknown(outcome.unknown);
        setAttempt(null);
        await conflicted(outcome);
      } else {
        apply(outcome, fromAlert);
      }
    });
    return result;
  }

  /**
   * [Save and preview] (story 8.8): the same Save as [Save], with its
   * If-Match, conflict, expiry and unknown-outcome handling. Preview opens
   * only after a confirmed Save with no edit typed meanwhile, once the
   * editor reports itself clean (the effect below); any other outcome stays
   * here with its message, and the edits stay.
   */
  async function saveAndPreview() {
    setDialog(null);
    const sentFrom = formRef.current;
    const outcome = await save("save");
    if (outcome?.kind !== "saved" || outcome.confirmed.id === null) return;
    if (!formsEqual(formRef.current, sentFrom)) return;
    previewAfterSave.current = outcome.confirmed.id;
    setFocusRequest((count) => count + 1);
  }

  /**
   * Shows the conflict banner (with a choice unless `mode` says otherwise);
   * the edits stay. It replaces any earlier message about a write.
   */
  function showConflict(
    stale: Stale,
    mode: ConflictMode = "choice",
    base: ProjectForm = confirmed.form,
  ) {
    setAlert(null);
    setConflict({ ...stale, key: nextKey(), mode, base, notice: null });
    focusNext(conflictRef);
  }

  /** A line in the banner after a Copy, Keep or Load that did not go through. */
  function showNotice(text: string) {
    setConflict(
      (current) => current && { ...current, notice: { key: nextKey(), text } },
    );
    focusNext(noticeRef);
  }

  /**
   * A 412 (or a Discard check that found another version, `current`). With
   * unsaved edits: the banner, nothing else changes. Without: the item is
   * read and shown quietly, unless the Owner types meanwhile (D4).
   */
  async function conflicted(stale: Stale, current?: Confirmed) {
    if (!formsEqual(formRef.current, confirmed.form) || confirmed.id === null) {
      showConflict(stale);
      return;
    }
    const snapshot = formRef.current;
    const loaded = current
      ? ({ kind: "loaded", confirmed: current } as const)
      : await runLoad(confirmed.id, api);
    switch (loaded.kind) {
      case "loaded":
        adopt(
          loaded.confirmed,
          snapshot,
          "reload",
          describeRead(stale, loaded.confirmed),
        );
        return;
      case "expired":
        // The conflict stays, to load the current version after sign-in.
        showConflict(stale, "unloaded");
        setExpired((count) => count + 1);
        focusNext(bannerRef);
        return;
      case "not_found":
        apply({ kind: "not_found" }, true);
        return;
      case "failed":
        showConflict(stale, "unloaded");
        return;
    }
  }

  /**
   * A version the API confirmed (a quiet reload, Load or Discard) becomes
   * the baseline. The form is replaced only if it still equals `snapshot`,
   * the form when the request started; otherwise the edits stay, the
   * banner asks again, and a plain Save keeps its If-Match, so it is stale
   * too (only a confirmed Keep, with this version's ETag, writes over it).
   */
  function adopt(
    next: Confirmed,
    snapshot: ProjectForm,
    why: "reload" | "load" | "discard",
    stale: Omit<Stale, "etag">,
  ) {
    setAlert(null);
    // The API answered: the session is valid again.
    setExpired(0);
    const result = arrival(formRef.current, snapshot, next, confirmed);
    if (result.kind === "keep_edits") {
      // The edits stay, and so do their field errors.
      setConfirmed(result.confirmed);
      showConflict({ ...stale, etag: result.etag }, "choice", result.base);
      return;
    }
    setConfirmed(next);
    setForm(next.form);
    setAttempt(null);
    setUnknown(null);
    setSavedTime(null);
    if (why === "reload") {
      showConflict({ ...stale, etag: next.etag }, "reloaded", next.form);
    } else {
      setConflict(null);
      focusNext(stateTextRef);
    }
  }

  /** [Keep my version], confirmed: the conflict's ETag, never a newer one. */
  async function keep() {
    setDialog(null);
    const etag = conflict?.etag;
    if (etag == null) return;
    await run("keep", async () => {
      const outcome = await runKeep({ form, confirmed, etag }, api);
      switch (outcome.kind) {
        case "stale":
          // A newer change: a new decision, never an automatic overwrite.
          await conflicted(outcome);
          return;
        case "failed":
          if (outcome.unknown === null) {
            showNotice(EDITOR_COPY.saveFailed);
          } else {
            // No answer: the 8.3 [Try again] reconciliation, same ETag.
            setConflict(null);
            apply(outcome, true);
          }
          return;
        case "saved":
        case "not_found":
          apply(outcome, true);
          return;
        case "clean":
        case "unresolved":
          return;
        default:
          // Refused before or by the API: the earlier unknown state stays.
          apply({ ...outcome, unknown }, true);
      }
    });
  }

  /** [Load the saved version], confirmed. */
  async function loadSaved() {
    setDialog(null);
    const id = confirmed.id;
    if (id === null || conflict === null) return;
    const snapshot = form;
    await run("load", async () => {
      const loaded = await runLoad(id, api);
      switch (loaded.kind) {
        case "loaded":
          adopt(
            loaded.confirmed,
            snapshot,
            "load",
            describeRead(conflict, loaded.confirmed),
          );
          return;
        case "expired":
          setExpired((count) => count + 1);
          focusNext(bannerRef);
          return;
        case "not_found":
          apply({ kind: "not_found" }, true);
          return;
        case "failed":
          showNotice(CONFLICT_COPY.loadFailed);
          return;
      }
    });
  }

  /** What a Discard, or its check, ended in. */
  async function discarded(
    outcome: DiscardOutcome,
    snapshot: ProjectForm,
    ifMatch: string,
  ) {
    switch (outcome.kind) {
      case "discarded":
        adopt(outcome.confirmed, snapshot, "discard", {
          reason: "discarded",
          savedAt: new Date().toISOString(),
        });
        return;
      case "stale":
        setAlert(null);
        await conflicted(outcome, outcome.current);
        return;
      case "refused":
      case "unknown":
        setAlert({
          kind:
            outcome.kind === "refused" ? "discard_refused" : "discard_unknown",
          key: nextKey(),
          snapshot,
          ifMatch,
        });
        focusNext(alertRef);
        return;
      case "expired":
        if (outcome.unknown) {
          // Still to be checked after the sign-in: [Check again] stays.
          setAlert({
            kind: "discard_unknown",
            key: nextKey(),
            snapshot,
            ifMatch,
          });
        }
        setExpired((count) => count + 1);
        focusNext(bannerRef);
        return;
      case "not_found":
        apply({ kind: "not_found" }, true);
        return;
    }
  }

  /** Discard Pending Changes (confirmed, or [Try again] after nothing changed). */
  async function discard(snapshot: ProjectForm, ifMatch: string | null) {
    setDialog(null);
    const id = confirmed.id;
    if (id === null || ifMatch === null) return;
    await run("discard", async () => {
      await discarded(await runDiscard(id, ifMatch, api), snapshot, ifMatch);
    });
  }

  /** [Check again]: reads the item; never sends the Discard again (D3). */
  async function checkAgain(snapshot: ProjectForm, ifMatch: string) {
    const id = confirmed.id;
    if (id === null) return;
    await run("discard", async () => {
      await discarded(await checkDiscard(id, ifMatch, api), snapshot, ifMatch);
    });
  }

  /** The publish tier refused (browser or 422): the summary takes focus. */
  function showPublishErrors(
    issues: readonly FieldIssue[],
    base: Confirmed = confirmed,
  ) {
    setAlert(null);
    failed("publish", issues, base);
    focusNext(summaryRef);
  }

  /** Gates (2) and (3): the saved version's publish tier, then the review. */
  function review(saved: Confirmed) {
    const issues = checkPublishable(saved.content);
    if (issues.length > 0) {
      showPublishErrors(issues, saved);
      return;
    }
    setRefusal(null);
    setDialog("publish");
  }

  /** [Publish]: gate (1) asks to save first; otherwise the review. */
  function startPublish() {
    const action = publishAction({
      id: confirmed.id,
      contentState: confirmed.contentState,
      dirty,
      unknownSave: unknown !== null,
      busy: busy !== null,
    });
    if (action.kind === "ask") setDialog("publish-save");
    else if (action.kind === "review") review(confirmed);
  }

  /**
   * [Save and review publish]: the same Save as [Save]; the review opens
   * only after a confirmed Save with no edit typed meanwhile.
   */
  async function saveAndReview() {
    setDialog(null);
    const sentFrom = formRef.current;
    const outcome = await save("save");
    if (outcome?.kind !== "saved" || outcome.confirmed.id === null) return;
    if (!formsEqual(formRef.current, sentFrom)) return;
    review(outcome.confirmed);
  }

  /** The item the API confirmed after a Publish (or its check). */
  async function published(next: Confirmed) {
    setDialog(null);
    setRefusal(null);
    setConfirmed(next);
    setForm(next.form);
    setAttempt(null);
    setUnknown(null);
    setAlert(null);
    setConflict(null);
    setExpired(0);
    setSavedTime(null);
    setRebuildFailed(false);
    // The status now, from the API; focus goes to it once it is shown, or
    // to the state text when the re-read item has none (not published).
    await publication.refresh();
    focusNext(
      next.id !== null && hasVisibility(next.contentState)
        ? statusTextRef
        : stateTextRef,
    );
  }

  /** What one Publish (gate 4), or its check, ended in. */
  async function publishedOutcome(outcome: PublishOutcome) {
    switch (outcome.kind) {
      case "published":
      case "reread":
        await published(outcome.confirmed);
        return;
      case "refused":
        setRefusal({
          key: nextKey(),
          text: outcome.message,
          ndaBlocked: outcome.ndaBlocked === true,
        });
        return;
      case "invalid":
        setDialog(null);
        showPublishErrors(outcome.issues);
        refreshAfterRefusal(outcome.issues);
        return;
      case "stale":
        setDialog(null);
        await conflicted(outcome);
        return;
      case "expired":
        setDialog(null);
        setExpired((count) => count + 1);
        focusNext(bannerRef);
        return;
      case "not_found":
        setDialog(null);
        apply({ kind: "not_found" }, true);
        return;
      case "unresolved":
        setDialog(null);
        setAlert({ kind: "publish_unresolved", key: nextKey() });
        focusNext(alertRef);
        return;
    }
  }

  /** The confirmed Publish: one request with the reviewed ETag. */
  async function publish(ndaConfirmation?: NdaConfirmation) {
    const id = confirmed.id;
    const etag = confirmed.etag;
    if (id === null || etag === null) return;
    await run("publish", async () => {
      await publishedOutcome(await runPublish(id, etag, api, ndaConfirmation));
    });
  }

  /** [Check again] after a lost Publish answer: a read, never a Publish. */
  async function checkPublished() {
    const id = confirmed.id;
    if (id === null) return;
    await run("publish", async () => {
      await publishedOutcome(await checkPublish(id, api));
    });
  }

  /**
   * The item the API confirmed after an Unpublish (or its check). The stored
   * content is what the editor already had, so unsaved edits stay and the next
   * Save writes them; only a check can find other content (saved elsewhere
   * meanwhile), which is the stale-write conflict.
   */
  async function unpublished(next: Confirmed) {
    setDialog(null);
    if (!formsEqual(next.form, confirmed.form)) {
      adopt(next, confirmed.form, "reload", {
        reason: "saved_elsewhere",
        savedAt: next.savedAt,
      });
      await publication.refresh();
      return;
    }
    setConfirmed(next);
    setUnknown(null);
    setAttempt(null);
    setAlert(null);
    setConflict(null);
    setExpired(0);
    setSavedTime(null);
    setRebuildFailed(false);
    await publication.refresh();
    focusNext(statusTextRef);
  }

  /** What both item actions can end in besides their success. */
  async function withdrawalRefused(
    action: Withdrawal,
    outcome: WithdrawRefusal,
    ifMatch: string,
  ) {
    switch (outcome.kind) {
      case "refused":
        if (dialog === action) {
          setWithdrawRefusal({ key: nextKey(), text: outcome.message });
          return;
        }
        // The check after a lost answer: its dialog is long closed.
        setAlert(null);
        setWithdrawRefusal({ key: nextKey(), text: outcome.message });
        setDialog(action);
        return;
      case "blocked":
        setDialog(null);
        setBlocked({ action, referrers: outcome.referrers });
        return;
      case "stale":
        setDialog(null);
        setAlert(null);
        await conflicted(outcome, outcome.current);
        return;
      case "expired":
        setDialog(null);
        setExpired((count) => count + 1);
        focusNext(bannerRef);
        return;
      case "unknown":
        setDialog(null);
        setAlert({
          kind: "withdrawal_unknown",
          key: nextKey(),
          action,
          ifMatch,
        });
        focusNext(alertRef);
        return;
    }
  }

  /** What one Unpublish or Delete, or its check, ended in. */
  async function withdrawn(
    action: Withdrawal,
    outcome: UnpublishOutcome | DeleteOutcome,
    ifMatch: string,
  ) {
    switch (outcome.kind) {
      case "unpublished":
        await unpublished(outcome.confirmed);
        return;
      case "deleted":
        setDialog(null);
        setLoad({ kind: "deleted" });
        return;
      case "not_found":
        setDialog(null);
        apply({ kind: "not_found" }, true);
        return;
      default:
        await withdrawalRefused(action, outcome, ifMatch);
    }
  }

  /** Opens an item action's confirmation, without an earlier refusal. */
  function askWithdrawal(action: Withdrawal) {
    setWithdrawRefusal(null);
    setDialog(action);
  }

  /** The confirmed Unpublish or Delete: one request with the shown version. */
  async function withdraw(action: Withdrawal) {
    const { id, etag } = confirmed;
    if (id === null || etag === null) return;
    setWithdrawRefusal(null);
    await run(action, async () => {
      const send = action === "unpublish" ? runUnpublish : runDelete;
      await withdrawn(action, await send(id, etag, api), etag);
    });
  }

  /** [Check again] after a lost answer: a read, never the request again. */
  async function checkWithdrawal(action: Withdrawal, ifMatch: string) {
    const id = confirmed.id;
    if (id === null) return;
    await run(action, async () => {
      const check = action === "unpublish" ? checkUnpublish : checkDelete;
      await withdrawn(action, await check(id, ifMatch, api), ifMatch);
    });
  }

  /** [Rebuild site]: one request; focus then moves to the status. */
  async function rebuild() {
    if (rebuilding) return;
    setRebuilding(true);
    const ok = await publication.rebuild();
    setRebuilding(false);
    setRebuildFailed(!ok);
    // Focus goes to the status; the message beside it is announced (WCAG
    // 4.1.3), politely, after the focused status is read.
    if (!ok) {
      setAnnouncement((current) => ({
        key: (current?.key ?? 0) + 1,
        text: REBUILD_COPY.failed,
        assertive: false,
      }));
    }
    focusNext(statusTextRef);
  }

  /** [Check again]: one request; focus then moves to the status. */
  async function checkRemovalAgain() {
    const { id } = confirmed;
    if (id === null || publication.checking !== null) return;
    const answered = await publication.check(id);
    if (!answered) {
      setAnnouncement((current) => ({
        key: (current?.key ?? 0) + 1,
        text: REMOVAL_COPY.checkUnconfirmed,
        assertive: false,
      }));
    }
    focusNext(statusTextRef);
  }

  /** [Copy my changes]: non-destructive; a failure changes nothing (D5). */
  async function copyChanges() {
    const copied = form;
    try {
      // Undefined outside a secure context: that is a failure too.
      await navigator.clipboard.writeText(
        changedFieldsText(copied, conflict?.base ?? confirmed.form),
      );
    } catch {
      showNotice(CONFLICT_COPY.copyFailed);
      return;
    }
    setCopiedForm(copied);
    setConflict((current) => current && { ...current, notice: null });
  }

  const storedTitle = confirmed.content.body.title?.en;
  const storedTitleOrUntitled =
    storedTitle !== undefined && storedTitle.trim() !== ""
      ? storedTitle
      : UNTITLED;
  const heading =
    load.kind === "not_found"
      ? EDITOR_COPY.notFound
      : load.kind !== "ready"
        ? EDITOR_COPY.editTitle
        : confirmed.id === null
          ? EDITOR_COPY.newTitle
          : storedTitleOrUntitled;
  // The attempt's errors as they stand now: re-checked on every change.
  const errors: FieldErrors | null =
    attempt === null
      ? null
      : groupIssues(
          currentIssues(
            attempt,
            groupIssues(projectLiveCheck(attempt.tier, form, confirmed), form),
            projectEditedSince(attempt, form),
          ),
          form,
        );
  const fieldErrors = errors?.byField ?? new Map<FieldId, string>();
  const count = errors === null ? 0 : errorCount(errors);
  const status =
    conflict !== null && copiedForm === form
      ? CONFLICT_COPY.copied
      : dirty
        ? STATUS_UNSAVED
        : savedTime === null
          ? ""
          : savedStatus(savedTime);
  const state = CONTENT_STATE_TEXT[confirmed.contentState];
  const pending = confirmed.contentState === "published_with_pending_changes";
  // A Discard whose outcome is unknown is checked before any other (D3).
  const discardUnavailable = busy !== null || alert?.kind === "discard_unknown";

  // The message the last action left, for the bar's [Show message].
  const message: RefObject<HTMLElement | null> | null =
    expired > 0
      ? bannerRef
      : alert !== null
        ? alertRef
        : conflict !== null && conflict.mode !== "reloaded"
          ? conflictRef
          : errors !== null && count > 0
            ? summaryRef
            : null;
  const showMessage =
    message === null
      ? undefined
      : () => {
          if (message === summaryRef && count === 1) {
            const [first] = errors?.byField.keys() ?? [];
            if (first !== undefined) {
              reveal(first);
              return;
            }
          }
          focusFor(message.current, { preventScroll: true });
          message.current?.scrollIntoView({ block: "center" });
        };

  // [Preview]: a Project never saved has nothing to preview, edits or not
  // (its first Save is [Save] alone, which also settles its address);
  // unsaved changes or an unknown outcome need a Save first.
  const needsSave = dirty || unknown !== null;
  const previewAction: PreviewAction =
    busy !== null
      ? { kind: "unavailable", reason: "" }
      : confirmed.id === null
        ? { kind: "unavailable", reason: PREVIEW_COPY.neverSaved }
        : needsSave
          ? { kind: "ask", onAsk: () => setDialog("preview") }
          : confirmed.contentState === "published"
            ? { kind: "unavailable", reason: PREVIEW_COPY.published }
            : {
                kind: "open",
                href: previewPath({ id: confirmed.id, theme }),
                onClick: (event) =>
                  guard.onLinkClick(
                    event,
                    previewPath({ id: confirmed.id ?? "", theme }),
                  ),
              };

  const publishNow = publishAction({
    id: confirmed.id,
    contentState: confirmed.contentState,
    dirty,
    unknownSave: unknown !== null,
    busy: busy !== null,
  });
  const reason = unavailableReasons(
    previewAction.kind === "unavailable" ? previewAction.reason : "",
    publishNow.kind === "unavailable" ? publishNow.reason : "",
    {
      previewNeverSaved: PREVIEW_COPY.neverSaved,
      previewPublished: PREVIEW_COPY.published,
    },
  );

  const actions = (
    <EditorActions
      placement={wide ? "top" : "bottom"}
      dirty={dirty}
      // An unknown outcome may need a Save to reconcile, even when clean.
      // Another request running makes it unavailable for that time.
      canSave={(dirty || unknown !== null) && busy === null}
      saving={busy === "save" || busy === "keep"}
      status={status}
      onSave={() => void save("save")}
      saveRef={saveRef}
      onShowMessage={showMessage}
      preview={previewAction}
      publish={{
        label: publishLabel(confirmed.contentState),
        available: publishNow.kind !== "unavailable",
        onPress: startPublish,
      }}
      reason={reason}
    />
  );

  // The item's publication status (story 9.12): `undefined` while the
  // first read runs or for an item without one; `null` when the API could
  // not answer (Status unavailable).
  const visibility =
    confirmed.id === null || !hasVisibility(confirmed.contentState)
      ? undefined
      : publication.state.kind === "loading"
        ? undefined
        : publication.state.kind === "unavailable"
          ? null
          : (publication.state.publication.items.find(
              (item) => item.id === confirmed.id,
            ) ?? null);
  // An Unpublished item's removal (story 12.1), read the same way.
  const isUnpublished =
    confirmed.id !== null && confirmed.contentState === "unpublished";
  const removal =
    !isUnpublished || publication.state.kind === "loading"
      ? undefined
      : publication.state.kind === "unavailable"
        ? null
        : (publication.state.publication.removals.find(
            (entry) => entry.id === confirmed.id,
          ) ?? null);
  const shownRemoval = removal === undefined ? null : removalText(removal);
  // The item changed elsewhere (a conflict's reload, Load, or a Keep over it):
  // the statuses read before then do not know its state yet. Read once more
  // for each version, so one that is truly unknown is not asked for forever.
  const unknownStatus =
    publication.state.kind === "ready" &&
    (isUnpublished
      ? removal === null
      : visibility === null && hasVisibility(confirmed.contentState));
  const version = `${confirmed.id} ${confirmed.contentState} ${confirmed.etag}`;
  const readFor = useRef<string | null>(null);
  const { refresh } = publication;
  useEffect(() => {
    if (!unknownStatus || readFor.current === version) return;
    readFor.current = version;
    void refresh();
  }, [unknownStatus, version, refresh]);
  const shownStatus = visibility === undefined ? null : statusText(visibility);
  // The status is being read (on arrival, and after Publish): the chip and
  // the line hold its places, so it arrives in place (refinement 2026-12-21).
  const checking =
    confirmed.id !== null &&
    (hasVisibility(confirmed.contentState) || isUnpublished) &&
    publication.state.kind === "loading";
  const available = itemActions({
    contentState: confirmed.contentState,
    removal: removal ?? undefined,
    busy: busy !== null,
  });
  const ndaLine = ndaStateLine(confirmed.nda, confirmed.contentState);
  const publicOrigin =
    publication.state.kind === "ready"
      ? publication.state.publication.publicOrigin
      : null;

  // [Rebuild site], for a visibility or a removal status that offers it, and
  // the message of one that did not answer.
  const rebuildFailure = rebuildFailed && (
    <p className={styles.rebuildFailed}>{REBUILD_COPY.failed}</p>
  );
  const rebuildAction = (
    <>
      {rebuildFailure}
      <div className={styles.stateAction}>
        <button
          type="button"
          aria-disabled={rebuilding ? true : undefined}
          className={styles.secondary}
          onClick={() => void rebuild()}
        >
          {rebuilding ? REBUILD_COPY.rebuilding : REBUILD_COPY.rebuild}
        </button>
        <p className={styles.hint}>{REBUILD_COPY.consequence}</p>
      </div>
    </>
  );

  // One heading for every state, so the focus it takes on arrival stays.
  const header = (
    <header className={styles.header}>
      <Link
        href="/projects/"
        className={styles.back}
        onClick={(event) => guard.onLinkClick(event, "/projects/")}
      >
        <ArrowLeftIcon />
        <span>{EDITOR_COPY.backToProjects}</span>
      </Link>
      <PageHeading>{heading}</PageHeading>
      {load.kind === "ready" && (
        <section aria-label="Content state" className={styles.stateBlock}>
          <StateChip state={confirmed.contentState} />
          {checking ? (
            <VisibilityChip status="checking" />
          ) : (
            shownStatus !== null && (
              <VisibilityChip status={shownStatus.status} />
            )
          )}
          {shownRemoval !== null &&
            (shownRemoval.status === null ? (
              <VisibilityChip status="status_unavailable" />
            ) : (
              <RemovalChip status={shownRemoval.status} />
            ))}
          <p ref={stateTextRef} tabIndex={-1} className={styles.stateText}>
            {state.explanation}
          </p>
          {checking && (
            <div className={styles.visibility}>
              <p className={styles.statusText}>
                {isUnpublished ? REMOVAL_COPY.reading : CHECKING_COPY.text}
              </p>
            </div>
          )}
          {shownStatus !== null && visibility !== undefined && (
            <div className={styles.visibility}>
              <p
                ref={statusTextRef}
                tabIndex={-1}
                className={styles.statusText}
              >
                {shownStatus.status === "live" && visibility !== null ? (
                  <>
                    {liveText(visibility.publishedAt)}
                    {publicOrigin !== null && (
                      <>
                        {" · "}
                        <ExternalLink
                          href={livePageUrl(publicOrigin, visibility.slug)}
                          newTab={REBUILD_COPY.newTab}
                        >
                          {REBUILD_COPY.viewLivePage}
                        </ExternalLink>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <span className={styles.statusLabel}>
                      {shownStatus.label}
                    </span>
                    {` ${shownStatus.explanation}`}
                  </>
                )}
              </p>
              {visibility?.runUrl !== undefined && (
                <p>
                  <ExternalLink
                    href={visibility.runUrl}
                    newTab={REBUILD_COPY.newTab}
                  >
                    {REBUILD_COPY.viewRun}
                  </ExternalLink>
                </p>
              )}
              {shownStatus.rebuild ? rebuildAction : rebuildFailure}
            </div>
          )}
          {shownRemoval !== null && (
            <div className={styles.visibility}>
              <p
                ref={statusTextRef}
                tabIndex={-1}
                className={styles.statusText}
              >
                <span className={styles.statusLabel}>{shownRemoval.label}</span>
                {` ${shownRemoval.explanation}`}
              </p>
              {removal?.takedownUrl !== undefined && (
                <p>
                  <ExternalLink
                    href={removal.takedownUrl}
                    newTab={REBUILD_COPY.newTab}
                  >
                    {REMOVAL_COPY.takedown}
                  </ExternalLink>
                </p>
              )}
              {removal?.runUrl !== undefined && (
                <p>
                  <ExternalLink
                    href={removal.runUrl}
                    newTab={REBUILD_COPY.newTab}
                  >
                    {REBUILD_COPY.viewRun}
                  </ExternalLink>
                </p>
              )}
              {publication.stoppedFollowing &&
                removal !== undefined &&
                removalNeedsFollowing(removal) && (
                  <p>{REMOVAL_COPY.notFollowed}</p>
                )}
              {publication.unanswered === confirmed.id && (
                <p className={styles.rebuildFailed}>
                  {REMOVAL_COPY.checkUnconfirmed}
                </p>
              )}
              {shownRemoval.check && (
                <div className={styles.stateAction}>
                  <button
                    type="button"
                    aria-disabled={
                      publication.checking !== null ? true : undefined
                    }
                    className={styles.secondary}
                    onClick={() => void checkRemovalAgain()}
                  >
                    {publication.checking === confirmed.id
                      ? REMOVAL_COPY.checking
                      : REMOVAL_COPY.checkAgain}
                  </button>
                  <p className={styles.hint}>
                    {publication.checking === confirmed.id
                      ? REMOVAL_COPY.checkRunning
                      : REMOVAL_COPY.checkHint}
                  </p>
                </div>
              )}
              {shownRemoval.rebuild ? rebuildAction : rebuildFailure}
            </div>
          )}
          <TranslationStatus
            version={describedVersion({
              contentState: confirmed.contentState,
              saved: confirmed.id !== null,
              dirty,
            })}
            gaps={gaps}
            onSelect={reveal}
          />
          {ndaLine !== null && <p className={styles.ndaLine}>{ndaLine}</p>}
          {pending && (
            <div className={styles.stateAction}>
              <button
                type="button"
                aria-disabled={discardUnavailable ? true : undefined}
                className={styles.secondary}
                onClick={() => {
                  if (!discardUnavailable) setDialog("discard");
                }}
              >
                {busy === "discard"
                  ? DISCARD_COPY.discarding
                  : DISCARD_COPY.discard}
              </button>
              <p className={styles.hint}>{DISCARD_COPY.consequence}</p>
            </div>
          )}
        </section>
      )}
      {/* The status announcements (story 9.12): live regions present from
          the start, empty until a status changes on its own; assertive for
          a failure (role="alert"'s politeness, without a second alert role
          beside the page's messages). */}
      <p
        aria-live="polite"
        aria-atomic="true"
        className={styles.visuallyHidden}
      >
        {announcement !== null && !announcement.assertive && (
          <span key={announcement.key}>{announcement.text}</span>
        )}
      </p>
      <p
        aria-live="assertive"
        aria-atomic="true"
        className={styles.visuallyHidden}
      >
        {announcement !== null && announcement.assertive && (
          <span key={announcement.key}>{announcement.text}</span>
        )}
      </p>
    </header>
  );

  // Loading: only the delayed indicator (DESIGN.md "Loading"); the heading
  // arrives with the content, so no placeholder heading flashes first.
  if (load.kind === "loading") {
    return <PageLoading label={EDITOR_COPY.loading} />;
  }
  if (deleted) return <PageLoading label={DELETE_COPY.done} />;

  if (load.kind !== "ready") {
    return (
      <div
        className={clsx(
          styles.editor,
          load.kind === "failed" && styles.editorFill,
        )}
      >
        {header}
        {load.kind === "failed" && (
          <PageLoadError
            message={EDITOR_COPY.loadFailed}
            attempt={loadAttempt}
            onRetry={() => {
              setLoad({ kind: "loading" });
              setLoadAttempt((count) => count + 1);
            }}
          />
        )}
      </div>
    );
  }

  const localized = (
    field: LocalizedFieldName,
    name: string,
    hint?: string,
  ) => (
    <LocalizedField
      field={field}
      rich={isRichTextField(field)}
      name={name}
      required
      tier={TIER1}
      hint={hint}
      locale={locales[field] ?? "en"}
      onLocale={(locale) =>
        setLocales((current) => ({ ...current, [field]: locale }))
      }
      form={form}
      errors={fieldErrors}
      missing={missing}
      onText={onText}
      onRichText={onRichText}
      onReveal={reveal as (field: string) => void}
    />
  );

  return (
    <div className={styles.editor}>
      {header}

      {/* One list of siblings: each key is prefixed, so the counters of
          different notices never collide (a duplicate key duplicates DOM). */}
      <div className={styles.notices}>
        {expired > 0 && (
          <SessionBanner key={`session-${expired}`} ref={bannerRef} />
        )}
        {alert !== null && (
          <div
            key={`alert-${alert.key}`}
            ref={alertRef}
            role="alert"
            tabIndex={-1}
            className={styles.banner}
          >
            {alert.kind === "discard_refused" && (
              <div className={styles.inline}>
                <p className={styles.alertText}>{DISCARD_COPY.refused}</p>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => void discard(alert.snapshot, alert.ifMatch)}
                >
                  {EDITOR_COPY.tryAgain}
                </button>
              </div>
            )}
            {alert.kind === "discard_unknown" && (
              <div className={styles.inline}>
                <p className={styles.alertText}>{DISCARD_COPY.unknown}</p>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => void checkAgain(alert.snapshot, alert.ifMatch)}
                >
                  {DISCARD_COPY.checkAgain}
                </button>
              </div>
            )}
            {alert.kind === "failure" && (
              <div className={styles.inline}>
                <p className={styles.alertText}>{EDITOR_COPY.saveFailed}</p>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => void save("save", true)}
                >
                  {EDITOR_COPY.tryAgain}
                </button>
              </div>
            )}
            {alert.kind === "gone" && (
              <p className={styles.alertText}>{EDITOR_COPY.gone}</p>
            )}
            {alert.kind === "publish_unresolved" && (
              <div className={styles.inline}>
                <p className={styles.alertText}>{PUBLISH_COPY.unresolved}</p>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => void checkPublished()}
                >
                  {PUBLISH_COPY.checkAgain}
                </button>
              </div>
            )}
            {alert.kind === "withdrawal_unknown" && (
              <div className={styles.inline}>
                <p className={styles.alertText}>
                  {alert.action === "unpublish"
                    ? UNPUBLISH_COPY.unknown
                    : DELETE_COPY.unknown}
                </p>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() =>
                    void checkWithdrawal(alert.action, alert.ifMatch)
                  }
                >
                  {EDITOR_COPY.checkAgain}
                </button>
              </div>
            )}
            {alert.kind === "too_large" && (
              <p className={styles.alertText}>{tooLargeMessage(alert.bytes)}</p>
            )}
            {alert.kind === "unresolved" && (
              <>
                <p className={styles.alertText}>{EDITOR_COPY.unresolved}</p>
                <p>
                  <a
                    href="/projects/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {EDITOR_COPY.projectsNewTab}
                  </a>
                </p>
                <div className={styles.inline}>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => void save("save", true)}
                  >
                    {EDITOR_COPY.checkAgain}
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => void save("create-new", true)}
                  >
                    {EDITOR_COPY.createNew}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        {conflict !== null && (
          <ConflictBanner
            key={`conflict-${conflict.key}`}
            ref={conflictRef}
            message={
              conflict.mode === "unloaded"
                ? reloadFailedMessage(conflict.reason, conflict.savedAt)
                : conflictMessage(
                    conflict.reason,
                    conflict.savedAt,
                    conflict.mode === "choice",
                  )
            }
            actions={
              conflict.mode === "choice"
                ? "all"
                : conflict.mode === "unloaded"
                  ? "load"
                  : "none"
            }
            canKeep={conflict.etag !== null}
            busy={busy !== null}
            notice={conflict.notice}
            noticeRef={noticeRef}
            onCopy={() => void copyChanges()}
            onKeep={() => setDialog("keep")}
            onLoad={() => setDialog("load")}
          />
        )}
        {errors !== null &&
          attempt !== null &&
          count > 0 &&
          (attempt.summary || count > 1) && (
            <ErrorSummary
              key={`errors-${attempt.key}`}
              ref={summaryRef}
              errors={errors}
              count={count}
              names={
                Object.fromEntries(
                  [...errors.byField.keys()].map((field) => [
                    field,
                    fieldName(field, form),
                  ]),
                ) as Record<FieldId, string>
              }
              title={
                attempt.tier === "publish"
                  ? publishSummaryTitle(count)
                  : undefined
              }
              onSelect={reveal}
            />
          )}
        {errors !== null &&
          attempt?.summary === false &&
          count === 1 &&
          errors.general.length === 1 && (
            <div
              ref={summaryRef}
              tabIndex={-1}
              role="alert"
              className={styles.banner}
            >
              <p className={styles.alertText}>{errors.general[0]}</p>
            </div>
          )}
      </div>

      {wide && actions}

      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => event.preventDefault()}
      >
        <EditorSection
          id="section-overview"
          name="Overview"
          className={styles.fieldGroup}
        >
          {localized("title", "Title")}
          {localized("summary", "Summary", RICH_TEXT_HINT)}
          {localized("role", "Role", RICH_TEXT_HINT)}
          {localized("keyOutcomes", "Key outcomes", RICH_TEXT_HINT)}
        </EditorSection>
        <CaseStudyFields
          form={form}
          errors={fieldErrors}
          missing={missing}
          numbers={confirmed.adrNumbers ?? NO_NUMBERS}
          locales={locales}
          onLocale={(field, locale) =>
            setLocales((current) => ({ ...current, [field]: locale }))
          }
          onText={onText}
          onRichText={onRichText}
          onValue={update}
          onEdit={edit}
          onReveal={reveal as (field: string) => void}
          expanded={expanded}
          onToggle={toggle}
          onExpand={expand}
        />
        {/* The metadata: two columns once there is room (a container
            query, so the nav column and its hidden state count), else the
            fields stack as above. DOM order is the reading order. */}
        <EditorSection
          id="section-details"
          name="Details"
          className={styles.metadata}
        >
          <div className={styles.metadataColumns}>
            <div className={styles.metadataColumn}>
              <EditorField
                field="technologies"
                label="Technologies"
                meta={{ requirement: "Optional", tier: NOT_TRANSLATED }}
                hint={TECHNOLOGIES_HINT}
                error={fieldErrors.get("technologies")}
              >
                {(wiring) => (
                  <TechnologiesInput
                    {...wiring}
                    value={form.technologies}
                    onChange={(value) => update("technologies", value)}
                  />
                )}
              </EditorField>
              <PeriodFields form={form} errors={fieldErrors} update={update} />
            </div>
            <div className={styles.metadataColumn}>
              <EditorField
                field="evidenceLabel"
                label="Evidence label"
                meta={{ requirement: "Required", tier: NOT_TRANSLATED }}
                hint="Commercial work is always NDA-sensitive."
                error={fieldErrors.get("evidenceLabel")}
                className={styles.single}
              >
                {(wiring) => (
                  <Select
                    {...wiring}
                    required
                    options={LABEL_OPTIONS}
                    value={form.evidenceLabel}
                    onChange={(value) => update("evidenceLabel", value)}
                  />
                )}
              </EditorField>
              <NdaField form={form} update={update} />
            </div>
          </div>
        </EditorSection>
      </form>

      {confirmed.id !== null && (
        <ItemActions
          actions={available}
          onUnpublish={() => askWithdrawal("unpublish")}
          onDelete={() => askWithdrawal("delete")}
        />
      )}

      {!wide && actions}

      <ConfirmDialog
        open={dialog === "keep" && conflict !== null}
        title={CONFLICT_COPY.keepTitle}
        body={[
          KEEP_WARNING,
          keepConsequence(
            conflict?.reason ?? "saved_elsewhere",
            conflict?.savedAt ?? null,
          ),
        ]}
        cancelLabel={CONFLICT_COPY.cancel}
        confirmLabel={CONFLICT_COPY.keep}
        onCancel={() => setDialog(null)}
        onConfirm={() => void keep()}
      />
      <ConfirmDialog
        open={dialog === "load" && conflict !== null}
        title={CONFLICT_COPY.loadTitle}
        body={[CONFLICT_COPY.loadBody]}
        cancelLabel={CONFLICT_COPY.cancel}
        confirmLabel={CONFLICT_COPY.load}
        onCancel={() => setDialog(null)}
        onConfirm={() => void loadSaved()}
      />
      <ConfirmDialog
        open={dialog === "discard" && pending}
        title={DISCARD_COPY.title(storedTitleOrUntitled)}
        body={
          dirty ? [DISCARD_COPY.body, DISCARD_COPY.dirty] : [DISCARD_COPY.body]
        }
        cancelLabel={CONFLICT_COPY.cancel}
        confirmLabel={DISCARD_COPY.discard}
        onCancel={() => setDialog(null)}
        onConfirm={() => void discard(form, confirmed.etag)}
      />
      <ConfirmDialog
        open={dialog === "preview"}
        title={PREVIEW_COPY.title}
        body={[PREVIEW_COPY.body]}
        cancelLabel={PREVIEW_COPY.cancel}
        confirmLabel={PREVIEW_COPY.saveAndPreview}
        confirmTone="primary"
        onCancel={() => setDialog(null)}
        onConfirm={() => void saveAndPreview()}
      />
      <ConfirmDialog
        open={dialog === "publish-save"}
        title={PUBLISH_COPY.saveTitle}
        body={[PUBLISH_COPY.saveBody]}
        cancelLabel={PUBLISH_COPY.cancel}
        confirmLabel={PUBLISH_COPY.saveAndReview}
        confirmTone="primary"
        onCancel={() => setDialog(null)}
        onConfirm={() => void saveAndReview()}
      />
      <ConfirmDialog
        open={dialog === "unpublish"}
        title={UNPUBLISH_COPY.title(storedTitleOrUntitled)}
        body={[
          UNPUBLISH_COPY.body,
          UNPUBLISH_COPY.check,
          UNPUBLISH_COPY.cached,
          ...(pending ? [UNPUBLISH_COPY.pending] : []),
          ...(dirty ? [UNPUBLISH_COPY.dirty] : []),
        ]}
        cancelLabel={CONFLICT_COPY.cancel}
        confirmLabel={UNPUBLISH_COPY.confirm}
        busy={busy === "unpublish"}
        busyLabel={UNPUBLISH_COPY.busy}
        notice={dialog === "unpublish" ? withdrawRefusal : null}
        onCancel={() => setDialog(null)}
        onConfirm={() => void withdraw("unpublish")}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        title={DELETE_COPY.title(storedTitleOrUntitled)}
        body={[
          confirmed.contentState === "draft"
            ? DELETE_COPY.draftBody
            : DELETE_COPY.body,
          ...(dirty ? [DELETE_COPY.dirty] : []),
        ]}
        cancelLabel={CONFLICT_COPY.cancel}
        confirmLabel={DELETE_COPY.confirm}
        busy={busy === "delete"}
        busyLabel={DELETE_COPY.busy}
        notice={dialog === "delete" ? withdrawRefusal : null}
        onCancel={() => setDialog(null)}
        onConfirm={() => void withdraw("delete")}
      />
      <BlockedDialog
        open={blocked !== null}
        title={(blocked?.action === "delete"
          ? DELETE_COPY
          : UNPUBLISH_COPY
        ).blockedTitle(storedTitleOrUntitled)}
        referrers={blocked?.referrers ?? []}
        onClose={() => setBlocked(null)}
        onOpen={(event, href) => {
          // Closed first: the leave dialog, if it asks, opens over the page.
          if (!isPlainClick(event)) return;
          setBlocked(null);
          guard.onLinkClick(event, href);
        }}
      />
      <PublishReview
        open={dialog === "publish"}
        title={storedTitleOrUntitled}
        contentState={confirmed.contentState}
        nda={confirmed.nda.review}
        gaps={savedGaps}
        etag={confirmed.etag}
        publishing={busy === "publish"}
        refusal={refusal}
        onCancel={() => setDialog(null)}
        onConfirm={(ndaConfirmation) => void publish(ndaConfirmation)}
      />
    </div>
  );
}

type Update = <K extends keyof ProjectForm>(
  key: K,
  value: ProjectForm[K],
) => void;

/** The period (FR-24): a start date, Ongoing, or an end date. */
function PeriodFields({
  form,
  errors,
  update,
}: {
  readonly form: ProjectForm;
  readonly errors: ReadonlyMap<FieldId, string>;
  update: Update;
}) {
  const metaId = "project-period-meta";
  const hintId = "project-period-hint";
  const group = [metaId, hintId];
  const thisYear = new Date().getFullYear();
  return (
    <fieldset className={styles.period}>
      <legend className={styles.pairLegend}>Period</legend>
      <p id={metaId} className={styles.meta}>
        <span>Optional</span>
        <span className={styles.tier}>{NOT_TRANSLATED}</span>
      </p>
      <p id={hintId} className={styles.hint}>
        {PERIOD_HINT}
      </p>
      <div className={styles.periodRow}>
        <EditorField
          field="periodStart"
          label="Start date"
          describedBy={group}
          error={errors.get("periodStart")}
        >
          {(wiring) => (
            <MonthYearPicker
              {...wiring}
              label="Start date"
              value={form.periodStart}
              defaultYear={thisYear}
              onChange={(value) => update("periodStart", value)}
            />
          )}
        </EditorField>
        {form.periodOngoing ? (
          <div className={styles.field}>
            <span className={styles.label}>End date</span>
            <p className={styles.lockText}>{ONGOING_NO_END}</p>
            {form.periodEnd !== null && (
              <p className={styles.hint}>
                {ongoingKeepsEnd(formatYearMonth(form.periodEnd))}
              </p>
            )}
          </div>
        ) : (
          <EditorField
            field="periodEnd"
            label="End date"
            describedBy={group}
            error={errors.get("periodEnd")}
          >
            {(wiring) => (
              <MonthYearPicker
                {...wiring}
                label="End date"
                value={form.periodEnd}
                defaultYear={form.periodStart?.year ?? thisYear}
                onChange={(value) => update("periodEnd", value)}
              />
            )}
          </EditorField>
        )}
      </div>
      <Checkbox
        id="project-periodOngoing"
        checked={form.periodOngoing}
        describedBy={group.join(" ")}
        onChange={(checked) => update("periodOngoing", checked)}
      >
        Ongoing
      </Checkbox>
    </fieldset>
  );
}

/**
 * The NDA-Sensitive Content flag: a checkbox, or, while the Evidence Label
 * is Commercial, the lock as status text (never a disabled control).
 */
function NdaField({
  form,
  update,
}: {
  readonly form: ProjectForm;
  update: Update;
}) {
  const metaId = "project-ndaSensitive-meta";
  return (
    <div className={styles.field}>
      {form.evidenceLabel === "commercial" ? (
        <>
          <p className={styles.label}>NDA-sensitive content</p>
          <p className={styles.lockText}>{NDA_LOCKED}</p>
        </>
      ) : (
        <>
          <Checkbox
            id="project-ndaSensitive"
            checked={form.ndaSensitive}
            describedBy={metaId}
            onChange={(checked) => update("ndaSensitive", checked)}
          >
            NDA-sensitive content
          </Checkbox>
          <p id={metaId} className={styles.meta}>
            <span>Optional</span>
            <span className={styles.tier}>{NOT_TRANSLATED}</span>
          </p>
        </>
      )}
    </div>
  );
}
