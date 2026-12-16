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
import {
  contentItemIdSchema,
  REQUEST_BODY_LIMIT_BYTES,
  type Locale,
  type PreconditionReason,
  type RichText,
} from "@portfolio/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { Checkbox } from "@/components/checkbox/Checkbox";
import { PageHeading } from "@/components/cms-shell/CmsShell";
import { PageLoading } from "@/components/delayed-loading/DelayedLoading";
import { ArrowLeftIcon } from "@/components/icons/Icons";
import {
  formatYearMonth,
  MonthYearPicker,
} from "@/components/month-year-picker/MonthYearPicker";
import { Select } from "@/components/select/Select";
import { StateChip } from "@/components/state-chip/StateChip";
import { TechnologiesInput } from "@/components/technologies-input/TechnologiesInput";
import { PRODUCT_NAME } from "@/lib/copy";
import { CONTENT_STATE_TEXT } from "@/lib/content-states";
import {
  errorCount,
  formsEqual,
  groupIssues,
  localeOf,
  mergeAfterSave,
  type FieldErrors,
  type FieldId,
  type LocalizedField as LocalizedFieldName,
  type ProjectForm,
  type RichTextKey,
  type TitleKey,
} from "@/lib/project-form";
import { editorPath, UNTITLED } from "@/lib/projects";
import { focusFor } from "@/lib/focus";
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
import { useLeaveGuard, useUnsavedChanges } from "@/lib/unsaved-guard";
import { EditorActions, savedStatus, STATUS_UNSAVED } from "./EditorActions";
import { EditorField } from "./EditorField";
import { ErrorSummary, focusField } from "./ErrorSummary";
import { LocalizedField } from "./LocalizedField";
import { SessionBanner } from "./SessionBanner";
import styles from "./ProjectEditor.module.scss";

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

const TIME = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "HH:MM" in local time. */
const clock = (iso: string) => TIME.format(new Date(iso));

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

/** Draft copy: the 412 alert, by reason. */
export function staleMessage(
  reason: PreconditionReason,
  savedAt: string | null,
): string {
  const at = savedAt === null ? "" : ` at ${clock(savedAt)}`;
  const what: Record<PreconditionReason, string> = {
    saved_elsewhere: `It was saved elsewhere${at}.`,
    published: `It was published${at}.`,
    discarded: `Its pending changes were discarded${at}.`,
    unpublished: `It was unpublished${at}.`,
    restored: `It was restored from a backup${at}.`,
  };
  return `Not saved: this project changed since you opened it. ${what[reason]} Your edits are still here.`;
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

const DEFAULT_LOCALES: Readonly<Record<LocalizedFieldName, Locale>> = {
  title: "en",
  summary: "en",
  role: "en",
  keyOutcomes: "en",
};

/** Draft copy (EXPERIENCE.md): the Commercial lock, as text. */
export const NDA_LOCKED =
  "Always NDA-sensitive — set by the Commercial Evidence Label";

type Load =
  | { readonly kind: "loading" }
  | { readonly kind: "ready" }
  | { readonly kind: "failed" }
  | { readonly kind: "not_found" };

type Alert =
  | { readonly kind: "failure"; readonly key: number }
  | { readonly kind: "gone"; readonly key: number }
  | { readonly kind: "unresolved"; readonly key: number }
  | {
      readonly kind: "too_large";
      readonly key: number;
      readonly bytes: number | null;
    }
  | {
      readonly kind: "stale";
      readonly key: number;
      readonly reason: PreconditionReason;
      readonly savedAt: string | null;
    };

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
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const [unknown, setUnknown] = useState<Unknown | null>(null);
  const [errors, setErrors] = useState<FieldErrors | null>(null);
  const [errorsKey, setErrorsKey] = useState(0);
  const [alert, setAlert] = useState<Alert | null>(null);
  const [expired, setExpired] = useState(0);
  const [savedTime, setSavedTime] = useState<string | null>(null);
  // Which locale each localized field shows (its own switch; not saved).
  const [locales, setLocales] = useState(DEFAULT_LOCALES);
  // A render that applies a pending focus when nothing else changed.
  const [, setFocusRequest] = useState(0);

  const summaryRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  // What to focus after the next render.
  const pendingFocus = useRef<RefObject<HTMLElement | null> | FieldId | null>(
    null,
  );

  const dirty = load.kind === "ready" && !formsEqual(form, confirmed.form);
  const id = confirmed.id ?? initialId;
  useUnsavedChanges(dirty, editorPath(id));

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

  /** Shows a field (its locale, if localized) and focuses it after render. */
  const reveal = useCallback((field: FieldId) => {
    const locale = localeOf(field);
    if (locale !== null) {
      const name = field.slice(0, -3) as LocalizedFieldName;
      setLocales((current) =>
        current[name] === locale ? current : { ...current, [name]: locale },
      );
    }
    pendingFocus.current = field;
    setFocusRequest((count) => count + 1);
  }, []);

  function apply(outcome: SaveOutcome, fromAlert: boolean) {
    const nextKey = (alert?.key ?? 0) + 1;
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
        setErrors(null);
        setAlert(null);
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
        const grouped = groupIssues(outcome.issues);
        setUnknown(outcome.unknown);
        setErrors(grouped);
        setErrorsKey((key) => key + 1);
        // The conflict and an unresolved create stay until resolved.
        if (alert?.kind !== "stale" && alert?.kind !== "unresolved") {
          setAlert(null);
        }
        const [first] = grouped.byField.keys();
        if (errorCount(grouped) === 1 && first !== undefined) reveal(first);
        else pendingFocus.current = summaryRef;
        return;
      }
      case "stale":
        setUnknown(outcome.unknown);
        setErrors(null);
        setAlert({
          kind: "stale",
          key: nextKey,
          reason: outcome.reason,
          savedAt: outcome.savedAt,
        });
        pendingFocus.current = alertRef;
        return;
      case "expired":
        setUnknown(outcome.unknown);
        setExpired((count) => count + 1);
        pendingFocus.current = bannerRef;
        return;
      case "not_found":
        setAlert({ kind: "gone", key: nextKey });
        if (fromAlert) pendingFocus.current = alertRef;
        return;
      case "failed":
        setUnknown(outcome.unknown);
        setErrors(null);
        setAlert({ kind: "failure", key: nextKey });
        if (fromAlert) pendingFocus.current = alertRef;
        return;
      case "too_large":
        // Nothing was sent or written: content, dirty state and the
        // If-Match stay; an unresolved create stays unresolved.
        setUnknown(outcome.unknown);
        setErrors(null);
        setAlert({ kind: "too_large", key: nextKey, bytes: outcome.bytes });
        pendingFocus.current = alertRef;
        return;
      case "unresolved":
        setUnknown(outcome.unknown);
        setErrors(null);
        setAlert({ kind: "unresolved", key: nextKey });
        if (fromAlert || alert?.kind !== "unresolved") {
          pendingFocus.current = alertRef;
        }
        return;
    }
  }

  async function save(mode: "save" | "create-new", fromAlert = false) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      apply(await runSave({ form, confirmed, unknown, mode }, api), fromAlert);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const storedTitle = confirmed.content.body.title?.en;
  const heading =
    load.kind === "not_found"
      ? EDITOR_COPY.notFound
      : load.kind !== "ready"
        ? EDITOR_COPY.editTitle
        : confirmed.id === null
          ? EDITOR_COPY.newTitle
          : storedTitle !== undefined && storedTitle.trim() !== ""
            ? storedTitle
            : UNTITLED;
  const fieldErrors = errors?.byField ?? new Map<FieldId, string>();
  const count = errors === null ? 0 : errorCount(errors);
  const status = dirty
    ? STATUS_UNSAVED
    : savedTime === null
      ? ""
      : savedStatus(savedTime);
  const state = CONTENT_STATE_TEXT[confirmed.contentState];

  // The message the last Save left, for the bar's [Show message].
  const message: RefObject<HTMLElement | null> | null =
    expired > 0
      ? bannerRef
      : alert !== null
        ? alertRef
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

  const actions = (
    <EditorActions
      placement={wide ? "top" : "bottom"}
      dirty={dirty}
      // An unknown outcome may need a Save to reconcile, even when clean.
      canSave={dirty || unknown !== null}
      saving={saving}
      status={status}
      onSave={() => void save("save")}
      saveRef={saveRef}
      onShowMessage={showMessage}
    />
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
          <p>{state.explanation}</p>
        </section>
      )}
    </header>
  );

  // Loading: only the delayed indicator (DESIGN.md "Loading"); the heading
  // arrives with the content, so no placeholder heading flashes first.
  if (load.kind === "loading") {
    return <PageLoading label={EDITOR_COPY.loading} />;
  }

  if (load.kind !== "ready") {
    return (
      <div className={styles.editor}>
        {header}
        {load.kind === "failed" && (
          <div className={styles.inline}>
            <p role="alert" className={styles.alertText}>
              {EDITOR_COPY.loadFailed}
            </p>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => {
                setLoad({ kind: "loading" });
                setLoadAttempt((count) => count + 1);
              }}
            >
              {EDITOR_COPY.tryAgain}
            </button>
          </div>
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
      name={name}
      required
      tier={TIER1}
      hint={hint}
      locale={locales[field]}
      onLocale={(locale) =>
        setLocales((current) => ({ ...current, [field]: locale }))
      }
      form={form}
      errors={fieldErrors}
      onText={onText}
      onRichText={onRichText}
      onReveal={reveal}
    />
  );

  return (
    <div className={styles.editor}>
      {header}

      <div className={styles.notices}>
        {expired > 0 && <SessionBanner key={expired} ref={bannerRef} />}
        {alert !== null && (
          <div
            key={alert.key}
            ref={alertRef}
            role="alert"
            tabIndex={-1}
            className={styles.banner}
          >
            {alert.kind === "stale" && (
              <p className={styles.alertText}>
                {staleMessage(alert.reason, alert.savedAt)}
              </p>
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
        {errors !== null && count > 1 && (
          <ErrorSummary
            key={errorsKey}
            ref={summaryRef}
            errors={errors}
            count={count}
            onSelect={reveal}
          />
        )}
        {errors !== null && count === 1 && errors.general.length === 1 && (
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
        {localized("title", "Title")}
        {localized("summary", "Summary", RICH_TEXT_HINT)}
        {localized("role", "Role", RICH_TEXT_HINT)}
        {localized("keyOutcomes", "Key outcomes", RICH_TEXT_HINT)}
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
      </form>

      {!wide && actions}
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
