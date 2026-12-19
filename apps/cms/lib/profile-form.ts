// The Profile editor's form model (story 13.1): what the inputs hold, how
// the stored Profile becomes that form and back, the browser-side Save
// validation with the contracts save schema, and how a validation issue
// names its field. Every value is plain text: the name and professional
// title one line per Locale, the introduction one text area per Locale with
// paragraphs separated by a blank line (plain paragraphs, never parsed as
// markup), and the three contacts.
//
// Lossless, like the Project form (Owner Decision D13 of story 8.3): a unit
// the Owner has not changed (one Locale of a localized field, one contact) is
// sent exactly as it was loaded.
import {
  LOCALES,
  profilePublishSchema,
  profileSaveSchema,
  type FieldError,
  type Locale,
  type ProfileSave,
} from "@portfolio/contracts";
import {
  errorCountOf,
  groupIssuesIn,
  type FieldErrorsOf,
  type FieldIssueOf,
  type FormKind,
  type IssuePath,
} from "./form-kind";
import { GENERIC_FIELD_MESSAGE, messageFromText } from "./project-form";

export const PROFILE_LOCALIZED_FIELDS = [
  "name",
  "professionalTitle",
  "introduction",
] as const;

export type ProfileLocalizedField = (typeof PROFILE_LOCALIZED_FIELDS)[number];

export const CONTACT_FIELDS = ["email", "githubUrl", "linkedinUrl"] as const;

export type ContactField = (typeof CONTACT_FIELDS)[number];

export type ProfileLocalizedKey = `${ProfileLocalizedField}-${Locale}`;

/** Every input's value; the keys are also the inputs' field ids. */
export type ProfileForm = Readonly<Record<ProfileLocalizedKey, string>> &
  Readonly<Record<ContactField, string>>;

export type ProfileFieldId = keyof ProfileForm;

export const EMPTY_PROFILE: ProfileSave = { body: {}, governance: {} };

const key = (field: ProfileLocalizedField, locale: Locale) =>
  `${field}-${locale}` as ProfileLocalizedKey;

/** No character but whitespace: an edited input like this is no value. */
const isBlank = (text: string) => /^\s*$/u.test(text);

/** The text area's text of stored paragraphs: one blank line between each. */
export const paragraphsText = (paragraphs: readonly string[]) =>
  paragraphs.join("\n\n");

/**
 * The paragraphs a text area holds: split at blank lines; within one, line
 * breaks become spaces and each line is trimmed; empty paragraphs are
 * dropped. Plain text only: nothing is parsed as markup.
 */
export function textParagraphs(text: string): string[] {
  return text
    .split(/\n[^\S\n]*\n/u)
    .map((paragraph) =>
      paragraph
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line !== "")
        .join(" "),
    )
    .filter((paragraph) => paragraph !== "");
}

/** The form showing the stored Profile. */
export function toProfileForm(content: ProfileSave): ProfileForm {
  const { body } = content;
  const values = {} as Record<ProfileLocalizedKey | ContactField, string>;
  for (const locale of LOCALES) {
    values[key("name", locale)] = body.name?.[locale] ?? "";
    values[key("professionalTitle", locale)] =
      body.professionalTitle?.[locale] ?? "";
    const paragraphs = body.introduction?.[locale];
    values[key("introduction", locale)] =
      paragraphs === undefined ? "" : paragraphsText(paragraphs);
  }
  for (const field of CONTACT_FIELDS) values[field] = body[field] ?? "";
  return values;
}

export function profileFormsEqual(a: ProfileForm, b: ProfileForm): boolean {
  return (Object.keys(a) as ProfileFieldId[]).every((id) => a[id] === b[id]);
}

/** Drops `undefined` members, so absent values are absent keys. */
function defined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, member]) => member !== undefined),
  ) as T;
}

/** The value one edited localized input stands for; blank is no value. */
function localizedValue(field: ProfileLocalizedField, text: string) {
  if (field === "introduction") {
    const paragraphs = textParagraphs(text);
    return paragraphs.length === 0 ? undefined : paragraphs;
  }
  return isBlank(text) ? undefined : text.trim();
}

/**
 * The Save request body: each unit the Owner changed is converted from its
 * input, each unit unchanged since `loaded` was confirmed is sent exactly as
 * stored. Governance is always `{}`. Not validated here (`validateProfile`).
 */
export function toProfilePayload(
  form: ProfileForm,
  loaded: { readonly content: ProfileSave; readonly form: ProfileForm },
): ProfileSave {
  const { body } = loaded.content;
  const next: Record<string, unknown> = {};
  for (const field of PROFILE_LOCALIZED_FIELDS) {
    const map: Partial<Record<Locale, unknown>> = {};
    for (const locale of LOCALES) {
      const id = key(field, locale);
      map[locale] =
        form[id] === loaded.form[id]
          ? body[field]?.[locale]
          : localizedValue(field, form[id]);
    }
    const value = defined(map);
    // A map that was stored stays a map; a new one exists only with values.
    next[field] =
      body[field] !== undefined || Object.keys(value).length > 0
        ? value
        : undefined;
  }
  for (const field of CONTACT_FIELDS) {
    next[field] =
      form[field] === loaded.form[field]
        ? body[field]
        : isBlank(form[field])
          ? undefined
          : form[field].trim();
  }
  return { body: defined(next) as ProfileSave["body"], governance: {} };
}

/** The field a body path (from the request body's root) belongs to. */
export function profileFieldOfPath(path: IssuePath): ProfileFieldId | null {
  const [group, name, locale] = path;
  if (group !== "body") return null;
  if ((PROFILE_LOCALIZED_FIELDS as readonly unknown[]).includes(name)) {
    const target = (LOCALES as readonly unknown[]).includes(locale)
      ? (locale as Locale)
      : "en";
    return key(name as ProfileLocalizedField, target);
  }
  if ((CONTACT_FIELDS as readonly unknown[]).includes(name)) {
    return name as ContactField;
  }
  return null;
}

/** Draft copy: an input's name in the error summary. */
export const PROFILE_FIELD_NAMES: Readonly<Record<ProfileFieldId, string>> = {
  "name-en": "Name, English",
  "name-uk": "Name, Ukrainian",
  "professionalTitle-en": "Professional title, English",
  "professionalTitle-uk": "Professional title, Ukrainian",
  "introduction-en": "Introduction, English",
  "introduction-uk": "Introduction, Ukrainian",
  email: "Email",
  githubUrl: "GitHub",
  linkedinUrl: "LinkedIn",
};

/** The fields in the editor's order. */
export const PROFILE_FIELD_ORDER = Object.keys(
  PROFILE_FIELD_NAMES,
) as ProfileFieldId[];

export type ProfileFieldIssue = FieldIssueOf<ProfileFieldId>;
export type ProfileFieldErrors = FieldErrorsOf<ProfileFieldId>;

/** Draft copy: why a value cannot be saved, by field and message. */
function profileMessage(
  field: ProfileFieldId | null,
  issue: {
    readonly code?: string;
    readonly message: string;
    readonly maximum?: unknown;
  },
): string {
  if (field === "email")
    return "Enter an e-mail address such as name@example.org.";
  if (field === "githubUrl") {
    return "Enter your GitHub profile link, starting with https://github.com/.";
  }
  if (field === "linkedinUrl") {
    return "Enter your LinkedIn profile link, starting with https://www.linkedin.com/ or https://linkedin.com/.";
  }
  if (field?.startsWith("introduction") === true) {
    if (issue.code === "too_big" && typeof issue.maximum === "number") {
      return /character/.test(issue.message)
        ? `Each paragraph has at most ${issue.maximum.toLocaleString("en-GB")} characters.`
        : `Use at most ${issue.maximum} paragraphs.`;
    }
  }
  if (/visible text/.test(issue.message)) return "Enter visible text.";
  return messageFromText(issue.message) ?? GENERIC_FIELD_MESSAGE;
}

/**
 * The issues that block a Save, browser-side: the contracts save schema on
 * the request body. Missing required fields never block a Save.
 */
export function validateProfile(
  _form: ProfileForm,
  payload: ProfileSave,
): ProfileFieldIssue[] {
  const parsed = profileSaveSchema.safeParse(payload);
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => {
    const path = issue.path.filter(
      (segment): segment is string | number => typeof segment !== "symbol",
    );
    const field = profileFieldOfPath(path);
    return {
      field,
      message: profileMessage(field, {
        code: issue.code,
        message: issue.message,
        maximum: "maximum" in issue ? issue.maximum : undefined,
      }),
    };
  });
}

/** A 422's field errors as issues. */
export function profileServerIssues(
  errors: readonly FieldError[],
): ProfileFieldIssue[] {
  if (errors.length === 0) {
    return [{ field: null, message: GENERIC_FIELD_MESSAGE }];
  }
  return errors.map((error) => {
    const field = profileFieldOfPath(error.path);
    return { field, message: profileMessage(field, error) };
  });
}

/** Draft copy: a publish-tier message by the contracts' text. */
export function profilePublishMessage(text: string): string {
  if (/Required in English for Publish/.test(text)) {
    return "Required in English to publish.";
  }
  return messageFromText(text) ?? GENERIC_FIELD_MESSAGE;
}

export const groupProfileIssues = (issues: readonly ProfileFieldIssue[]) =>
  groupIssuesIn(PROFILE_FIELD_ORDER, issues);

export const profileErrorCount = (errors: ProfileFieldErrors) =>
  errorCountOf(errors);

/** The locale of a localized field id, or `null`. */
export function profileLocaleOf(field: ProfileFieldId): Locale | null {
  const match = /-(en|uk)$/.exec(field);
  return match === null ? null : (match[1] as Locale);
}

/**
 * The form after a confirmed Save of `sent`: an input still holding what was
 * sent shows the stored value; an input changed while the Save was in
 * flight keeps the newer edit, which stays unsaved.
 */
export function mergeProfileAfterSave(
  current: ProfileForm,
  sent: ProfileForm,
  stored: ProfileForm,
): ProfileForm {
  const merged = { ...current } as Record<ProfileFieldId, string>;
  for (const id of Object.keys(current) as ProfileFieldId[]) {
    if (current[id] === sent[id]) merged[id] = stored[id];
  }
  return merged;
}

/** Draft copy: an empty value in [Copy my changes]. */
const COPY_EMPTY = "(empty)";

/**
 * [Copy my changes] (UX-H9): every input of `form` that differs from `base`,
 * as plain text labelled by its name, in form order, separated by blank
 * lines. Empty when nothing differs.
 */
export function profileChangedText(
  form: ProfileForm,
  base: ProfileForm,
): string {
  return PROFILE_FIELD_ORDER.filter((id) => form[id] !== base[id])
    .map((id) => {
      const value = isBlank(form[id]) ? COPY_EMPTY : form[id];
      const label = PROFILE_FIELD_NAMES[id];
      return value.includes("\n")
        ? `${label}:\n${value}`
        : `${label}: ${value}`;
    })
    .join("\n\n");
}

/** The Profile's form, for the shared editor flows. */
export const PROFILE_FORM_KIND: FormKind<
  ProfileSave,
  ProfileForm,
  ProfileFieldId
> = {
  toForm: toProfileForm,
  toPayload: toProfilePayload,
  validateForm: validateProfile,
  formsEqual: profileFormsEqual,
  serverIssues: profileServerIssues,
  fieldOfPath: profileFieldOfPath,
  publishSchema: profilePublishSchema,
  publishMessage: profilePublishMessage,
};
