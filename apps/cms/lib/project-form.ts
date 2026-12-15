// The Project editor's form model (story 8.3): what the inputs hold, how a
// stored Project becomes that form and back, the browser-side Save
// validation with the contracts save schema, and how a validation issue (the
// browser's or a 422's) names its field.
//
// Lossless (Owner Decision D13): every input converts to and from the stored
// value, and a unit the Owner has not changed (one locale of a localized
// field, the technologies, the period, the Evidence Label, the NDA flag) is
// sent exactly as it was loaded, so content the form cannot show the same
// way is never rewritten by a Save of another field.
import {
  LOCALES,
  PROJECT_LIMITS,
  RICH_TEXT_LIMITS,
  projectSaveSchema,
  type EvidenceLabel,
  type FieldError,
  type Locale,
  type ProjectPeriod,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";

export const LOCALIZED_FIELDS = [
  "title",
  "summary",
  "role",
  "keyOutcomes",
] as const;

export type LocalizedField = (typeof LOCALIZED_FIELDS)[number];

/** The rich-text fields: one textarea line per paragraph. */
export const RICH_TEXT_FIELDS = ["summary", "role", "keyOutcomes"] as const;

export type LocalizedKey = `${LocalizedField}-${Locale}`;

const PERIOD_KEYS = [
  "periodStartMonth",
  "periodStartYear",
  "periodOngoing",
  "periodEndMonth",
  "periodEndYear",
] as const;

/** Every input's value; the keys are also the inputs' field ids. */
export type ProjectForm = Readonly<Record<LocalizedKey, string>> & {
  /** One technology per line. */
  readonly technologies: string;
  /** "" or "1"–"12". */
  readonly periodStartMonth: string;
  readonly periodStartYear: string;
  /** Ongoing: the period has no end, and the end inputs are not shown. */
  readonly periodOngoing: boolean;
  readonly periodEndMonth: string;
  readonly periodEndYear: string;
  readonly evidenceLabel: "" | EvidenceLabel;
  readonly ndaSensitive: boolean;
};

export type FieldId = Exclude<keyof ProjectForm, "periodOngoing">;

export const EMPTY_CONTENT: ProjectSave = { body: {}, governance: {} };

const localizedKey = (field: LocalizedField, locale: Locale): LocalizedKey =>
  `${field}-${locale}`;

const isRichTextField = (field: LocalizedField) =>
  (RICH_TEXT_FIELDS as readonly string[]).includes(field);

/** A rich-text doc as textarea text: one line per paragraph. */
export function richTextToText(doc: RichText): string {
  return doc.content
    .map((paragraph) => paragraph.content?.[0]?.text ?? "")
    .join("\n");
}

/** Textarea text as a doc: each line a paragraph, an empty line an empty one. */
export function textToRichText(text: string): RichText {
  return {
    type: "doc",
    content: text.split("\n").map((line) =>
      line === ""
        ? { type: "paragraph" as const }
        : {
            type: "paragraph" as const,
            content: [{ type: "text" as const, text: line }],
          },
    ),
  };
}

/** No character but whitespace: an edited field like this is omitted. */
const isBlank = (text: string) => /^\s*$/u.test(text);

/** The form showing stored content. */
export function toForm(content: ProjectSave): ProjectForm {
  const { body, governance } = content;
  const text = {} as Record<LocalizedKey, string>;
  for (const field of LOCALIZED_FIELDS) {
    for (const locale of LOCALES) {
      const value = body[field]?.[locale];
      text[localizedKey(field, locale)] =
        value === undefined
          ? ""
          : typeof value === "string"
            ? value
            : richTextToText(value);
    }
  }
  const period = body.period;
  return {
    ...text,
    technologies: (body.technologies ?? []).join("\n"),
    periodStartMonth: period ? String(period.start.month) : "",
    periodStartYear: period ? String(period.start.year) : "",
    periodOngoing: period !== undefined && period.end === undefined,
    periodEndMonth: period?.end ? String(period.end.month) : "",
    periodEndYear: period?.end ? String(period.end.year) : "",
    evidenceLabel: governance.evidenceLabel ?? "",
    ndaSensitive: governance.ndaSensitive === true,
  };
}

/** Every key of two forms holds the same value. */
export function formsEqual(a: ProjectForm, b: ProjectForm): boolean {
  return (Object.keys(a) as (keyof ProjectForm)[]).every(
    (key) => a[key] === b[key],
  );
}

/**
 * The form after a confirmed Save of `sent`: an input still holding what was
 * sent shows the stored value (the same content, as the form shows it); an
 * input changed while the Save was in flight keeps the newer edit, which
 * stays unsaved.
 */
export function mergeAfterSave(
  current: ProjectForm,
  sent: ProjectForm,
  stored: ProjectForm,
): ProjectForm {
  const merged = { ...current } as Record<keyof ProjectForm, unknown>;
  for (const key of Object.keys(current) as (keyof ProjectForm)[]) {
    if (current[key] === sent[key]) merged[key] = stored[key];
  }
  return merged as ProjectForm;
}

/** A year or month input as the number it names, else the text itself. */
function numberOf(text: string): number | string | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  return /^[0-9]{1,6}$/.test(trimmed) ? Number(trimmed) : trimmed;
}

function yearMonth(month: string, year: string) {
  return { year: numberOf(year), month: numberOf(month) };
}

/**
 * The period the inputs describe. Numbers that are not numbers stay text,
 * so validation reports them instead of guessing.
 */
function periodOf(form: ProjectForm): unknown {
  const ends = form.periodEndMonth.trim() + form.periodEndYear.trim();
  const starts = form.periodStartMonth.trim() + form.periodStartYear.trim();
  if (starts === "" && ends === "" && !form.periodOngoing) return undefined;
  const start = yearMonth(form.periodStartMonth, form.periodStartYear);
  if (form.periodOngoing || ends === "") return { start };
  return { start, end: yearMonth(form.periodEndMonth, form.periodEndYear) };
}

/** Drops `undefined` members, so absent values are absent keys. */
function defined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, member]) => member !== undefined),
  ) as T;
}

/** The value one edited localized input stands for; blank is no value. */
function localizedValue(field: LocalizedField, text: string) {
  if (isBlank(text)) return undefined;
  return isRichTextField(field) ? textToRichText(text) : text;
}

/** The edited technologies: trimmed, blank lines dropped; none is no value. */
function technologiesOf(text: string): string[] | undefined {
  const names = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  return names.length === 0 ? undefined : names;
}

const changed = (
  form: ProjectForm,
  baseline: ProjectForm,
  keys: readonly (keyof ProjectForm)[],
) => keys.some((key) => form[key] !== baseline[key]);

/**
 * The Save request body: each unit the Owner changed is converted from its
 * inputs, each unit unchanged since `loaded` was confirmed is sent exactly
 * as stored. The result is not validated here (see `validateForm`).
 */
export function toPayload(
  form: ProjectForm,
  loaded: { readonly content: ProjectSave; readonly form: ProjectForm },
): ProjectSave {
  const { body, governance } = loaded.content;
  const next: Record<string, unknown> = {};
  for (const field of LOCALIZED_FIELDS) {
    const map: Partial<Record<Locale, unknown>> = {};
    for (const locale of LOCALES) {
      const key = localizedKey(field, locale);
      map[locale] = changed(form, loaded.form, [key])
        ? localizedValue(field, form[key])
        : body[field]?.[locale];
    }
    const value = defined(map);
    // A map that was stored stays a map; a new one exists only with values.
    next[field] =
      body[field] !== undefined || Object.keys(value).length > 0
        ? value
        : undefined;
  }
  next.technologies = changed(form, loaded.form, ["technologies"])
    ? technologiesOf(form.technologies)
    : body.technologies;
  next.period = changed(form, loaded.form, PERIOD_KEYS)
    ? periodOf(form)
    : body.period;

  const labelChanged = changed(form, loaded.form, ["evidenceLabel"]);
  const evidenceLabel = labelChanged
    ? form.evidenceLabel === ""
      ? undefined
      : form.evidenceLabel
    : governance.evidenceLabel;
  // Commercial ⇒ NDA-sensitive (the editor shows the lock as text).
  const ndaSensitive =
    evidenceLabel === "commercial"
      ? true
      : changed(form, loaded.form, ["ndaSensitive"])
        ? form.ndaSensitive
        : governance.ndaSensitive;
  return {
    body: defined(next) as ProjectSave["body"],
    governance: defined({ evidenceLabel, ndaSensitive }),
  };
}

/** JSON values equal ignoring key order; an `undefined` member is absent. */
export function contentEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => contentEqual(item, b[index]))
    );
  }
  if (
    typeof a !== "object" ||
    typeof b !== "object" ||
    a === null ||
    b === null
  ) {
    return false;
  }
  const keys = (value: object) =>
    Object.entries(value)
      .filter(([, member]) => member !== undefined)
      .map(([key]) => key)
      .sort();
  const aKeys = keys(a);
  const bKeys = keys(b);
  return (
    aKeys.length === bKeys.length &&
    aKeys.every(
      (key, index) =>
        key === bKeys[index] &&
        contentEqual(
          (a as Record<string, unknown>)[key],
          (b as Record<string, unknown>)[key],
        ),
    )
  );
}

// ---------------------------------------------------------------- validation

/** One problem to show: on its field, or (`field: null`) for the form. */
export interface FieldIssue {
  readonly field: FieldId | null;
  readonly message: string;
}

/** The field a body path (from the request body's root) belongs to. */
export function fieldOfPath(
  path: readonly (string | number)[],
): FieldId | null {
  const [group, name, ...rest] = path;
  if (group === "body") {
    if ((LOCALIZED_FIELDS as readonly unknown[]).includes(name)) {
      const locale = (LOCALES as readonly unknown[]).includes(rest[0])
        ? (rest[0] as Locale)
        : "en";
      return localizedKey(name as LocalizedField, locale);
    }
    if (name === "technologies") return "technologies";
    if (name === "period") {
      const [part, unit] = rest;
      if (part === "end") {
        return unit === "year" ? "periodEndYear" : "periodEndMonth";
      }
      return unit === "year" ? "periodStartYear" : "periodStartMonth";
    }
    return null;
  }
  if (group === "governance") {
    // The NDA lock is a consequence of the label (the flag is then text).
    if (name === "evidenceLabel" || name === "ndaSensitive") {
      return "evidenceLabel";
    }
  }
  return null;
}

/** Draft copy: an input's name in the error summary. */
export const FIELD_NAMES: Readonly<Record<FieldId, string>> = {
  "title-en": "Title, English",
  "title-uk": "Title, Ukrainian",
  "summary-en": "Summary, English",
  "summary-uk": "Summary, Ukrainian",
  "role-en": "Role, English",
  "role-uk": "Role, Ukrainian",
  "keyOutcomes-en": "Key outcomes, English",
  "keyOutcomes-uk": "Key outcomes, Ukrainian",
  technologies: "Technologies",
  periodStartMonth: "Start month",
  periodStartYear: "Start year",
  periodEndMonth: "End month",
  periodEndYear: "End year",
  evidenceLabel: "Evidence label",
  ndaSensitive: "NDA-sensitive content",
};

const formatNumber = (value: number) => value.toLocaleString("en-GB");

/** Draft copy: why a value cannot be saved, from the message alone. */
export function messageFromText(text: string): string | undefined {
  const character = /disallowed character (U\+[0-9A-F]{4,6})/.exec(text);
  if (character)
    return `Remove the character ${character[1]}: it cannot be saved.`;
  if (/well-formed/.test(text)) {
    return "Remove the broken character: it cannot be saved.";
  }
  const duplicate = /^Duplicate technology "([\s\S]*)" \(/.exec(text);
  if (duplicate) {
    return `"${duplicate[1]}" is listed twice. Names are compared ignoring case.`;
  }
  if (/technology name has visible text/.test(text)) {
    return "Each technology needs visible text.";
  }
  if (/Commercial Project must be NDA-sensitive/.test(text)) {
    return "A Commercial project must be NDA-sensitive.";
  }
  const paragraphs = /at most ([0-9,]+) paragraphs/.exec(text);
  if (paragraphs) return `Use at most ${paragraphs[1]} paragraphs.`;
  const characters = /at most ([0-9,]+) characters/.exec(text);
  if (characters) return `Use at most ${characters[1]} characters.`;
  return undefined;
}

/** Draft copy: the fallback when a message says nothing the CMS knows. */
export const GENERIC_FIELD_MESSAGE =
  "This value cannot be saved. Check it and try again.";

/** What a Zod issue reports, as far as the editor reads it. */
interface Issue {
  readonly code: string;
  readonly path: readonly PropertyKey[];
  readonly message: string;
  readonly origin?: string;
  readonly maximum?: unknown;
}

/** Draft copy: the message an issue shows on `field`, by its kind. */
function issueMessage(issue: Issue, field: FieldId | null): string {
  const period = field?.startsWith("period") === true;
  const isYear = field === "periodStartYear" || field === "periodEndYear";
  if (period) {
    if (
      issue.code === "invalid_type" &&
      /received undefined/.test(issue.message)
    ) {
      return isYear ? "Enter the year." : "Choose the month.";
    }
    return isYear
      ? `Enter a year from ${PROJECT_LIMITS.periodMinYear} to ${PROJECT_LIMITS.periodMaxYear}, as four digits.`
      : "Choose a month from the list.";
  }
  if (issue.code === "too_big" && typeof issue.maximum === "number") {
    if (field === "technologies" && issue.origin === "array") {
      return `List at most ${issue.maximum} technologies.`;
    }
    if (issue.origin === "array") {
      return `Use at most ${formatNumber(issue.maximum)} paragraphs.`;
    }
    if (field === "technologies") {
      return `Each technology has at most ${issue.maximum} characters.`;
    }
    return `Use at most ${formatNumber(issue.maximum)} characters.`;
  }
  if (issue.code === "invalid_value") return "Choose one of the options.";
  return messageFromText(issue.message) ?? GENERIC_FIELD_MESSAGE;
}

/** Draft copy: a period that is not ongoing needs its end. */
export const PERIOD_END_MESSAGE =
  "Enter the end month and year, or choose Ongoing.";

/**
 * The issues that block a Save, browser-side: the contracts save schema on
 * the request body, plus one form rule (a period with a start, not ongoing,
 * needs an end). Missing required fields never block a Save.
 */
export function validateForm(
  form: ProjectForm,
  payload: ProjectSave,
): FieldIssue[] {
  const issues: FieldIssue[] = [];
  const parsed = projectSaveSchema.safeParse(payload);
  if (!parsed.success) {
    for (const issue of parsed.error.issues as readonly Issue[]) {
      const path = issue.path.filter(
        (segment): segment is string | number => typeof segment !== "symbol",
      );
      const field = fieldOfPath(path);
      issues.push({ field, message: issueMessage(issue, field) });
    }
  }
  const period = (payload.body as { period?: ProjectPeriod }).period;
  if (
    period !== undefined &&
    !form.periodOngoing &&
    period.end === undefined &&
    form.periodStartMonth.trim() + form.periodStartYear.trim() !== ""
  ) {
    issues.push({ field: "periodEndMonth", message: PERIOD_END_MESSAGE });
  }
  return issues;
}

/** A 422's field errors as issues; the message is mapped from its text. */
export function serverIssues(errors: readonly FieldError[]): FieldIssue[] {
  if (errors.length === 0) {
    return [{ field: null, message: GENERIC_FIELD_MESSAGE }];
  }
  return errors.map((error) => {
    const field = fieldOfPath(error.path);
    return {
      field,
      message: messageFromText(error.message) ?? GENERIC_FIELD_MESSAGE,
    };
  });
}

/** One message per field (the first), in form order, then form-level ones. */
export interface FieldErrors {
  readonly byField: ReadonlyMap<FieldId, string>;
  readonly general: readonly string[];
}

/** The fields in the editor's order. */
export const FIELD_ORDER: readonly FieldId[] = [
  "title-en",
  "title-uk",
  "summary-en",
  "summary-uk",
  "role-en",
  "role-uk",
  "keyOutcomes-en",
  "keyOutcomes-uk",
  "technologies",
  "periodStartMonth",
  "periodStartYear",
  "periodEndMonth",
  "periodEndYear",
  "evidenceLabel",
  "ndaSensitive",
];

export function groupIssues(issues: readonly FieldIssue[]): FieldErrors {
  const found = new Map<FieldId, string>();
  const general: string[] = [];
  for (const { field, message } of issues) {
    if (field === null) {
      if (!general.includes(message)) general.push(message);
    } else if (!found.has(field)) {
      found.set(field, message);
    }
  }
  const byField = new Map<FieldId, string>();
  for (const field of FIELD_ORDER) {
    const message = found.get(field);
    if (message !== undefined) byField.set(field, message);
  }
  return { byField, general };
}

/** How many things the Owner has to fix. */
export const errorCount = (errors: FieldErrors) =>
  errors.byField.size + errors.general.length;

/** The rich-text limits, for hints. */
export const LIMITS = { ...RICH_TEXT_LIMITS, ...PROJECT_LIMITS } as const;
