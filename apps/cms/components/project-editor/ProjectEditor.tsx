"use client";

// The Project editor (story 8.3; EXPERIENCE.md Editor, Field, Action bar,
// Error summary, Banner; DESIGN.md CMS register). `?id=` opens a Project;
// no id starts a new one, created on its first explicit Save (D12). The
// form is local state; Save sends the whole body and governance with the
// ETag of the last confirmed load or Save (lib/save-flow.ts), and every
// failure keeps every input exactly as entered (D11). No autosave, no
// automatic retry, nothing in browser storage.
import {
  contentItemIdSchema,
  type PreconditionReason,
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
import { PageHeading } from "@/components/cms-shell/CmsShell";
import { StateChip } from "@/components/state-chip/StateChip";
import { PRODUCT_NAME } from "@/lib/copy";
import { CONTENT_STATE_TEXT } from "@/lib/content-states";
import {
  errorCount,
  formsEqual,
  groupIssues,
  mergeAfterSave,
  type FieldErrors,
  type FieldId,
  type LocalizedKey,
  type ProjectForm,
} from "@/lib/project-form";
import { editorPath, UNTITLED } from "@/lib/projects";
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
import { useUnsavedChanges } from "@/lib/unsaved-guard";
import { EditorActions, savedStatus, STATUS_UNSAVED } from "./EditorActions";
import { EditorField } from "./EditorField";
import { ErrorSummary, focusField } from "./ErrorSummary";
import { LocalePair } from "./LocalePair";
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

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTH_OPTIONS = [
  { value: "", label: "Month" },
  ...MONTHS.map((label, index) => ({ value: String(index + 1), label })),
];

const LABEL_OPTIONS = [
  { value: "", label: "Not chosen yet" },
  { value: "commercial", label: "Commercial" },
  { value: "personal", label: "Personal" },
];

const TIER1 = "Translate (Tier-1)";
const NOT_TRANSLATED = "Not translated";
const PARAGRAPH_HINT =
  "One paragraph per line. An empty line adds an empty paragraph.";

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
      readonly kind: "stale";
      readonly key: number;
      readonly reason: PreconditionReason;
      readonly savedAt: string | null;
    };

/** The action bar's place: top from bp-medium, bottom below it. */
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
    if (typeof target === "string") focusField(target);
    else target.current?.focus();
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
        pendingFocus.current =
          errorCount(grouped) === 1 && first !== undefined ? first : summaryRef;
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
  const onText = (key: LocalizedKey, value: string) => update(key, value);

  const actions = (
    <div className={styles.actionArea}>
      {alert !== null && alert.kind !== "stale" && (
        <div
          key={alert.key}
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className={styles.banner}
        >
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
          {alert.kind === "unresolved" && (
            <>
              <p className={styles.alertText}>{EDITOR_COPY.unresolved}</p>
              <p>
                <a href="/projects/" target="_blank" rel="noopener noreferrer">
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
      <EditorActions
        dirty={dirty}
        saving={saving}
        status={status}
        onSave={() => void save("save")}
        saveRef={saveRef}
      />
    </div>
  );

  // One heading for every state, so the focus it takes on arrival stays.
  const header = (
    <header className={styles.header}>
      <PageHeading>{heading}</PageHeading>
      {load.kind === "ready" && (
        <section aria-label="Content state" className={styles.stateBlock}>
          <StateChip state={confirmed.contentState} />
          <p>{state.explanation}</p>
        </section>
      )}
    </header>
  );

  if (load.kind !== "ready") {
    return (
      <div className={styles.editor}>
        {header}
        {load.kind === "loading" && <p role="status">{EDITOR_COPY.loading}</p>}
        {load.kind === "not_found" && (
          <p>
            <Link href="/projects/">{EDITOR_COPY.backToProjects}</Link>
          </p>
        )}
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

  return (
    <div className={styles.editor}>
      {header}

      {expired > 0 && <SessionBanner key={expired} ref={bannerRef} />}
      {alert?.kind === "stale" && (
        <div
          key={alert.key}
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className={styles.banner}
        >
          <p className={styles.alertText}>
            {staleMessage(alert.reason, alert.savedAt)}
          </p>
        </div>
      )}
      {errors !== null && count > 1 && (
        <ErrorSummary
          key={errorsKey}
          ref={summaryRef}
          errors={errors}
          count={count}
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

      {wide && actions}

      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => event.preventDefault()}
      >
        <LocalePair
          field="title"
          name="Title"
          required
          tier={TIER1}
          multiline={false}
          form={form}
          errors={fieldErrors}
          onChange={onText}
        />
        <LocalePair
          field="summary"
          name="Summary"
          required
          tier={TIER1}
          hint={PARAGRAPH_HINT}
          multiline
          form={form}
          errors={fieldErrors}
          onChange={onText}
        />
        <LocalePair
          field="role"
          name="Role"
          required
          tier={TIER1}
          hint={PARAGRAPH_HINT}
          multiline
          form={form}
          errors={fieldErrors}
          onChange={onText}
        />
        <LocalePair
          field="keyOutcomes"
          name="Key outcomes"
          required
          tier={TIER1}
          hint={PARAGRAPH_HINT}
          multiline
          form={form}
          errors={fieldErrors}
          onChange={onText}
        />
        <EditorField
          field="technologies"
          label="Technologies"
          meta={{ requirement: "Optional", tier: NOT_TRANSLATED }}
          hint="One technology per line."
          control="textarea"
          rows={4}
          value={form.technologies}
          onChange={(value) => update("technologies", value)}
          error={fieldErrors.get("technologies")}
          className={styles.single}
        />
        <PeriodFields form={form} errors={fieldErrors} update={update} />
        <EditorField
          field="evidenceLabel"
          label="Evidence label"
          meta={{ requirement: "Required", tier: NOT_TRANSLATED }}
          hint="Commercial work is always NDA-sensitive."
          required
          control="select"
          options={LABEL_OPTIONS}
          value={form.evidenceLabel}
          onChange={(value) =>
            update("evidenceLabel", value as ProjectForm["evidenceLabel"])
          }
          error={fieldErrors.get("evidenceLabel")}
          className={styles.single}
        />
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

/** The period (FR-24): start month and year, Ongoing, or an end. */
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
  return (
    <fieldset className={styles.period}>
      <legend className={styles.pairLegend}>Period</legend>
      <p id={metaId} className={styles.meta}>
        <span>Optional</span>
        <span className={styles.tier}>{NOT_TRANSLATED}</span>
      </p>
      <p id={hintId} className={styles.hint}>
        Month and year. Choose Ongoing if the project has not ended.
      </p>
      <div className={styles.periodRow}>
        <EditorField
          field="periodStartMonth"
          label="Start month"
          describedBy={group}
          control="select"
          options={MONTH_OPTIONS}
          value={form.periodStartMonth}
          onChange={(value) => update("periodStartMonth", value)}
          error={errors.get("periodStartMonth")}
        />
        <EditorField
          field="periodStartYear"
          label="Start year"
          describedBy={group}
          control="input"
          inputMode="numeric"
          value={form.periodStartYear}
          onChange={(value) => update("periodStartYear", value)}
          error={errors.get("periodStartYear")}
        />
      </div>
      <label className={styles.checkboxRow}>
        <input
          type="checkbox"
          checked={form.periodOngoing}
          aria-describedby={group.join(" ")}
          onChange={(event) => update("periodOngoing", event.target.checked)}
          className={styles.checkbox}
        />
        <span>Ongoing</span>
      </label>
      {!form.periodOngoing && (
        <div className={styles.periodRow}>
          <EditorField
            field="periodEndMonth"
            label="End month"
            describedBy={group}
            control="select"
            options={MONTH_OPTIONS}
            value={form.periodEndMonth}
            onChange={(value) => update("periodEndMonth", value)}
            error={errors.get("periodEndMonth")}
          />
          <EditorField
            field="periodEndYear"
            label="End year"
            describedBy={group}
            control="input"
            inputMode="numeric"
            value={form.periodEndYear}
            onChange={(value) => update("periodEndYear", value)}
            error={errors.get("periodEndYear")}
          />
        </div>
      )}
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
          <label className={styles.checkboxRow}>
            <input
              id="project-ndaSensitive"
              type="checkbox"
              checked={form.ndaSensitive}
              aria-describedby={metaId}
              onChange={(event) => update("ndaSensitive", event.target.checked)}
              className={styles.checkbox}
            />
            <span className={styles.label}>NDA-sensitive content</span>
          </label>
          <p id={metaId} className={styles.meta}>
            <span>Optional</span>
            <span className={styles.tier}>{NOT_TRANSLATED}</span>
          </p>
        </>
      )}
    </div>
  );
}
