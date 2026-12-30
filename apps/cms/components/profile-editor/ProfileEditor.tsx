"use client";

// The Profile editor (story 13.1; EXPERIENCE.md Editor, Field, Action bar,
// Error summary, Banner, Publish gate order; DESIGN.md CMS register). The
// Profile Singleton always exists (the 0010 seed), so the editor loads it on
// arrival and every Save is a PUT with the ETag of the last confirmed load
// or Save; there is no create, list or id in the address. It runs the
// lifecycle the Project editor runs, through the same flows built from the
// Profile's form (lib/profile.ts): Save with the unknown-outcome
// reconciliation, the stale-write conflict with [Copy my changes], [Keep my
// version] and [Load the saved version], Discard Pending Changes, the
// Publish gates with Publish Review, the publication status with [Rebuild
// site], and Preview of the saved version. It reuses the Project editor's
// parts (action bar, fields, banners, dialogs) and styles. Every failure
// keeps every input exactly as entered; no autosave, no automatic retry,
// nothing in browser storage.
import {
  REQUEST_BODY_LIMIT_BYTES,
  routePath,
  type Locale,
  type NdaConfirmation,
  type PreconditionReason,
  type ProfileSave,
} from "@portfolio/contracts";
import { ExternalLink } from "@portfolio/public-ui";
import { useTheme } from "@portfolio/public-ui/theme";
import { clsx } from "clsx";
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
import { PageHeading } from "@/components/cms-shell/CmsShell";
import {
  PageLoadError,
  PageLoading,
} from "@/components/delayed-loading/DelayedLoading";
import { ConfirmDialog } from "@/components/project-editor/ConfirmDialog";
import {
  CONFLICT_COPY,
  ConflictBanner,
} from "@/components/project-editor/ConflictBanner";
import {
  EditorActions,
  type PreviewAction,
  savedStatus,
  STATUS_UNSAVED,
} from "@/components/project-editor/EditorActions";
import { EditorField, inputId } from "@/components/project-editor/EditorField";
import {
  ErrorSummary,
  focusField,
} from "@/components/project-editor/ErrorSummary";
import { LocalizedField } from "@/components/project-editor/LocalizedField";
import { PublishReview } from "@/components/project-editor/PublishReview";
import { SessionBanner } from "@/components/project-editor/SessionBanner";
import { TranslationStatus } from "@/components/translation-status/TranslationStatus";
import styles from "@/components/project-editor/ProjectEditor.module.scss";
import { StateChip, VisibilityChip } from "@/components/state-chip/StateChip";
import { EditorSection } from "@/components/section-nav/EditorSection";
import { PRODUCT_NAME } from "@/lib/copy";
import { CONTENT_STATE_TEXT } from "@/lib/content-states";
import {
  clock,
  conflictMessage,
  describeRead,
  KEEP_WARNING,
  keepConsequence,
  reloadFailedMessage,
  type DiscardOutcomeOf,
} from "@/lib/conflict-flow";
import { knownCvName } from "@/lib/cv";
import { focusFor } from "@/lib/focus";
import { refreshAfterRefusal } from "@/lib/media";
import { placedInForm, usePlacedImages } from "@/lib/placed-images";
import {
  describedVersion,
  gapFields,
  profileGaps,
} from "@/lib/translation-status";
import {
  httpProfileApi,
  PROFILE_EDITOR_PATH,
  profileConflictFlow,
  profilePreviewPath,
  profilePublishFlow,
  profileSaveFlow,
} from "@/lib/profile";
import {
  CV,
  EMPTY_PROFILE,
  FEATURED,
  groupProfileIssues,
  mergeProfileAfterSave,
  profileChangedText,
  profileErrorCount,
  profileFieldName,
  profileFormsEqual,
  profileLocaleOf,
  textOf,
  toProfileForm,
  type ContactField,
  type ProfileFieldErrors,
  type ProfileFieldId,
  type ProfileFieldIssue,
  type ProfileForm,
  type ProfileFormValue,
  type ProfileLocalizedField,
  PROFILE_FORM_KIND,
  entryOfField,
  type Collection,
} from "@/lib/profile-form";
import { copiedProjectName, fetchList } from "@/lib/projects";
import {
  currentIssues,
  editedSinceFor,
  liveCheckFor,
  validationAttempt,
  type ValidationAttempt,
  type ValidationTier,
} from "@/lib/live-errors";
import {
  hasVisibility,
  liveText,
  ndaStateLine,
  publishAction,
  publishLabel,
  publishSummaryTitle,
  PUBLISH_COPY,
  CHECKING_COPY,
  REBUILD_COPY,
  statusText,
  unavailableReasons,
  type PublishOutcomeOf,
  type StatusChange,
} from "@/lib/publish-flow";
import type { ConfirmedOf, SaveOutcomeOf, UnknownOf } from "@/lib/save-flow";
import { useSession } from "@/lib/session";
import { useSessionExpired } from "@/lib/session-expired";
import { useLeaveGuard, useUnsavedChanges } from "@/lib/unsaved-guard";
import { usePublication } from "@/lib/use-publication";
import { CvField } from "./CvField";
import { EducationFields } from "./EducationFields";
import type { SectionProps } from "./EntryActions";
import { ExperienceFields } from "./ExperienceFields";
import { FeaturedFields, type FeaturedProjects } from "./FeaturedFields";
import { SkillsFields } from "./SkillsFields";

type Confirmed = ConfirmedOf<ProfileSave, ProfileForm>;
type SaveOutcome = SaveOutcomeOf<ProfileSave, ProfileForm, ProfileFieldId>;
type Unknown = UnknownOf<ProfileSave, ProfileForm>;
type DiscardOutcome = DiscardOutcomeOf<ProfileSave, ProfileForm>;
type PublishOutcome = PublishOutcomeOf<
  ProfileSave,
  ProfileForm,
  ProfileFieldId
>;

/** The browser-side re-check of the Profile form (lib/live-errors.ts). */
const profileLiveCheck = liveCheckFor(PROFILE_FORM_KIND);
const profileEditedSince = editedSinceFor(PROFILE_FORM_KIND);

/** The editor's id prefix: its controls are `profile-‹field›`. */
const ID_PREFIX = "profile";

/** Draft copy (the Project editor's wording, for the Profile). */
export const PROFILE_COPY = {
  heading: "Profile",
  loading: "Loading profile…",
  loadFailed: "Could not load the profile.",
  notFound: "The profile does not exist yet.",
  saveFailed: "Could not save. Your changes are still here.",
  gone: "Not saved: the profile could not be found. Your changes are still here.",
  tryAgain: "Try again",
  /** The publication status's link: the Homepage shows the Profile. */
  viewLivePage: "View live homepage",
} as const;

/** Draft copy: Preview from the Profile editor. */
const PREVIEW_COPY = {
  title: "Save before previewing?",
  body: "Preview shows the saved version. Save your changes to see them in Preview.",
  saveAndPreview: "Save and preview",
  cancel: "Cancel",
  published:
    "Nothing to preview: the published version matches your saved version.",
} as const;

/** Draft copy: Discard Pending Changes of the Profile. */
const DISCARD_COPY = {
  discard: "Discard changes",
  discarding: "Discarding…",
  consequence:
    "Returns the profile to its published version. The live version does not change.",
  title: "Discard Pending Changes: Profile",
  body: "Your saved edits are removed and the profile returns to its published version. The live version does not change.",
  dirty: "Your unsaved edits on this page are lost too.",
  refused: "Could not discard. Nothing changed.",
  unknown:
    "Could not confirm whether the Pending Changes were discarded. Your edits are still here.",
  checkAgain: "Check again",
} as const;

const kilobytes = (bytes: number) =>
  `${Math.ceil(bytes / 1024).toLocaleString("en-GB")} KB`;

/** Draft copy: a Save over the API's request size limit. */
function tooLargeMessage(bytes: number | null): string {
  const size =
    bytes === null
      ? `the limit is ${kilobytes(REQUEST_BODY_LIMIT_BYTES)}`
      : `${kilobytes(bytes)}; the limit is ${kilobytes(REQUEST_BODY_LIMIT_BYTES)}`;
  return `Not saved: the profile is too large to save at once (${size}). Shorten the longest texts, then Save again. Your changes are still here.`;
}

const TIER1 = "Translate (Tier-1)";
const NOT_TRANSLATED = "Not translated";
/** Draft copy. */
const INTRODUCTION_HINT =
  "Plain text. Separate paragraphs with a blank line; each becomes one paragraph on the Homepage.";
const PRIMARY_EXPERTISE_HINT =
  "One line, at most 160 characters, such as “Accessible frontend architecture”. Optional to publish; needed for Launch.";
const CONTACT_HINTS: Readonly<Record<ContactField, string>> = {
  email: "Shown as a mailto: link on the Homepage and in the footer.",
  githubUrl: "Your profile page, such as https://github.com/name.",
  linkedinUrl: "Your profile page, such as https://www.linkedin.com/in/name/.",
};

/** Each localized field's shown Locale, by field; English when absent. */
const DEFAULT_LOCALES: Readonly<Record<string, Locale>> = {};

/** The baseline before the Profile has loaded (never shown). */
const NOT_LOADED: Confirmed = {
  id: null,
  etag: null,
  contentState: "published",
  savedAt: null,
  nda: { review: "none", confirmedAt: null },
  content: EMPTY_PROFILE,
  form: toProfileForm(EMPTY_PROFILE),
};

const FAILED: FeaturedProjects = { kind: "failed" };

type Load =
  | { readonly kind: "loading" }
  | { readonly kind: "ready" }
  | { readonly kind: "failed" }
  | { readonly kind: "not_found" };

type Alert =
  | { readonly kind: "failure"; readonly key: number }
  | { readonly kind: "gone"; readonly key: number }
  | {
      readonly kind: "too_large";
      readonly key: number;
      readonly bytes: number | null;
    }
  | { readonly kind: "publish_unresolved"; readonly key: number }
  | {
      readonly kind: "discard_refused" | "discard_unknown";
      readonly key: number;
      readonly snapshot: ProfileForm;
      readonly ifMatch: string;
    };

interface Stale {
  readonly reason: PreconditionReason;
  readonly savedAt: string | null;
  readonly etag: string | null;
}

type ConflictMode = "choice" | "reloaded" | "unloaded";

interface Conflict extends Stale {
  readonly key: number;
  readonly mode: ConflictMode;
  readonly base: ProfileForm;
  readonly notice: { readonly key: number; readonly text: string } | null;
}

type Busy = "save" | "keep" | "load" | "discard" | "publish";
type DialogKind =
  "keep" | "load" | "discard" | "preview" | "publish-save" | "publish";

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

export function ProfileEditor() {
  const guard = useLeaveGuard();
  const { signedOut } = useSession();
  const api = useMemo(() => httpProfileApi(), []);
  const wide = useSyncExternalStore(subscribeWide, isWide, () => true);
  const { confirmedFrom, runSave } = profileSaveFlow;
  const { arrival, checkDiscard, runDiscard, runKeep, runLoad } =
    profileConflictFlow;
  const { checkPublish, checkPublishable, runPublish } = profilePublishFlow;

  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [confirmed, setConfirmed] = useState<Confirmed>(NOT_LOADED);
  const [form, setForm] = useState<ProfileForm>(NOT_LOADED.form);
  // The latest form, for answers that arrive after the Owner typed (D4).
  const formRef = useRef(form);
  useLayoutEffect(() => {
    formRef.current = form;
  });
  // The images of the text as it is now: the image dialog asks.
  usePlacedImages(useCallback(() => placedInForm(formRef.current), []));
  // The Projects the Homepage may feature (story 14.3): read beside the
  // Profile, so a failure leaves the rest of the editor as it is.
  const [projects, setProjects] = useState<FeaturedProjects>({
    kind: "loading",
  });
  const [busy, setBusy] = useState<Busy | null>(null);
  const inFlight = useRef(false);
  const [unknown, setUnknown] = useState<Unknown | null>(null);
  // The last failed validation attempt; its errors are re-checked as the
  // Owner edits (lib/live-errors.ts).
  const [attempt, setAttempt] =
    useState<ValidationAttempt<ProfileFieldId> | null>(null);
  const [alert, setAlert] = useState<Alert | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [copiedForm, setCopiedForm] = useState<ProfileForm | null>(null);
  const keys = useRef(0);
  const nextKey = () => (keys.current += 1);
  const [expired, setExpired] = useState(0);
  const [savedTime, setSavedTime] = useState<string | null>(null);
  const previewAfterSave = useRef(false);
  // Every Preview starts in the CMS's theme (story 14.2), read as it opens.
  const { theme } = useTheme();
  const previewHref = profilePreviewPath("en", "home", theme);
  const [locales, setLocales] = useState(DEFAULT_LOCALES);
  // The one expanded card of each section, by its entry id (none: all
  // collapsed); cards load collapsed.
  const [expanded, setExpanded] = useState<
    Readonly<Partial<Record<Collection, string>>>
  >({});
  const [, setFocusRequest] = useState(0);
  const [refusal, setRefusal] = useState<{
    readonly key: number;
    readonly text: string;
    readonly ndaBlocked: boolean;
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
  // A ref, a field id (its control, via `focusField`) or a DOM id after a
  // structural edit (an added entry's first input, a moved entry's menu).
  const pendingFocus = useRef<
    | RefObject<HTMLElement | null>
    | ProfileFieldId
    | { readonly element: string }
    | null
  >(null);

  const dirty =
    load.kind === "ready" && !profileFormsEqual(form, confirmed.form);
  // The missing Ukrainian (story 18.2): of what the form holds now, for the
  // summary and the fields, and of the saved version, for Publish Review.
  const gaps = useMemo(() => profileGaps(form, confirmed), [form, confirmed]);
  const missing = useMemo(() => gapFields(gaps), [gaps]);
  const savedGaps = useMemo(
    () => profileGaps(confirmed.form, confirmed),
    [confirmed],
  );
  useUnsavedChanges(dirty, PROFILE_EDITOR_PATH);

  // The status: the Profile's changes are announced.
  const itemId = confirmed.id;
  const publication = usePublication(
    useCallback(() => (itemId === null ? [] : [itemId]), [itemId]),
    useCallback((changes: readonly StatusChange[]) => {
      const [change] = changes;
      if (change === undefined) return;
      setRebuildFailed(false);
      setAnnouncement((current) => ({
        key: (current?.key ?? 0) + 1,
        text: change.text.label,
        assertive: change.text.assertive,
      }));
    }, []),
  );

  // Open Preview after a confirmed [Save and preview], through the guard.
  useEffect(() => {
    if (!previewAfterSave.current) return;
    previewAfterSave.current = false;
    if (!dirty) guard.go(previewHref);
  });

  // The title is "Portfolio CMS", marked "• " only while unsaved.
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

  // Load the Singleton on arrival (and on [Try again]).
  useEffect(() => {
    let active = true;
    void api.read("").then((result) => {
      if (!active) return;
      if (result.kind === "ok" && typeof result.etag === "string") {
        const loaded = confirmedFrom(result.data, result.etag);
        setConfirmed(loaded);
        setForm(loaded.form);
        setLoad({ kind: "ready" });
      } else if (result.kind === "not_found") {
        setLoad({ kind: "not_found" });
      } else if (result.kind === "unauthenticated") {
        signedOut("expired");
      } else {
        setLoad({ kind: "failed" });
      }
    });
    return () => {
      active = false;
    };
  }, [api, confirmedFrom, loadAttempt, signedOut]);

  // The Project list, on arrival. An expired session is the Profile's own
  // read's to answer.
  useEffect(() => {
    let active = true;
    void fetchList().then((result) => {
      if (active) setProjects(result === "expired" ? FAILED : result);
    });
    return () => {
      active = false;
    };
  }, []);

  /**
   * The Project list again: after its failure ([Try again]), or quietly when
   * the rows may be out of date (a refused Publish, another version loaded),
   * keeping the last answer meanwhile and when this one fails.
   */
  async function readProjects(quiet: boolean) {
    if (!quiet) {
      setProjects({ kind: "loading" });
      // [Try again] goes with the failure: focus moves to [Add project],
      // which stays, whatever the answer.
      pendingFocus.current = { element: inputId(FEATURED, ID_PREFIX) };
      setFocusRequest((count) => count + 1);
    }
    const result = await fetchList();
    if (result !== "expired" && result.kind === "loaded") setProjects(result);
    else if (!quiet) {
      setProjects(FAILED);
      if (result === "expired") {
        // Never the sign-in gate: the page may hold unsaved edits.
        setExpired((count) => count + 1);
        focusNext(bannerRef);
      }
    }
  }

  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (target === null) return;
    if (typeof target === "string") focusField(target, ID_PREFIX);
    else if ("element" in target) {
      focusFor(document.getElementById(target.element));
    } else focusFor(target.current);
  });

  const update = useCallback((key: string, value: ProfileFormValue) => {
    setForm((current) => ({ ...current, [key]: value }));
  }, []);

  const changeCv = useCallback((hash: string) => update(CV, hash), [update]);

  /** An add, remove or move: the new form, then focus on `element`. */
  const edit = useCallback(
    (change: (form: ProfileForm) => ProfileForm, element: string | null) => {
      setForm(change);
      if (element !== null) {
        pendingFocus.current = { element };
        setFocusRequest((count) => count + 1);
      }
    },
    [],
  );

  /** Expands one card of a section, collapsing the one open before. */
  const expand = useCallback((collection: Collection, id: string) => {
    setExpanded((current) =>
      current[collection] === id ? current : { ...current, [collection]: id },
    );
  }, []);

  /** A card's toggle: expands it, or collapses it when it is open. */
  const toggle = useCallback((collection: Collection, id: string) => {
    setExpanded((current) => ({
      ...current,
      [collection]: current[collection] === id ? undefined : id,
    }));
  }, []);

  /**
   * Shows a field (its card, expanded; its locale, if localized) and focuses
   * it after render.
   */
  const reveal = useCallback(
    (field: string) => {
      const id = field as ProfileFieldId;
      const owner = entryOfField(id);
      if (owner !== null) expand(owner.collection, owner.id);
      const locale = profileLocaleOf(id);
      if (locale !== null) {
        const name = id.slice(0, -3);
        setLocales((current) =>
          (current[name] ?? "en") === locale
            ? current
            : { ...current, [name]: locale },
        );
      }
      pendingFocus.current = id;
      setFocusRequest((count) => count + 1);
    },
    [expand],
  );

  /**
   * A failed attempt at `tier`: its issues grouped on the current form, and
   * the browser's check of that form, which later re-checks them.
   */
  function failed(
    tier: ValidationTier,
    issues: readonly ProfileFieldIssue[],
    base: Confirmed = confirmed,
  ): ProfileFieldErrors {
    const current = formRef.current;
    const found = groupProfileIssues(issues, current);
    const check = groupProfileIssues(
      profileLiveCheck(tier, current, base),
      current,
    );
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
      case "stale":
      case "unresolved":
        return;
      case "saved":
        setConfirmed(outcome.confirmed);
        setForm((current) =>
          mergeProfileAfterSave(current, outcome.sent, outcome.confirmed.form),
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
        return;
      case "invalid": {
        const grouped = failed("save", outcome.issues);
        refreshAfterRefusal(outcome.issues);
        setUnknown(outcome.unknown);
        if (alert?.kind !== "discard_unknown") setAlert(null);
        const [first] = grouped.byField.keys();
        if (profileErrorCount(grouped) === 1 && first !== undefined) {
          reveal(first);
        } else {
          pendingFocus.current = summaryRef;
        }
        return;
      }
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
        setUnknown(outcome.unknown);
        setAttempt(null);
        setAlert({ kind: "too_large", key: nextKey(), bytes: outcome.bytes });
        pendingFocus.current = alertRef;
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

  async function save(fromAlert = false): Promise<SaveOutcome | null> {
    let result: SaveOutcome | null = null;
    await run("save", async () => {
      const outcome = await runSave(
        { form, confirmed, unknown, mode: "save" },
        api,
      );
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

  async function saveAndPreview() {
    setDialog(null);
    const sentFrom = formRef.current;
    const outcome = await save();
    if (outcome?.kind !== "saved") return;
    if (!profileFormsEqual(formRef.current, sentFrom)) return;
    previewAfterSave.current = true;
    setFocusRequest((count) => count + 1);
  }

  function showConflict(
    stale: Stale,
    mode: ConflictMode = "choice",
    base: ProfileForm = confirmed.form,
  ) {
    setAlert(null);
    setConflict({ ...stale, key: nextKey(), mode, base, notice: null });
    focusNext(conflictRef);
  }

  function showNotice(text: string) {
    setConflict(
      (current) => current && { ...current, notice: { key: nextKey(), text } },
    );
    focusNext(noticeRef);
  }

  /** A 412: with unsaved edits the banner; without, a quiet reload (D4). */
  async function conflicted(stale: Stale, current?: Confirmed) {
    if (
      !profileFormsEqual(formRef.current, confirmed.form) ||
      confirmed.id === null
    ) {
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

  /** A version the API confirmed becomes the baseline (see ProjectEditor). */
  function adopt(
    next: Confirmed,
    snapshot: ProfileForm,
    why: "reload" | "load" | "discard",
    stale: Omit<Stale, "etag">,
  ) {
    setAlert(null);
    setExpired(0);
    const result = arrival(formRef.current, snapshot, next, confirmed);
    if (result.kind === "keep_edits") {
      setConfirmed(result.confirmed);
      showConflict({ ...stale, etag: result.etag }, "choice", result.base);
      return;
    }
    setConfirmed(next);
    setForm(next.form);
    setAttempt(null);
    setUnknown(null);
    setSavedTime(null);
    void readProjects(true);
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
          await conflicted(outcome);
          return;
        case "failed":
          if (outcome.unknown === null) {
            showNotice(PROFILE_COPY.saveFailed);
          } else {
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

  async function discarded(
    outcome: DiscardOutcome,
    snapshot: ProfileForm,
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

  async function discard(snapshot: ProfileForm, ifMatch: string | null) {
    setDialog(null);
    const id = confirmed.id;
    if (id === null || ifMatch === null) return;
    await run("discard", async () => {
      await discarded(await runDiscard(id, ifMatch, api), snapshot, ifMatch);
    });
  }

  async function checkAgain(snapshot: ProfileForm, ifMatch: string) {
    const id = confirmed.id;
    if (id === null) return;
    await run("discard", async () => {
      await discarded(await checkDiscard(id, ifMatch, api), snapshot, ifMatch);
    });
  }

  function showPublishErrors(
    issues: readonly ProfileFieldIssue[],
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

  async function saveAndReview() {
    setDialog(null);
    const sentFrom = formRef.current;
    const outcome = await save();
    if (outcome?.kind !== "saved") return;
    if (!profileFormsEqual(formRef.current, sentFrom)) return;
    review(outcome.confirmed);
  }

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
    await publication.refresh();
    focusNext(
      next.id !== null && hasVisibility(next.contentState)
        ? statusTextRef
        : stateTextRef,
    );
  }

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
        void readProjects(true);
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

  async function publish(ndaConfirmation?: NdaConfirmation) {
    const id = confirmed.id;
    const etag = confirmed.etag;
    if (id === null || etag === null) return;
    await run("publish", async () => {
      await publishedOutcome(await runPublish(id, etag, api, ndaConfirmation));
    });
  }

  async function checkPublished() {
    const id = confirmed.id;
    if (id === null) return;
    await run("publish", async () => {
      await publishedOutcome(await checkPublish(id, api));
    });
  }

  async function rebuild() {
    if (rebuilding) return;
    setRebuilding(true);
    const ok = await publication.rebuild();
    setRebuilding(false);
    setRebuildFailed(!ok);
    if (!ok) {
      setAnnouncement((current) => ({
        key: (current?.key ?? 0) + 1,
        text: REBUILD_COPY.failed,
        assertive: false,
      }));
    }
    focusNext(statusTextRef);
  }

  async function copyChanges() {
    const copied = form;
    try {
      await navigator.clipboard.writeText(
        profileChangedText(
          copied,
          conflict?.base ?? confirmed.form,
          (id) => copiedProjectName(projects, id),
          knownCvName,
        ),
      );
    } catch {
      showNotice(CONFLICT_COPY.copyFailed);
      return;
    }
    setCopiedForm(copied);
    setConflict((current) => current && { ...current, notice: null });
  }

  const storedName = confirmed.content.body.name?.en;
  const reviewName =
    storedName !== undefined && storedName.trim() !== ""
      ? storedName
      : PROFILE_COPY.heading;
  // The attempt's errors as they stand now: re-checked on every change.
  const errors =
    attempt === null
      ? null
      : groupProfileIssues(
          currentIssues(
            attempt,
            groupProfileIssues(
              profileLiveCheck(attempt.tier, form, confirmed),
              form,
            ),
            profileEditedSince(attempt, form),
          ),
          form,
        );
  const fieldErrors = errors?.byField ?? new Map<ProfileFieldId, string>();
  const count = errors === null ? 0 : profileErrorCount(errors);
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
  const discardUnavailable = busy !== null || alert?.kind === "discard_unknown";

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

  const needsSave = dirty || unknown !== null;
  const previewAction: PreviewAction =
    busy !== null
      ? { kind: "unavailable", reason: "" }
      : needsSave
        ? { kind: "ask", onAsk: () => setDialog("preview") }
        : confirmed.contentState === "published"
          ? { kind: "unavailable", reason: PREVIEW_COPY.published }
          : {
              kind: "open",
              href: previewHref,
              onClick: (event) => guard.onLinkClick(event, previewHref),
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
    { previewNeverSaved: "", previewPublished: PREVIEW_COPY.published },
  );

  const actions = (
    <EditorActions
      placement={wide ? "top" : "bottom"}
      dirty={dirty}
      canSave={(dirty || unknown !== null) && busy === null}
      saving={busy === "save" || busy === "keep"}
      status={status}
      onSave={() => void save()}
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
  const shownStatus = visibility === undefined ? null : statusText(visibility);
  // The status is being read (on arrival, and after Publish): the chip and
  // the line hold its places, so it arrives in place (refinement 2026-12-21).
  const checking =
    confirmed.id !== null &&
    hasVisibility(confirmed.contentState) &&
    publication.state.kind === "loading";
  const ndaLine = ndaStateLine(confirmed.nda, confirmed.contentState);
  const publicOrigin =
    publication.state.kind === "ready"
      ? publication.state.publication.publicOrigin
      : null;

  const header = (
    <header className={styles.header}>
      <PageHeading>
        {load.kind === "not_found"
          ? PROFILE_COPY.notFound
          : PROFILE_COPY.heading}
      </PageHeading>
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
          <p ref={stateTextRef} tabIndex={-1} className={styles.stateText}>
            {state.explanation}
          </p>
          {checking && (
            <div className={styles.visibility}>
              <p className={styles.statusText}>{CHECKING_COPY.text}</p>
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
                          href={`${publicOrigin}${routePath({ kind: "home", locale: "en" })}`}
                          newTab={REBUILD_COPY.newTab}
                        >
                          {PROFILE_COPY.viewLivePage}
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
              {rebuildFailed && (
                <p className={styles.rebuildFailed}>{REBUILD_COPY.failed}</p>
              )}
              {shownStatus.rebuild && (
                <div className={styles.stateAction}>
                  <button
                    type="button"
                    aria-disabled={rebuilding ? true : undefined}
                    className={styles.secondary}
                    onClick={() => void rebuild()}
                  >
                    {rebuilding
                      ? REBUILD_COPY.rebuilding
                      : REBUILD_COPY.rebuild}
                  </button>
                  <p className={styles.hint}>{REBUILD_COPY.consequence}</p>
                </div>
              )}
            </div>
          )}
          <TranslationStatus
            version={describedVersion({
              contentState: confirmed.contentState,
              // The Singleton always exists.
              saved: true,
              dirty,
            })}
            gaps={gaps}
            idPrefix={ID_PREFIX}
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

  if (load.kind === "loading") {
    return <PageLoading label={PROFILE_COPY.loading} />;
  }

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
            message={PROFILE_COPY.loadFailed}
            attempt={loadAttempt}
            onRetry={() => {
              setLoad({ kind: "loading" });
              setLoadAttempt((attempt) => attempt + 1);
            }}
          />
        )}
      </div>
    );
  }

  const localized = (
    field: ProfileLocalizedField,
    name: string,
    options: {
      readonly hint?: string;
      readonly multiline?: boolean;
      readonly required?: boolean;
    } = {},
  ) => (
    <LocalizedField
      field={field}
      idPrefix={ID_PREFIX}
      multiline={options.multiline}
      name={name}
      required={options.required ?? true}
      tier={TIER1}
      hint={options.hint}
      locale={locales[field] ?? "en"}
      onLocale={(locale) =>
        setLocales((current) => ({ ...current, [field]: locale }))
      }
      form={form}
      errors={fieldErrors}
      missing={missing}
      onText={update}
      onRichText={() => undefined}
      onReveal={reveal}
    />
  );

  const sections: SectionProps = {
    form,
    errors: fieldErrors,
    missing,
    locales,
    onLocale: (field, locale) =>
      setLocales((current) => ({ ...current, [field]: locale })),
    onValue: update,
    onRichText: update,
    onEdit: edit,
    onReveal: reveal,
    expanded,
    onToggle: toggle,
    onExpand: expand,
  };

  const contact = (field: ContactField, label: string, type: string) => (
    <EditorField
      field={field}
      idPrefix={ID_PREFIX}
      label={label}
      nativeLabel
      meta={{ requirement: "Optional", tier: NOT_TRANSLATED }}
      hint={CONTACT_HINTS[field]}
      error={fieldErrors.get(field)}
    >
      {(wiring) => (
        <div className={clsx(styles.control, wiring.invalid && styles.invalid)}>
          <input
            id={wiring.id}
            type={type}
            inputMode={type === "email" ? "email" : "url"}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={wiring.describedBy}
            aria-invalid={wiring.invalid ? true : undefined}
            value={textOf(form, field)}
            className={styles.input}
            onChange={(event) => update(field, event.target.value)}
          />
        </div>
      )}
    </EditorField>
  );

  return (
    <div className={styles.editor}>
      {header}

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
                  {PROFILE_COPY.tryAgain}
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
                <p className={styles.alertText}>{PROFILE_COPY.saveFailed}</p>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => void save(true)}
                >
                  {PROFILE_COPY.tryAgain}
                </button>
              </div>
            )}
            {alert.kind === "gone" && (
              <p className={styles.alertText}>{PROFILE_COPY.gone}</p>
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
            {alert.kind === "too_large" && (
              <p className={styles.alertText}>{tooLargeMessage(alert.bytes)}</p>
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
              names={Object.fromEntries(
                [...errors.byField.keys()].map((field) => [
                  field,
                  profileFieldName(field, form),
                ]),
              )}
              idPrefix={ID_PREFIX}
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
          {localized("name", "Name")}
          {localized("professionalTitle", "Professional title")}
          {localized("primaryExpertise", "Primary expertise", {
            hint: PRIMARY_EXPERTISE_HINT,
            required: false,
          })}
          {localized("introduction", "Introduction", {
            hint: INTRODUCTION_HINT,
            multiline: true,
          })}
        </EditorSection>
        <EditorSection
          id="section-contact"
          name="Contact"
          className={styles.fieldGroup}
        >
          {contact("email", "Email", "email")}
          {contact("githubUrl", "GitHub", "url")}
          {contact("linkedinUrl", "LinkedIn", "url")}
        </EditorSection>
        <EditorSection id="section-cv" name="CV" className={styles.fieldGroup}>
          <CvField
            form={form}
            error={fieldErrors.get(CV)}
            onChange={changeCv}
          />
        </EditorSection>
        <FeaturedFields
          form={form}
          errors={fieldErrors}
          onEdit={edit}
          projects={projects}
          onRetry={() => void readProjects(false)}
        />
        <ExperienceFields {...sections} />
        <SkillsFields {...sections} />
        <EducationFields {...sections} />
      </form>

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
        title={DISCARD_COPY.title}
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
      <PublishReview
        open={dialog === "publish"}
        title={reviewName}
        noun="profile"
        contentState={confirmed.contentState}
        nda={confirmed.nda.review}
        gaps={savedGaps}
        cv={confirmed.content.body.cv?.sha256}
        etag={confirmed.etag}
        publishing={busy === "publish"}
        refusal={refusal}
        onCancel={() => setDialog(null)}
        onConfirm={(ndaConfirmation) => void publish(ndaConfirmation)}
      />
    </div>
  );
}
