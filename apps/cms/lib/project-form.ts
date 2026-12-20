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
  projectPublishSchema,
  projectSaveSchema,
  type EvidenceLabel,
  type FieldError,
  type Locale,
  type ProjectPeriod,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import {
  errorCountOf,
  groupIssuesIn,
  type FieldErrorsOf,
  type FieldIssueOf,
  type FormKind,
} from "./form-kind";

export const LOCALIZED_FIELDS = [
  "title",
  "summary",
  "role",
  "keyOutcomes",
] as const;

export type LocalizedField = (typeof LOCALIZED_FIELDS)[number];

/** The rich-text fields: one rich-text editor per locale. */
export const RICH_TEXT_FIELDS = ["summary", "role", "keyOutcomes"] as const;

export type RichTextField = (typeof RICH_TEXT_FIELDS)[number];

export type LocalizedKey = `${LocalizedField}-${Locale}`;
export type TitleKey = `title-${Locale}`;
export type RichTextKey = `${RichTextField}-${Locale}`;

/** A month of a year (the period's precision). */
export interface YearMonth {
  readonly year: number;
  /** 1–12. */
  readonly month: number;
}

/**
 * One technology chip. `id` is a stable identity for reordering, removal and
 * focus only; it is never sent, and two forms compare by names alone.
 */
export interface TechnologyChip {
  readonly id: string;
  readonly name: string;
}

const PERIOD_KEYS = ["periodStart", "periodOngoing", "periodEnd"] as const;

/** Every input's value; the keys are also the inputs' field ids. */
export type ProjectForm = Readonly<Record<TitleKey, string>> &
  Readonly<Record<RichTextKey, RichText>> & {
    readonly technologies: readonly TechnologyChip[];
    readonly periodStart: YearMonth | null;
    /** Ongoing: the period has no end; an entered end is kept, not sent. */
    readonly periodOngoing: boolean;
    readonly periodEnd: YearMonth | null;
    readonly evidenceLabel: "" | EvidenceLabel;
    readonly ndaSensitive: boolean;
  };

export type FieldId = Exclude<keyof ProjectForm, "periodOngoing">;

export const EMPTY_CONTENT: ProjectSave = { body: {}, governance: {} };

/** What an empty rich-text editor holds: one empty paragraph (R1, R3). */
export const EMPTY_DOC: RichText = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export const localizedKey = <F extends LocalizedField>(
  field: F,
  locale: Locale,
) => `${field}-${locale}` as `${F}-${Locale}`;

export const isRichTextField = (field: string): field is RichTextField =>
  (RICH_TEXT_FIELDS as readonly string[]).includes(field);

/** The locale of a localized field id, or `null`. */
export function localeOf(field: FieldId): Locale | null {
  const match = /-(en|uk)$/.exec(field);
  return match === null ? null : (match[1] as Locale);
}

/** Every text of a doc, in order (any node type). */
function docTexts(node: unknown, out: string[] = []): string[] {
  const value = node as { text?: unknown; content?: unknown };
  if (typeof value.text === "string") out.push(value.text);
  if (Array.isArray(value.content)) {
    for (const child of value.content) docTexts(child, out);
  }
  return out;
}

/** No character but whitespace: an edited field like this is omitted. */
const isBlank = (text: string) => /^\s*$/u.test(text);

/** A doc with no character but whitespace, whatever its structure. */
export const richTextIsBlank = (doc: RichText) =>
  docTexts(doc).every((text) => isBlank(text));

/** A localized input holds nothing but whitespace. */
export function localizedIsBlank(form: ProjectForm, key: LocalizedKey) {
  const value = form[key];
  return typeof value === "string" ? isBlank(value) : richTextIsBlank(value);
}

let chips = 0;
/** A new chip with a fresh identity. */
export function technologyChip(name: string): TechnologyChip {
  chips += 1;
  return { id: `technology-${chips}`, name };
}

/** Two chip lists name the same technologies in the same order. */
const sameNames = (
  a: readonly TechnologyChip[],
  b: readonly TechnologyChip[],
) =>
  a.length === b.length &&
  a.every((chip, index) => chip.name === b[index]!.name);

/** The form showing stored content. */
export function toForm(content: ProjectSave): ProjectForm {
  const { body, governance } = content;
  const values = {} as Record<LocalizedKey, string | RichText>;
  for (const field of LOCALIZED_FIELDS) {
    for (const locale of LOCALES) {
      const value = body[field]?.[locale];
      values[localizedKey(field, locale)] =
        value ?? (isRichTextField(field) ? EMPTY_DOC : "");
    }
  }
  const period = body.period;
  return {
    ...(values as Record<TitleKey, string> & Record<RichTextKey, RichText>),
    technologies: (body.technologies ?? []).map(technologyChip),
    periodStart: period ? period.start : null,
    periodOngoing: period !== undefined && period.end === undefined,
    periodEnd: period?.end ?? null,
    evidenceLabel: governance.evidenceLabel ?? "",
    ndaSensitive: governance.ndaSensitive === true,
  };
}

/** One input's two values are the same (chips by name, the rest by value). */
export function valueEqual<K extends keyof ProjectForm>(
  key: K,
  a: ProjectForm[K],
  b: ProjectForm[K],
): boolean {
  if (key === "technologies") {
    return sameNames(
      a as readonly TechnologyChip[],
      b as readonly TechnologyChip[],
    );
  }
  return contentEqual(a, b);
}

/**
 * Every key of two forms holds the same value. While both are Ongoing, an
 * end kept in the form is not compared: it is never sent.
 */
export function formsEqual(a: ProjectForm, b: ProjectForm): boolean {
  return (Object.keys(a) as (keyof ProjectForm)[]).every(
    (key) =>
      (key === "periodEnd" && a.periodOngoing && b.periodOngoing) ||
      valueEqual(key, a[key], b[key]),
  );
}

// ------------------------------------------------------- copy my changes

/** Draft copy: each unit's label in [Copy my changes] (the inputs' names). */
const COPY_LABELS: Readonly<Record<LocalizedField, string>> = {
  title: "Title",
  summary: "Summary",
  role: "Role",
  keyOutcomes: "Key outcomes",
};
const LOCALE_TOKENS: Readonly<Record<Locale, string>> = { en: "EN", uk: "УКР" };
/** Draft copy: an empty value in [Copy my changes]. */
export const COPY_EMPTY = "(empty)";

const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  timeZone: "UTC",
});
/** "March 2021". */
const monthInWords = ({ year, month }: YearMonth) =>
  `${MONTH.format(new Date(Date.UTC(2000, month - 1, 1)))} ${year}`;

/** The plain text of inline content; a link's address follows its text. */
function inlineText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  let out = "";
  let href: string | null = null;
  for (const node of content as readonly {
    text?: unknown;
    marks?: readonly { type?: unknown; attrs?: { href?: unknown } }[];
  }[]) {
    const link = node.marks?.find((mark) => mark.type === "link");
    const next = typeof link?.attrs?.href === "string" ? link.attrs.href : null;
    if (href !== null && next !== href) out += ` (${href})`;
    href = next;
    if (typeof node.text === "string") out += node.text;
  }
  if (href !== null) out += ` (${href})`;
  return out;
}

/** A rich-text block as plain lines: lists as "- " and "1. ", code as is. */
function blockLines(block: unknown, indent = ""): string[] {
  const node = block as { type?: unknown; content?: unknown };
  const children = Array.isArray(node.content)
    ? (node.content as unknown[])
    : [];
  switch (node.type) {
    case "bulletList":
    case "orderedList":
      return children.flatMap((item, index) => {
        const marker = node.type === "bulletList" ? "- " : `${index + 1}. `;
        const parts = (item as { content?: unknown }).content;
        const [first, ...rest] = Array.isArray(parts) ? parts : [];
        const nested = `${indent}${" ".repeat(marker.length)}`;
        return [
          `${indent}${marker}${inlineText((first as { content?: unknown })?.content)}`,
          ...rest.flatMap((part) =>
            (part as { type?: unknown }).type === "paragraph"
              ? [
                  `${nested}${inlineText((part as { content?: unknown }).content)}`,
                ]
              : blockLines(part, nested),
          ),
        ];
      });
    case "codeBlock":
      return inlineText(children)
        .split("\n")
        .map((line) => `${indent}${line}`);
    default:
      return [`${indent}${inlineText(children)}`];
  }
}

/** A rich-text value as plain text, one block per line. */
export function richTextPlain(doc: RichText): string {
  const blocks = (doc as { content?: unknown }).content;
  return (Array.isArray(blocks) ? blocks : [])
    .flatMap((block) => blockLines(block))
    .join("\n");
}

function periodInWords(form: ProjectForm): string {
  const { periodStart: start, periodEnd: end, periodOngoing: ongoing } = form;
  if (start === null && end === null && !ongoing) return COPY_EMPTY;
  const from = start === null ? "No start date" : monthInWords(start);
  if (ongoing) return `${from} – Ongoing`;
  return end === null ? from : `${from} – ${monthInWords(end)}`;
}

const LABEL_NAMES: Readonly<Record<ProjectForm["evidenceLabel"], string>> = {
  "": "Not chosen yet",
  commercial: "Commercial",
  personal: "Personal",
};

/** One entry: on the label's line, or below it when it has several lines. */
const entry = (label: string, value: string) =>
  value.includes("\n") ? `${label}:\n${value}` : `${label}: ${value}`;

/**
 * [Copy my changes] (story 8.5, UX-H9): every unit of `form` that differs
 * from `base` (the loaded version), as plain text labelled by its input's
 * name, in form order, separated by blank lines. Empty when nothing differs.
 */
export function changedFieldsText(
  form: ProjectForm,
  base: ProjectForm,
): string {
  const entries: string[] = [];
  for (const field of LOCALIZED_FIELDS) {
    for (const locale of LOCALES) {
      const key = localizedKey(field, locale);
      if (valueEqual(key, form[key], base[key])) continue;
      const label = `${COPY_LABELS[field]} ${LOCALE_TOKENS[locale]}`;
      const value = form[key];
      const text = localizedIsBlank(form, key)
        ? COPY_EMPTY
        : typeof value === "string"
          ? value
          : richTextPlain(value);
      entries.push(entry(label, text));
    }
  }
  if (!valueEqual("technologies", form.technologies, base.technologies)) {
    const names = form.technologies.map((chip) => chip.name);
    entries.push(
      entry("Technologies", names.length === 0 ? COPY_EMPTY : names.join(", ")),
    );
  }
  const periodChanged =
    form.periodOngoing && base.periodOngoing
      ? !valueEqual("periodStart", form.periodStart, base.periodStart)
      : PERIOD_KEYS.some((key) => !valueEqual(key, form[key], base[key]));
  if (periodChanged) entries.push(entry("Period", periodInWords(form)));
  if (form.evidenceLabel !== base.evidenceLabel) {
    entries.push(entry("Evidence label", LABEL_NAMES[form.evidenceLabel]));
  }
  if (form.ndaSensitive !== base.ndaSensitive) {
    entries.push(
      entry("NDA-sensitive content", form.ndaSensitive ? "Yes" : "No"),
    );
  }
  return entries.join("\n\n");
}

/**
 * The form after a confirmed Save of `sent`: an input still holding what was
 * sent shows the stored value (the same content, as the form shows it); an
 * input changed while the Save was in flight keeps the newer edit, which
 * stays unsaved. A value equal to the stored one keeps its identity (chip
 * ids, the editor's doc), so nothing re-renders for nothing.
 */
export function mergeAfterSave(
  current: ProjectForm,
  sent: ProjectForm,
  stored: ProjectForm,
): ProjectForm {
  const merged = { ...current } as Record<keyof ProjectForm, unknown>;
  for (const key of Object.keys(current) as (keyof ProjectForm)[]) {
    // An end kept (not sent) while Ongoing is on stays in the form.
    if (key === "periodEnd" && current.periodOngoing && sent.periodOngoing) {
      continue;
    }
    if (
      valueEqual(key, current[key], sent[key]) &&
      !valueEqual(key, current[key], stored[key])
    ) {
      merged[key] = stored[key];
    }
  }
  return merged as ProjectForm;
}

/**
 * The period the inputs describe; `undefined` when nothing is entered. An
 * end entered before Ongoing was chosen is kept in the form and not sent.
 * A missing start stays missing, so validation reports it.
 */
function periodOf(form: ProjectForm): unknown {
  const { periodStart: start, periodEnd: end, periodOngoing: ongoing } = form;
  if (start === null && end === null && !ongoing) return undefined;
  return defined({
    start: start ?? undefined,
    end: ongoing ? undefined : (end ?? undefined),
  });
}

/** Drops `undefined` members, so absent values are absent keys. */
function defined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, member]) => member !== undefined),
  ) as T;
}

/** The value one edited localized input stands for; blank is no value. */
function localizedValue(value: string | RichText) {
  if (typeof value === "string") return isBlank(value) ? undefined : value;
  return richTextIsBlank(value) ? undefined : value;
}

/** The edited technologies' names; none is no value. */
function technologiesOf(chipsList: readonly TechnologyChip[]) {
  return chipsList.length === 0
    ? undefined
    : chipsList.map((chip) => chip.name);
}

const changed = (
  form: ProjectForm,
  baseline: ProjectForm,
  keys: readonly (keyof ProjectForm)[],
) => keys.some((key) => !valueEqual(key, form[key], baseline[key]));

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
        ? localizedValue(form[key])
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
export type FieldIssue = FieldIssueOf<FieldId>;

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
    if (name === "period")
      return rest[0] === "end" ? "periodEnd" : "periodStart";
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
  periodStart: "Start date",
  periodEnd: "End date",
  evidenceLabel: "Evidence label",
  ndaSensitive: "NDA-sensitive content",
};

const formatNumber = (value: number) => value.toLocaleString("en-GB");

/** Draft copy: a link outside R9. */
export const LINK_MESSAGE =
  "Links must start with https:// or mailto: and contain no spaces.";

/** Draft copy: the rich-text block limit. */
const blocksMessage = (count: string) =>
  `Use at most ${count} paragraphs, subheadings and code blocks.`;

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
  const blocks = /at most ([0-9,]+) paragraphs/.exec(text);
  if (blocks) return blocksMessage(blocks[1]!);
  if (/^R9: /.test(text)) return LINK_MESSAGE;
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
  if (field === "periodStart" || field === "periodEnd") {
    return field === "periodStart" &&
      issue.code === "invalid_type" &&
      /received undefined/.test(issue.message)
      ? PERIOD_START_MESSAGE
      : "Choose a month and year from the list.";
  }
  if (issue.code === "too_big" && typeof issue.maximum === "number") {
    if (field === "technologies" && issue.origin === "array") {
      return `List at most ${issue.maximum} technologies.`;
    }
    if (issue.origin === "array") {
      return blocksMessage(formatNumber(issue.maximum));
    }
    if (field === "technologies") {
      return `Each technology has at most ${issue.maximum} characters.`;
    }
    return `Use at most ${formatNumber(issue.maximum)} characters.`;
  }
  if (issue.code === "invalid_value") return "Choose one of the options.";
  return messageFromText(issue.message) ?? GENERIC_FIELD_MESSAGE;
}

/** Draft copy: a period needs its start. */
export const PERIOD_START_MESSAGE = "Choose the start month and year.";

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
    form.periodStart !== null
  ) {
    issues.push({ field: "periodEnd", message: PERIOD_END_MESSAGE });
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
export type FieldErrors = FieldErrorsOf<FieldId>;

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
  "periodStart",
  "periodEnd",
  "evidenceLabel",
  "ndaSensitive",
];

export function groupIssues(issues: readonly FieldIssue[]): FieldErrors {
  return groupIssuesIn(FIELD_ORDER, issues);
}

/** How many things the Owner has to fix. */
export const errorCount = (errors: FieldErrors) => errorCountOf(errors);

/** The rich-text limits, for hints. */
export const LIMITS = { ...RICH_TEXT_LIMITS, ...PROJECT_LIMITS } as const;

/**
 * Draft copy: a publish-tier message by the contracts' text (story 9.12;
 * moved here from publish-flow.ts in story 13.1, which re-exports it).
 */
export function publishMessage(text: string): string {
  if (/Required in English for Publish/.test(text)) {
    return "Required in English to publish.";
  }
  if (/An Evidence Label is required for Publish/.test(text)) {
    return "Choose an Evidence label to publish.";
  }
  if (/The period must not end before it starts/.test(text)) {
    return "The end date must not be before the start date.";
  }
  return messageFromText(text) ?? GENERIC_FIELD_MESSAGE;
}

/** The Project's form, for the shared editor flows (story 13.1). */
/**
 * The inputs whose rules depend on `field` (refinement 2026-12-21): the
 * period's three units on each other, and the NDA flag on the Evidence
 * label (Commercial makes it NDA-sensitive).
 */
export function projectDependentFields(field: string): readonly string[] {
  if (
    field === "periodStart" ||
    field === "periodOngoing" ||
    field === "periodEnd"
  ) {
    return ["periodStart", "periodOngoing", "periodEnd"];
  }
  return field === "evidenceLabel" ? ["ndaSensitive"] : [];
}

export const PROJECT_FORM_KIND: FormKind<ProjectSave, ProjectForm, FieldId> = {
  toForm,
  toPayload,
  validateForm,
  formsEqual,
  serverIssues,
  fieldOfPath,
  publishSchema: projectPublishSchema,
  publishMessage,
  dependentFields: projectDependentFields,
};
