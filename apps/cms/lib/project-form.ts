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
//
// The case study and the ADRs (story 14.2) add fixed keys for its texts and,
// for each repeatable section, an ordered id list under its own name
// (`keyDecisions`, `evidence`, `adrs`) with flat keys per entry
// (`adrs.<id>.context-en`), as the Profile's Experience has (profile-form.ts).
// An entry's id is its stored UUID, created once here and kept through every
// edit and reorder. An ADR's number is not in the form: Publish assigns it.
import {
  ADR_PARTS,
  IMAGE_ALT_MESSAGE,
  IMAGE_TEXT_MESSAGE,
  LOCALES,
  MEDIA_UNKNOWN_MESSAGE,
  PROJECT_LIMITS,
  RICH_TEXT_LIMITS,
  projectPublishSchema,
  projectSaveSchema,
  type EvidenceLabel,
  type EvidenceType,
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
  // The case study (story 14.2).
  "problem",
  "commercialStatement",
  "constraints",
  "architecture",
] as const;

export type LocalizedField = (typeof LOCALIZED_FIELDS)[number];

/** The rich-text fields: one rich-text editor per locale. */
export const RICH_TEXT_FIELDS = [
  "summary",
  "role",
  "keyOutcomes",
  "problem",
  "constraints",
  "architecture",
] as const;

export type RichTextField = (typeof RICH_TEXT_FIELDS)[number];

export type LocalizedKey = `${LocalizedField}-${Locale}`;
/** The plain-text inputs: one line, or a text area (the statement). */
export type TitleKey = `${"title" | "commercialStatement"}-${Locale}`;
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

/** The repeatable sections, each an ordered id list under its own key. */
export const PROJECT_COLLECTIONS = [
  "keyDecisions",
  "evidence",
  "adrs",
] as const;

export type ProjectCollection = (typeof PROJECT_COLLECTIONS)[number];

/** One input of one entry: `keyDecisions.<id>.title-en`, `adrs.<id>.date`. */
export type EntryKey = `${ProjectCollection}.${string}`;

export type EntryValue = string | RichText;

/**
 * Every entry's units, in the editor's order: localized plain text,
 * localized rich text, and single values.
 */
export const ENTRY_UNITS = {
  keyDecisions: [
    { unit: "title", kind: "text" },
    { unit: "rationale", kind: "text" },
    { unit: "adrId", kind: "value" },
  ],
  evidence: [
    { unit: "type", kind: "value" },
    { unit: "label", kind: "text" },
    { unit: "url", kind: "value" },
  ],
  adrs: [
    { unit: "title", kind: "text" },
    { unit: "date", kind: "value" },
    ...ADR_PARTS.map((unit) => ({ unit, kind: "rich" }) as const),
  ],
} as const satisfies Record<
  ProjectCollection,
  readonly { unit: string; kind: "text" | "rich" | "value" }[]
>;

const PERIOD_KEYS = ["periodStart", "periodOngoing", "periodEnd"] as const;

/** Every input's value; the keys are also the inputs' field ids. */
export type ProjectForm = Readonly<Record<TitleKey, string>> &
  Readonly<Record<RichTextKey, RichText>> &
  Readonly<Record<EntryKey, EntryValue>> &
  Readonly<Record<ProjectCollection, readonly string[]>> & {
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

export const entryKey = (
  collection: ProjectCollection,
  id: string,
  unit: string,
): EntryKey => `${collection}.${id}.${unit}`;

/** The entry a field belongs to (`adrs.<id>.…`), or `null`. */
export function entryOfField(
  field: string,
): { readonly collection: ProjectCollection; readonly id: string } | null {
  const match = /^(keyDecisions|evidence|adrs)\.([^.]+)\./u.exec(field);
  return match === null
    ? null
    : { collection: match[1] as ProjectCollection, id: match[2]! };
}

/** A text input's value (`""` when absent). */
export const textOf = (form: ProjectForm, key: string): string => {
  const value = form[key as EntryKey];
  return typeof value === "string" ? value : "";
};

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

/**
 * A doc with nothing in it: no character but whitespace, whatever its
 * structure, and no image. A field that holds only an image is kept on Save
 * (story 15.1); Publish then asks for text.
 */
export const richTextIsBlank = (doc: RichText) =>
  !doc.content.some((block) => block.type === "image") &&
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

/** The keys of one entry's unit: one per Locale, or the unit itself. */
const unitKeys = (
  collection: ProjectCollection,
  id: string,
  { unit, kind }: { unit: string; kind: string },
): EntryKey[] =>
  kind === "value"
    ? [entryKey(collection, id, unit)]
    : LOCALES.map((locale) => entryKey(collection, id, `${unit}-${locale}`));

type StoredEntry = { readonly id: string } & Readonly<Record<string, unknown>>;

const storedEntries = (
  body: ProjectSave["body"],
  collection: ProjectCollection,
): readonly StoredEntry[] => (body[collection] ?? []) as StoredEntry[];

/** The inputs of one entry (`{ id }` alone: a new, empty one). */
function entryValues(
  collection: ProjectCollection,
  entry: StoredEntry,
): Record<EntryKey, EntryValue> {
  const values: Record<EntryKey, EntryValue> = {};
  for (const each of ENTRY_UNITS[collection]) {
    const stored = entry[each.unit];
    if (each.kind === "value") {
      values[entryKey(collection, entry.id, each.unit)] =
        (stored as string | undefined) ?? "";
      continue;
    }
    const map = stored as Partial<Record<Locale, EntryValue>> | undefined;
    for (const locale of LOCALES) {
      values[entryKey(collection, entry.id, `${each.unit}-${locale}`)] =
        map?.[locale] ?? (each.kind === "rich" ? EMPTY_DOC : "");
    }
  }
  return values;
}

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
  const entries: Record<string, EntryValue | readonly string[]> = {};
  for (const collection of PROJECT_COLLECTIONS) {
    const stored = storedEntries(body, collection);
    entries[collection] = stored.map(({ id }) => id);
    for (const entry of stored) {
      Object.assign(entries, entryValues(collection, entry));
    }
  }
  return {
    ...(entries as Record<EntryKey, EntryValue> &
      Record<ProjectCollection, readonly string[]>),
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

/** One repeatable section holds the same entries, in the same order. */
function collectionsEqual(
  a: ProjectForm,
  b: ProjectForm,
  collection: ProjectCollection,
): boolean {
  return (
    contentEqual(a[collection], b[collection]) &&
    a[collection].every((id) =>
      ENTRY_UNITS[collection].every((each) =>
        unitKeys(collection, id, each).every((key) =>
          contentEqual(a[key], b[key]),
        ),
      ),
    )
  );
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
  problem: "Problem",
  commercialStatement: "Commercial statement",
  constraints: "Constraints",
  architecture: "Architecture",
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

/** An image in words, with everything this placement holds but its asset. */
function imageText(attrs: unknown): string {
  const { alt, decorative, illustrative, width, align } = (attrs ??
    {}) as Record<string, unknown>;
  const text = typeof alt === "string" && alt !== "" ? alt : "no alt text";
  const settings = [
    ...(illustrative === true ? ["Illustrative"] : []),
    ...(typeof width === "number" ? [`width ${width}%`] : []),
    ...(typeof align === "string" ? [align] : []),
  ];
  return (
    (decorative === true ? "[Decorative image]" : `[Image: ${text}]`) +
    (settings.length === 0 ? "" : ` (${settings.join(", ")})`)
  );
}

/**
 * A rich-text block as plain lines: lists as "- " and "1. ", code as is, an
 * image in words.
 */
function blockLines(block: unknown, indent = ""): string[] {
  const node = block as { type?: unknown; content?: unknown; attrs?: unknown };
  const children = Array.isArray(node.content)
    ? (node.content as unknown[])
    : [];
  switch (node.type) {
    case "image":
      return [`${indent}${imageText(node.attrs)}`];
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

/** One section in full, every entry and input labelled. */
function collectionText(
  form: ProjectForm,
  collection: ProjectCollection,
): string {
  const ids = form[collection];
  if (ids.length === 0) return entry(SECTION_NAMES[collection], COPY_EMPTY);
  return ids
    .map((id) =>
      [
        entryName(form, collection, id),
        ...ENTRY_UNITS[collection].flatMap((each) =>
          unitKeys(collection, id, each).map((key) => {
            const locale = localeOf(key);
            const value = form[key];
            const plain =
              typeof value === "object"
                ? richTextPlain(value)
                : each.unit === "adrId" && value !== ""
                  ? entryName(form, "adrs", textOf(form, key))
                  : each.unit === "type" && value !== ""
                    ? EVIDENCE_TYPE_NAMES[value as EvidenceType]
                    : textOf(form, key);
            return entry(
              `${UNIT_NAMES[each.unit]}${locale === null ? "" : ` ${LOCALE_TOKENS[locale]}`}`,
              isBlank(plain) ? COPY_EMPTY : plain,
            );
          }),
        ),
      ].join("\n"),
    )
    .join("\n\n");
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
 * from `base` (the loaded version), and every changed repeatable section in
 * full, as plain text labelled by its input's name, in form order,
 * separated by blank lines. Empty when nothing differs.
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
  for (const collection of PROJECT_COLLECTIONS) {
    if (!collectionsEqual(form, base, collection)) {
      entries.push(collectionText(form, collection));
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
      key in stored &&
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

/** A plain single line as stored: line breaks and outer spaces go. */
const plainLine = (text: string) => text.replace(/\s*\n\s*/gu, " ").trim();

/** One entry: changed units from the form, the others exactly as stored. */
function entryOf(
  form: ProjectForm,
  loaded: { readonly content: ProjectSave; readonly form: ProjectForm },
  collection: ProjectCollection,
  id: string,
): unknown {
  const stored = storedEntries(loaded.content.body, collection).find(
    (each) => each.id === id,
  );
  const same = (key: EntryKey) =>
    stored !== undefined && contentEqual(form[key], loaded.form[key]);
  const value = (key: EntryKey) => {
    const input = form[key];
    if (typeof input === "object") {
      return richTextIsBlank(input) ? undefined : input;
    }
    return isBlank(textOf(form, key)) ? undefined : plainLine(input);
  };
  const next: Record<string, unknown> = { id };
  for (const each of ENTRY_UNITS[collection]) {
    const was = stored?.[each.unit];
    const keys = unitKeys(collection, id, each);
    if (each.kind === "value") {
      next[each.unit] = same(keys[0]!) ? was : value(keys[0]!);
      continue;
    }
    const map = defined(
      Object.fromEntries(
        LOCALES.map((locale, index) => {
          const key = keys[index]!;
          return [
            locale,
            same(key) ? (was as Record<string, unknown>)?.[locale] : value(key),
          ];
        }),
      ),
    );
    // A map that was stored stays a map; a new one exists only with values.
    if (was !== undefined || Object.keys(map).length > 0) next[each.unit] = map;
  }
  return defined(next);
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
      const input = form[key];
      map[locale] = !changed(form, loaded.form, [key])
        ? body[field]?.[locale]
        : field === "commercialStatement" && typeof input === "string"
          ? localizedValue(plainLine(input))
          : localizedValue(input);
    }
    const value = defined(map);
    // A map that was stored stays a map; a new one exists only with values.
    next[field] =
      body[field] !== undefined || Object.keys(value).length > 0
        ? value
        : undefined;
  }
  for (const collection of PROJECT_COLLECTIONS) {
    const ids = form[collection];
    // An empty list is sent only when one was stored.
    next[collection] =
      ids.length === 0 && body[collection] === undefined
        ? undefined
        : ids.map((id) => entryOf(form, loaded, collection, id));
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

/**
 * The field a body path (from the request body's root) belongs to. A path
 * into a repeatable section names its entry by position (`adrs.2.date`):
 * `resolveField` turns that into the entry's key in a form.
 */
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
    if ((PROJECT_COLLECTIONS as readonly unknown[]).includes(name)) {
      const collection = name as ProjectCollection;
      const [index, unit, locale] = rest;
      if (typeof index !== "number") return collection;
      const found = ENTRY_UNITS[collection].find((each) => each.unit === unit);
      const at = found ?? ENTRY_UNITS[collection][0];
      const keys = unitKeys(collection, String(index), at);
      return (locale === "uk" ? keys[1] : undefined) ?? keys[0]!;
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

/**
 * A field id with a position (`fieldOfPath`) as the key of the entry at that
 * position in `form`, or `null` when the form has no such input (the issue
 * is then shown for the whole form).
 */
export function resolveField(
  field: FieldId,
  form: ProjectForm,
): FieldId | null {
  const position = /^(keyDecisions|evidence|adrs)\.(\d+)\.(.+)$/u.exec(field);
  if (position === null) return field in form ? field : null;
  const collection = position[1] as ProjectCollection;
  const id = form[collection][Number(position[2])];
  if (id === undefined) return null;
  const key = entryKey(collection, id, position[3]!);
  return key in form ? key : null;
}

/** Draft copy: the fixed inputs' names in the error summary. */
export const FIELD_NAMES: Readonly<Record<Exclude<FieldId, EntryKey>, string>> =
  {
    "title-en": "Title, English",
    "title-uk": "Title, Ukrainian",
    "summary-en": "Summary, English",
    "summary-uk": "Summary, Ukrainian",
    "role-en": "Role, English",
    "role-uk": "Role, Ukrainian",
    "keyOutcomes-en": "Key outcomes, English",
    "keyOutcomes-uk": "Key outcomes, Ukrainian",
    "problem-en": "Problem, English",
    "problem-uk": "Problem, Ukrainian",
    "commercialStatement-en": "Commercial statement, English",
    "commercialStatement-uk": "Commercial statement, Ukrainian",
    "constraints-en": "Constraints, English",
    "constraints-uk": "Constraints, Ukrainian",
    "architecture-en": "Architecture, English",
    "architecture-uk": "Architecture, Ukrainian",
    keyDecisions: "Key decisions",
    evidence: "Evidence",
    adrs: "Public ADRs",
    technologies: "Technologies",
    periodStart: "Start date",
    periodEnd: "End date",
    evidenceLabel: "Evidence label",
    ndaSensitive: "NDA-sensitive content",
  };

/** Draft copy: one entry's name, before its position. */
const SECTION_NAMES: Readonly<Record<ProjectCollection, string>> = {
  keyDecisions: "Decision",
  evidence: "Evidence",
  adrs: "ADR entry",
};

/** Draft copy: an entry's units, without the Locale. */
const UNIT_NAMES: Readonly<Record<string, string>> = {
  title: "Title",
  rationale: "Rationale",
  adrId: "ADR",
  type: "Type",
  label: "Label",
  url: "Link",
  date: "Date",
  context: "Context",
  decision: "Decision",
  alternatives: "Alternatives considered",
  consequences: "Consequences",
};

/** The Evidence types, as the English site names them. */
export const EVIDENCE_TYPE_NAMES: Readonly<Record<EvidenceType, string>> = {
  repository: "Repository",
  ci: "CI",
  accessibility: "Accessibility",
  performance: "Performance",
  process: "Process",
};

/** Draft copy: a card's title while its entry has none. */
const UNTITLED_ENTRY: Readonly<Record<ProjectCollection, string>> = {
  keyDecisions: "Untitled decision",
  evidence: "Untitled evidence",
  adrs: "Untitled ADR",
};

/** An entry's title or label: English, else Ukrainian, else `""`. */
function entryLabel(
  form: ProjectForm,
  collection: ProjectCollection,
  id: string,
): string {
  const unit = collection === "evidence" ? "label" : "title";
  for (const locale of LOCALES) {
    const key = entryKey(collection, id, `${unit}-${locale}`);
    const text = textOf(form, key).trim();
    if (text !== "") return text;
  }
  return "";
}

/** Draft copy: a card's title. */
export const entryTitle = (
  form: ProjectForm,
  collection: ProjectCollection,
  id: string,
) => entryLabel(form, collection, id) || UNTITLED_ENTRY[collection];

/** Draft copy: an entry named by position and title, for messages. */
export function entryName(
  form: ProjectForm,
  collection: ProjectCollection,
  id: string,
): string {
  const label = entryLabel(form, collection, id);
  const name = `${SECTION_NAMES[collection]} ${form[collection].indexOf(id) + 1}`;
  return label === "" ? name : `${name} (${label})`;
}

/** An ADR's permanent number as the site shows it, or that it has none yet. */
export function adrNumberText(
  id: string,
  numbers: Readonly<Record<string, number>>,
): string {
  const number = numbers[id];
  return number === undefined
    ? "Numbered when published"
    : `ADR-${String(number).padStart(3, "0")}`;
}

/** Draft copy: a collapsed card's summary line; missing parts are named. */
export function entrySummary(
  form: ProjectForm,
  collection: ProjectCollection,
  id: string,
  numbers: Readonly<Record<string, number>>,
): string {
  const text = (unit: string) =>
    textOf(form, entryKey(collection, id, unit)).trim();
  switch (collection) {
    case "keyDecisions": {
      const adr = text("adrId");
      if (adr === "") return "No ADR";
      return numbers[adr] === undefined
        ? `ADR: ${entryTitle(form, "adrs", adr)}`
        : adrNumberText(adr, numbers);
    }
    case "evidence": {
      const type = text("type");
      return [
        type === "" ? "No type" : EVIDENCE_TYPE_NAMES[type as EvidenceType],
        text("url") || "No link",
      ].join(" · ");
    }
    case "adrs":
      return [adrNumberText(id, numbers), text("date") || "No date"].join(
        " · ",
      );
  }
}

/** Draft copy: any input's name in the error summary. */
export function fieldName(field: FieldId, form: ProjectForm): string {
  const owner = entryOfField(field);
  if (owner === null) return FIELD_NAMES[field as keyof typeof FIELD_NAMES];
  const unit = field.slice(`${owner.collection}.${owner.id}.`.length);
  const locale = localeOf(field);
  const name = UNIT_NAMES[locale === null ? unit : unit.slice(0, -3)] ?? unit;
  const suffix =
    locale === null ? "" : locale === "en" ? ", English" : ", Ukrainian";
  return `${entryName(form, owner.collection, owner.id)}: ${name}${suffix}`;
}

const formatNumber = (value: number) => value.toLocaleString("en-GB");

/** Draft copy: the case-study and ADR inputs' formats (story 14.2). */
export const EVIDENCE_LINK_MESSAGE =
  "Enter a link that starts with https:// and contains no spaces.";
export const ADR_DATE_MESSAGE = `Choose a date from ${PROJECT_LIMITS.periodMinYear} to ${PROJECT_LIMITS.periodMaxYear}.`;

/** Draft copy: a link outside R9. */
export const LINK_MESSAGE =
  "Links must start with https:// or mailto: and contain no spaces.";

/** Draft copy: the rich-text block limit. */
const blocksMessage = (count: string) =>
  `Use at most ${count} paragraphs, subheadings, code blocks and images.`;

/** Draft copy: a Save refused for an image that was deleted (story 20.3). */
export const IMAGE_GONE_MESSAGE =
  "An image here is no longer available. Remove it, or choose another.";

/** Draft copy: why a value cannot be saved, from the message alone. */
export function messageFromText(text: string): string | undefined {
  if (text === MEDIA_UNKNOWN_MESSAGE) {
    return IMAGE_GONE_MESSAGE;
  }
  // The publish tier's own words (story 15.1), the same for every field.
  if (text === IMAGE_ALT_MESSAGE || text === IMAGE_TEXT_MESSAGE) return text;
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
  if (/^Must be an https:\/\/ link\.$/.test(text)) return EVIDENCE_LINK_MESSAGE;
  if (/^A date is a calendar day|^The year is between/.test(text)) {
    return ADR_DATE_MESSAGE;
  }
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
    if ((PROJECT_COLLECTIONS as readonly unknown[]).includes(field)) {
      return `Add at most ${issue.maximum}. Remove one to save.`;
    }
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
  "problem-en",
  "problem-uk",
  "commercialStatement-en",
  "commercialStatement-uk",
  "constraints-en",
  "constraints-uk",
  "architecture-en",
  "architecture-uk",
  "keyDecisions",
  "evidence",
  "adrs",
  "technologies",
  "periodStart",
  "periodEnd",
  "evidenceLabel",
  "ndaSensitive",
];

/** Every field of `form` in the editor's order, entries in their places. */
export function fieldOrder(form: ProjectForm): FieldId[] {
  return FIELD_ORDER.flatMap((field) => {
    if (!(PROJECT_COLLECTIONS as readonly string[]).includes(field)) {
      return [field];
    }
    const collection = field as ProjectCollection;
    return [
      collection,
      ...form[collection].flatMap((id) =>
        ENTRY_UNITS[collection].flatMap((each) =>
          unitKeys(collection, id, each),
        ),
      ),
    ];
  });
}

/**
 * Groups issues by field in the editor's order; a field named by position
 * becomes its entry's input in `form` (none: shown for the form).
 */
export function groupIssues(
  issues: readonly FieldIssue[],
  form: ProjectForm,
): FieldErrors {
  return groupIssuesIn(
    fieldOrder(form),
    issues.map(({ field, message }) => ({
      field: field === null ? null : resolveField(field, form),
      message,
    })),
  );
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
  if (/An evidence type is required for Publish/.test(text)) {
    return "Choose a type to publish.";
  }
  if (/A link is required for Publish/.test(text)) {
    return "Enter a link to publish.";
  }
  if (/A date is required for Publish/.test(text)) {
    return "Choose the date to publish.";
  }
  if (/names an ADR that is not here/.test(text)) {
    return "Choose an ADR of this project, or No ADR.";
  }
  return messageFromText(text) ?? GENERIC_FIELD_MESSAGE;
}

// -------------------------------------------------- the case study (14.2)

const CASE_STUDY_TEXTS = [
  "problem",
  "commercialStatement",
  "constraints",
  "architecture",
] as const;

/**
 * Whether the form holds a case study, as Publish reads it: any of its texts
 * in either Locale, or a listed decision or evidence row. Publish then needs
 * the problem in English.
 */
export function formHasCaseStudy(form: ProjectForm): boolean {
  return (
    CASE_STUDY_TEXTS.some((field) =>
      LOCALES.some(
        (locale) => !localizedIsBlank(form, localizedKey(field, locale)),
      ),
    ) ||
    form.keyDecisions.length > 0 ||
    form.evidence.length > 0
  );
}

/** The form with one more, empty entry at the end of `collection`. */
export function addEntry(
  form: ProjectForm,
  collection: ProjectCollection,
  id: string,
): ProjectForm {
  return {
    ...form,
    ...entryValues(collection, { id }),
    [collection]: [...form[collection], id],
  };
}

/**
 * The form without the entry `id` and its inputs. A decision that named a
 * removed ADR names none.
 */
export function removeEntry(
  form: ProjectForm,
  collection: ProjectCollection,
  id: string,
): ProjectForm {
  const next = Object.fromEntries(
    Object.entries(form).filter(
      ([key]) => !key.startsWith(`${collection}.${id}.`),
    ),
  ) as Record<string, unknown>;
  next[collection] = form[collection].filter((each) => each !== id);
  if (collection === "adrs") {
    for (const decision of form.keyDecisions) {
      const key = entryKey("keyDecisions", decision, "adrId");
      if (form[key] === id) next[key] = "";
    }
  }
  return next as unknown as ProjectForm;
}

/** The form with the entry at `from` of `collection` moved to `to`. */
export function moveEntry(
  form: ProjectForm,
  collection: ProjectCollection,
  from: number,
  to: number,
): ProjectForm {
  const ids = [...form[collection]];
  if (from === to || to < 0 || to >= ids.length || ids[from] === undefined) {
    return form;
  }
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved!);
  return { ...form, [collection]: ids };
}

/** How many entries each section holds at most. */
export const ENTRY_LIMITS: Readonly<Record<ProjectCollection, number>> = {
  keyDecisions: PROJECT_LIMITS.keyDecisionsMaxItems,
  evidence: PROJECT_LIMITS.evidenceMaxItems,
  adrs: PROJECT_LIMITS.adrsMaxItems,
};

/** The Project's form, for the shared editor flows (story 13.1). */
/**
 * The inputs whose rules depend on `field` (refinement 2026-12-21): the
 * period's three units on each other, and the NDA flag on the Evidence
 * label (Commercial makes it NDA-sensitive); any case-study input can make
 * the English problem required, and a Ukrainian text its English one (story
 * 14.2).
 */
export function projectDependentFields(field: string): readonly string[] {
  if (
    field === "periodStart" ||
    field === "periodOngoing" ||
    field === "periodEnd"
  ) {
    return ["periodStart", "periodOngoing", "periodEnd"];
  }
  const text = CASE_STUDY_TEXTS.find((name) => field.startsWith(`${name}-`));
  if (text !== undefined) return ["problem-en", `${text}-en`];
  if (/^(keyDecisions|evidence)(\.|$)/u.test(field)) return ["problem-en"];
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
