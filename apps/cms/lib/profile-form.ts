// The Profile editor's form model (story 13.1; story 13.3's sections): what
// the inputs hold, how the stored Profile becomes that form and back, the
// browser-side Save validation with the contracts save schema, and how a
// validation issue names its field. The identity is plain text: the name,
// professional title and primary expertise one line per Locale, the
// introduction one text area per Locale with paragraphs separated by a blank
// line (plain paragraphs, never parsed as markup), and the three contacts.
//
// Experience, Skills and Education (story 13.3) are flat keys per entry and
// an ordered id list per collection: `experience` lists the entries' ids and
// `experience.<id>.roleTitle-en` holds one input. An Experience entry's id
// is its stored UUID, created once here and kept through every edit and
// reorder; its NDA flag is `experience.<id>.ndaSensitive`, and the payload
// rebuilds governance from the entries, so a removed entry's flag goes with
// it and a reorder never moves a flag. Skills groups, skills and Education
// entries have no stored id: they get positional ids on load (`g0`, `s1`,
// `e2`) and fresh ones when added, never sent, and two forms compare them by
// content in order.
//
// The featured Projects (story 14.3) are an ordered id list too, under
// `featuredProjects`: the ids are the content, so there is no entry behind
// them, and none is an absent key in the payload, never an empty list.
//
// Lossless, like the Project form (Owner Decision D13 of story 8.3): a unit
// the Owner has not changed (one Locale of a localized field, one contact, the
// CV,
// one unit of an Experience entry, an unchanged Skills or Education list) is
// sent exactly as it was loaded.
import {
  ANONYMIZED_NAME_MESSAGE,
  anonymizedNameKey,
  CV_UNKNOWN_MESSAGE,
  FEATURED_NOT_PUBLISHED_MESSAGE,
  FEATURED_UNKNOWN_MESSAGE,
  LOCALES,
  PROFILE_LIMITS,
  profilePublishSchema,
  profileSaveSchema,
  type EducationEntry,
  type EmployerDisclosure,
  type ExperienceEntry,
  type FieldError,
  type Locale,
  type ProfileSave,
  type RichText,
  type SkillGroup,
} from "@portfolio/contracts";
import {
  errorCountOf,
  groupIssuesIn,
  type FieldErrorsOf,
  type FieldIssueOf,
  type FormKind,
  type IssuePath,
} from "./form-kind";
import {
  contentEqual,
  EMPTY_DOC,
  GENERIC_FIELD_MESSAGE,
  messageFromText,
  richTextIsBlank,
  richTextPlain,
  type YearMonth,
} from "./project-form";

export const PROFILE_LOCALIZED_FIELDS = [
  "name",
  "professionalTitle",
  "primaryExpertise",
  "introduction",
] as const;

export type ProfileLocalizedField = (typeof PROFILE_LOCALIZED_FIELDS)[number];

export const CONTACT_FIELDS = ["email", "githubUrl", "linkedinUrl"] as const;

export type ContactField = (typeof CONTACT_FIELDS)[number];

export type ProfileLocalizedKey = `${ProfileLocalizedField}-${Locale}`;

/** One input's value: text, a rich-text doc, a month, a flag or an id list. */
export type ProfileFormValue =
  string | boolean | RichText | YearMonth | null | readonly string[];

/**
 * Every input's value; the keys are also the inputs' field ids. The identity
 * keys are fixed (`name-en`, `email`); the sections' keys are per entry
 * (`experience.<id>.summary-uk`), with an ordered id list per collection.
 */
export type ProfileForm = Readonly<Record<string, ProfileFormValue>>;

export type ProfileFieldId = string;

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

// ------------------------------------------------------------- the sections

/** The collections, each an ordered id list under its own key. */
export const COLLECTIONS = ["experience", "skills", "education"] as const;

export type Collection = (typeof COLLECTIONS)[number];

/** The localized text units of an Experience entry. */
export const EXPERIENCE_TEXT_FIELDS = [
  "roleTitle",
  "employerDescriptor",
] as const;

export const PERIOD_UNITS = [
  "periodStart",
  "periodOngoing",
  "periodEnd",
] as const;

/** `experience.<id>.<unit>`, `skills.<id>.<unit>`, `education.<id>.<unit>`. */
export const entryKey = (collection: Collection, id: string, unit: string) =>
  `${collection}.${id}.${unit}`;

/** A skill's key prefix inside its group: `skills.<group>.skill.<skill>`. */
export const skillKey = (group: string, skill: string, locale: Locale) =>
  `skills.${group}.skill.${skill}-${locale}`;

/** The ordered skill ids of a group: `skills.<group>.skills`. */
export const skillOrderKey = (group: string) => `skills.${group}.skills`;

/** The CV's hash (story 20.3), `""` without one, and the body key it is. */
export const CV = "cv";

/** The featured Projects' id list, and the body key it is. */
export const FEATURED = "featuredProjects";

/**
 * One featured Project's row, as a field: errors go to it. The `p` keeps a
 * Project's id apart from a position (`featuredProjects.0`, an issue's path).
 */
export const featuredKey = (id: string) => `${FEATURED}.p${id}`;

/** An id list of the form (`experience`, `skills.<g>.skills`), or none. */
export function idsOf(form: ProfileForm, listKey: string): readonly string[] {
  const value = form[listKey];
  return Array.isArray(value) ? (value as readonly string[]) : [];
}

/** A text input's value (`""` when absent). */
export const textOf = (form: ProfileForm, id: string) => {
  const value = form[id];
  return typeof value === "string" ? value : "";
};

/** A rich-text input's value (an empty doc when absent). */
export const docOf = (form: ProfileForm, id: string): RichText => {
  const value = form[id];
  return typeof value === "object" && value !== null && "type" in value
    ? (value as RichText)
    : EMPTY_DOC;
};

/** A month input's value. */
export const monthOf = (form: ProfileForm, id: string): YearMonth | null => {
  const value = form[id];
  return typeof value === "object" && value !== null && "year" in value
    ? (value as YearMonth)
    : null;
};

/** A checkbox's value. */
export const flagOf = (form: ProfileForm, id: string) => form[id] === true;

let fresh = 0;
/** A new form-local id for a Skills group, skill or Education entry. */
export function localId(): string {
  fresh += 1;
  return `n${fresh}`;
}

/** A new Experience entry's id: a UUID, kept from now on. */
export const newEntryId = () => crypto.randomUUID();

/** A period's three inputs under `prefix` (`experience.<id>`). */
function periodValues(
  prefix: string,
  period: ExperienceEntry["period"],
): Record<string, ProfileFormValue> {
  return {
    [`${prefix}.periodStart`]: period ? period.start : null,
    [`${prefix}.periodOngoing`]:
      period !== undefined && period.end === undefined,
    [`${prefix}.periodEnd`]: period?.end ?? null,
  };
}

function experienceValues(
  entry: ExperienceEntry,
  flag: boolean,
): Record<string, ProfileFormValue> {
  const at = (unit: string) => entryKey("experience", entry.id, unit);
  const values: Record<string, ProfileFormValue> = {
    [at("employerDisclosure")]: entry.employerDisclosure ?? "",
    [at("employerName")]: entry.employerName ?? "",
    [at("ndaSensitive")]: flag,
    ...periodValues(`experience.${entry.id}`, entry.period),
  };
  for (const locale of LOCALES) {
    values[at(`roleTitle-${locale}`)] = entry.roleTitle?.[locale] ?? "";
    values[at(`employerDescriptor-${locale}`)] =
      entry.employerDescriptor?.[locale] ?? "";
    values[at(`summary-${locale}`)] = entry.summary?.[locale] ?? EMPTY_DOC;
  }
  return values;
}

/** The inputs of a new, empty Experience entry. */
export function emptyExperience(id: string): Record<string, ProfileFormValue> {
  return experienceValues({ id }, false);
}

function groupValues(
  group: SkillGroup,
  id: string,
  skillIds: readonly string[],
): Record<string, ProfileFormValue> {
  const values: Record<string, ProfileFormValue> = {
    [skillOrderKey(id)]: skillIds,
  };
  for (const locale of LOCALES) {
    values[entryKey("skills", id, `name-${locale}`)] =
      group.name?.[locale] ?? "";
  }
  group.skills.forEach((skill, index) => {
    for (const locale of LOCALES) {
      values[skillKey(id, skillIds[index]!, locale)] = skill[locale] ?? "";
    }
  });
  return values;
}

/** The inputs of a new, empty Skills group. */
export const emptyGroup = (id: string) => groupValues({ skills: [] }, id, []);

/** The inputs of a new, empty skill. */
export const emptySkill = (group: string, skill: string) =>
  Object.fromEntries(
    LOCALES.map((locale) => [skillKey(group, skill, locale), ""]),
  );

function educationValues(
  entry: EducationEntry,
  id: string,
): Record<string, ProfileFormValue> {
  const at = (unit: string) => entryKey("education", id, unit);
  const values = periodValues(`education.${id}`, entry.period);
  for (const locale of LOCALES) {
    values[at(`institution-${locale}`)] = entry.institution?.[locale] ?? "";
    values[at(`qualification-${locale}`)] = entry.qualification?.[locale] ?? "";
  }
  return values;
}

/** The inputs of a new, empty Education entry. */
export const emptyEducation = (id: string) => educationValues({}, id);

/** Every key of one entry (its inputs and, for a group, its skills). */
export function entryKeys(
  form: ProfileForm,
  collection: Collection,
  id: string,
): string[] {
  const prefix = `${collection}.${id}.`;
  return Object.keys(form).filter((each) => each.startsWith(prefix));
}

/** The form showing the stored Profile. */
export function toProfileForm(content: ProfileSave): ProfileForm {
  const { body, governance } = content;
  const values: Record<string, ProfileFormValue> = {};
  for (const locale of LOCALES) {
    values[key("name", locale)] = body.name?.[locale] ?? "";
    values[key("professionalTitle", locale)] =
      body.professionalTitle?.[locale] ?? "";
    values[key("primaryExpertise", locale)] =
      body.primaryExpertise?.[locale] ?? "";
    const paragraphs = body.introduction?.[locale];
    values[key("introduction", locale)] =
      paragraphs === undefined ? "" : paragraphsText(paragraphs);
  }
  for (const field of CONTACT_FIELDS) values[field] = body[field] ?? "";
  values[CV] = body.cv?.sha256 ?? "";
  values[FEATURED] = body.featuredProjects ?? [];
  const flags = governance.experience ?? {};
  const experience = body.experience ?? [];
  values.experience = experience.map((entry) => entry.id);
  for (const entry of experience) {
    Object.assign(
      values,
      experienceValues(entry, flags[entry.id]?.ndaSensitive === true),
    );
  }
  const groups = body.skills ?? [];
  values.skills = groups.map((_, index) => `g${index}`);
  groups.forEach((group, index) => {
    Object.assign(
      values,
      groupValues(
        group,
        `g${index}`,
        group.skills.map((_, at) => `s${at}`),
      ),
    );
  });
  const education = body.education ?? [];
  values.education = education.map((_, index) => `e${index}`);
  education.forEach((entry, index) => {
    Object.assign(values, educationValues(entry, `e${index}`));
  });
  return values;
}

// -------------------------------------------------------------- comparison

/** The identity inputs, compared and copied key by key. */
const IDENTITY_KEYS: readonly string[] = [
  ...PROFILE_LOCALIZED_FIELDS.flatMap((field) =>
    LOCALES.map((locale) => key(field, locale)),
  ),
  ...CONTACT_FIELDS,
  CV,
];

/** An Experience entry's Employer Disclosure input is Named. */
const isNamed = (form: ProfileForm, id: string) =>
  textOf(form, entryKey("experience", id, "employerDisclosure")) === "named";

/**
 * A Named entry's descriptor input (`experience.<id>.employerDescriptor-en`):
 * inactive while Named, so it is never sent, never compared and never blocks
 * Save; the form keeps it for the session, in case the Owner switches back
 * to Anonymized.
 */
function namedDescriptorKey(form: ProfileForm, key: string): boolean {
  const match = /^experience\.([^.]+)\.employerDescriptor-(?:en|uk)$/u.exec(
    key,
  );
  return match !== null && isNamed(form, match[1]!);
}

/** A period's three inputs as compared: an end kept while Ongoing is not. */
function periodCompared(form: ProfileForm, prefix: string) {
  const ongoing = flagOf(form, `${prefix}.periodOngoing`);
  return {
    start: monthOf(form, `${prefix}.periodStart`),
    ongoing,
    end: ongoing ? null : monthOf(form, `${prefix}.periodEnd`),
  };
}

/**
 * One collection as compared: its entries' inputs in order, without the
 * form-local ids of Skills and Education (an Experience entry's id is
 * content).
 */
export function collectionContent(
  form: ProfileForm,
  collection: Collection,
): unknown {
  return idsOf(form, collection).map((id) => {
    const prefix = `${collection}.${id}`;
    const at = (unit: string) => `${prefix}.${unit}`;
    if (collection === "skills") {
      return {
        name: LOCALES.map((locale) => textOf(form, at(`name-${locale}`))),
        skills: idsOf(form, skillOrderKey(id)).map((skill) =>
          LOCALES.map((locale) => textOf(form, skillKey(id, skill, locale))),
        ),
      };
    }
    const units = Object.fromEntries(
      entryKeys(form, collection, id)
        .filter((each) => !/\.period(Start|Ongoing|End)$/u.test(each))
        .filter(
          (each) =>
            !(collection === "experience" && namedDescriptorKey(form, each)),
        )
        .map((each) => [each.slice(prefix.length + 1), form[each]]),
    );
    return {
      ...(collection === "experience" ? { id } : {}),
      units,
      period: periodCompared(form, prefix),
    };
  });
}

/** Two forms feature the same Projects in the same order. */
const featuredEqual = (a: ProfileForm, b: ProfileForm) =>
  contentEqual(idsOf(a, FEATURED), idsOf(b, FEATURED));

export function profileFormsEqual(a: ProfileForm, b: ProfileForm): boolean {
  return (
    IDENTITY_KEYS.every((id) => a[id] === b[id]) &&
    featuredEqual(a, b) &&
    COLLECTIONS.every((collection) =>
      contentEqual(
        collectionContent(a, collection),
        collectionContent(b, collection),
      ),
    )
  );
}

// ----------------------------------------------------------------- payload

/** Drops `undefined` members, so absent values are absent keys. */
function defined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, member]) => member !== undefined),
  ) as T;
}

/** The value one edited text input stands for; blank is no value. */
const textValue = (text: string) => (isBlank(text) ? undefined : text.trim());

/** The value one edited rich-text input stands for; blank is no value. */
const docValue = (doc: RichText) => (richTextIsBlank(doc) ? undefined : doc);

/** The value one edited identity input stands for; blank is no value. */
function localizedValue(field: ProfileLocalizedField, text: string) {
  if (field === "introduction") {
    const paragraphs = textParagraphs(text);
    return paragraphs.length === 0 ? undefined : paragraphs;
  }
  return textValue(text);
}

/** A localized map; one that was stored stays a map, a new one needs values. */
function localizedMap(
  stored: boolean,
  value: (locale: Locale) => unknown,
): Partial<Record<Locale, never>> | undefined {
  const map = defined(
    Object.fromEntries(LOCALES.map((locale) => [locale, value(locale)])),
  );
  return stored || Object.keys(map).length > 0 ? (map as never) : undefined;
}

/** The period three inputs describe; `undefined` when nothing is entered. */
function periodOf(form: ProfileForm, prefix: string): unknown {
  const start = monthOf(form, `${prefix}.periodStart`);
  const end = monthOf(form, `${prefix}.periodEnd`);
  const ongoing = flagOf(form, `${prefix}.periodOngoing`);
  if (start === null && end === null && !ongoing) return undefined;
  return defined({
    start: start ?? undefined,
    end: ongoing ? undefined : (end ?? undefined),
  });
}

interface Loaded {
  readonly content: ProfileSave;
  readonly form: ProfileForm;
}

/** One Experience entry: changed units from the form, the others as stored. */
function experienceEntryOf(
  form: ProfileForm,
  loaded: Loaded,
  id: string,
): ExperienceEntry {
  const stored = loaded.content.body.experience?.find((each) => each.id === id);
  const at = (unit: string) => entryKey("experience", id, unit);
  const same = (...units: string[]) =>
    stored !== undefined &&
    units.every((unit) => contentEqual(form[at(unit)], loaded.form[at(unit)]));
  const textMap = (field: "roleTitle" | "employerDescriptor") =>
    localizedMap(stored?.[field] !== undefined, (locale) =>
      same(`${field}-${locale}`)
        ? stored?.[field]?.[locale]
        : textValue(textOf(form, at(`${field}-${locale}`))),
    );
  const disclosure = textOf(form, at("employerDisclosure"));
  return defined({
    id,
    roleTitle: textMap("roleTitle"),
    period: same(...PERIOD_UNITS)
      ? stored?.period
      : (periodOf(form, `experience.${id}`) as ExperienceEntry["period"]),
    summary: localizedMap(stored?.summary !== undefined, (locale) =>
      same(`summary-${locale}`)
        ? stored?.summary?.[locale]
        : docValue(docOf(form, at(`summary-${locale}`))),
    ),
    employerDisclosure: same("employerDisclosure")
      ? stored?.employerDisclosure
      : disclosure === ""
        ? undefined
        : (disclosure as EmployerDisclosure),
    employerName: same("employerName")
      ? stored?.employerName
      : textValue(textOf(form, at("employerName"))),
    // Inactive while Named: never sent, so it cannot block Save.
    employerDescriptor: isNamed(form, id)
      ? undefined
      : textMap("employerDescriptor"),
  }) as ExperienceEntry;
}

function skillsOf(form: ProfileForm): SkillGroup[] {
  return idsOf(form, "skills").map(
    (group) =>
      defined({
        name: localizedMap(false, (locale) =>
          textValue(textOf(form, entryKey("skills", group, `name-${locale}`))),
        ),
        skills: idsOf(form, skillOrderKey(group)).map(
          (skill) =>
            defined(
              Object.fromEntries(
                LOCALES.map((locale) => [
                  locale,
                  textValue(textOf(form, skillKey(group, skill, locale))),
                ]),
              ),
            ) as SkillGroup["skills"][number],
        ),
      }) as SkillGroup,
  );
}

function educationOf(form: ProfileForm): EducationEntry[] {
  return idsOf(form, "education").map((id) => {
    const at = (unit: string) => entryKey("education", id, unit);
    return defined({
      institution: localizedMap(false, (locale) =>
        textValue(textOf(form, at(`institution-${locale}`))),
      ),
      qualification: localizedMap(false, (locale) =>
        textValue(textOf(form, at(`qualification-${locale}`))),
      ),
      period: periodOf(form, `education.${id}`),
    }) as EducationEntry;
  });
}

/** A list key: an empty list is sent only when one was stored. */
const listValue = <T>(items: T[], stored: unknown) =>
  items.length === 0 && stored === undefined ? undefined : items;

/**
 * The Save request body: each unit the Owner changed is converted from its
 * input, each unit unchanged since `loaded` was confirmed is sent exactly as
 * stored. Governance is rebuilt from the entries: one `{ ndaSensitive }` per
 * Experience entry, keyed by its id (none: `{}`). Not validated here
 * (`validateProfile`).
 */
export function toProfilePayload(
  form: ProfileForm,
  loaded: Loaded,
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
          : localizedValue(field, textOf(form, id));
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
        : isBlank(textOf(form, field))
          ? undefined
          : textOf(form, field).trim();
  }
  const cv = textOf(form, CV);
  next.cv =
    cv === loaded.form[CV] ? body.cv : cv === "" ? undefined : { sha256: cv };
  // Not `listValue`: an empty selection is an absent key, also after one was
  // stored.
  const featured = idsOf(form, FEATURED);
  next.featuredProjects = featuredEqual(form, loaded.form)
    ? body.featuredProjects
    : featured.length === 0
      ? undefined
      : [...featured];
  const ids = idsOf(form, "experience");
  next.experience = listValue(
    ids.map((id) => experienceEntryOf(form, loaded, id)),
    body.experience,
  );
  next.skills = contentEqual(
    collectionContent(form, "skills"),
    collectionContent(loaded.form, "skills"),
  )
    ? body.skills
    : listValue(skillsOf(form), body.skills);
  next.education = contentEqual(
    collectionContent(form, "education"),
    collectionContent(loaded.form, "education"),
  )
    ? body.education
    : listValue(educationOf(form), body.education);
  const flags = Object.fromEntries(
    ids.map((id) => [
      id,
      {
        ndaSensitive: flagOf(form, entryKey("experience", id, "ndaSensitive")),
      },
    ]),
  );
  return {
    body: defined(next) as ProfileSave["body"],
    governance: ids.length === 0 ? {} : { experience: flags },
  };
}

// ----------------------------------------------------------- field mapping

const asLocale = (segment: unknown): Locale =>
  (LOCALES as readonly unknown[]).includes(segment)
    ? (segment as Locale)
    : "en";

const isIndex = (segment: unknown): segment is number =>
  typeof segment === "number" && Number.isSafeInteger(segment) && segment >= 0;

/** The period input a path below `period` names. */
const periodUnit = (rest: readonly unknown[]) =>
  rest[0] === "end" ? "periodEnd" : "periodStart";

/**
 * The field a body path (from the request body's root) belongs to. A path
 * into a collection names its entry by position (`experience.2.summary-uk`):
 * `resolveProfileField` turns that into the entry's key in a form. The
 * governance path of an Experience flag names the entry by its id.
 */
export function profileFieldOfPath(path: IssuePath): ProfileFieldId | null {
  const [group, name, ...rest] = path;
  if (group === "governance") {
    if (name === "experience" && typeof rest[0] === "string") {
      return entryKey("experience", rest[0], "ndaSensitive");
    }
    return null;
  }
  if (group !== "body") return null;
  if ((PROFILE_LOCALIZED_FIELDS as readonly unknown[]).includes(name)) {
    return key(name as ProfileLocalizedField, asLocale(rest[0]));
  }
  if ((CONTACT_FIELDS as readonly unknown[]).includes(name)) {
    return name as ContactField;
  }
  if (name === CV) return CV;
  if (name === FEATURED) {
    return isIndex(rest[0]) ? `${FEATURED}.${rest[0]}` : FEATURED;
  }
  if (!(COLLECTIONS as readonly unknown[]).includes(name)) return null;
  const collection = name as Collection;
  const [index, unit, ...below] = rest;
  if (!isIndex(index)) return collection;
  const at = (each: string) => entryKey(collection, String(index), each);
  if (collection === "experience") {
    if (
      unit === "roleTitle" ||
      unit === "summary" ||
      unit === "employerDescriptor"
    ) {
      return at(`${unit}-${asLocale(below[0])}`);
    }
    if (unit === "employerDisclosure" || unit === "employerName")
      return at(unit);
    if (unit === "period") return at(periodUnit(below));
    return at("roleTitle-en");
  }
  if (collection === "skills") {
    if (unit === "skills") {
      const [skill, locale] = below;
      if (!isIndex(skill)) return at("skills");
      return `skills.${index}.skill.${skill}-${asLocale(locale)}`;
    }
    return at(`name-${asLocale(below[0])}`);
  }
  if (unit === "qualification")
    return at(`qualification-${asLocale(below[0])}`);
  if (unit === "period") return at(periodUnit(below));
  return at(`institution-${asLocale(below[0])}`);
}

/**
 * A field id with positions (`profileFieldOfPath`) as the key of the entry
 * at that position in `form`, or `null` when the form has no such input
 * (the issue is then shown for the whole form).
 */
export function resolveProfileField(
  field: ProfileFieldId,
  form: ProfileForm,
): ProfileFieldId | null {
  const row = /^featuredProjects\.(\d+)$/u.exec(field);
  if (row !== null) {
    const id = idsOf(form, FEATURED)[Number(row[1])];
    return id === undefined ? null : featuredKey(id);
  }
  // A row's own field, which the form's order drops once the row is gone.
  if (field.startsWith(`${FEATURED}.p`)) return field;
  const position = /^(experience|skills|education)\.(\d+)\.(.+)$/u.exec(field);
  let resolved = field;
  if (position !== null) {
    const collection = position[1] as Collection;
    const id = idsOf(form, collection)[Number(position[2])];
    if (id === undefined) return null;
    resolved = `${collection}.${id}.${position[3]}`;
    const skill = /^skills\.([^.]+)\.skill\.(\d+)(-(?:en|uk))$/u.exec(resolved);
    if (skill !== null) {
      const skillId = idsOf(form, skillOrderKey(skill[1]!))[Number(skill[2])];
      if (skillId === undefined) return null;
      resolved = `skills.${skill[1]}.skill.${skillId}${skill[3]}`;
    }
  }
  return resolved in form ? resolved : null;
}

// ------------------------------------------------------------------ names

const LOCALE_NAMES: Readonly<Record<Locale, string>> = {
  en: "English",
  uk: "Ukrainian",
};

/** Draft copy: the identity inputs' names in the error summary. */
const IDENTITY_NAMES: Readonly<Record<string, string>> = {
  "name-en": "Name, English",
  "name-uk": "Name, Ukrainian",
  "professionalTitle-en": "Professional title, English",
  "professionalTitle-uk": "Professional title, Ukrainian",
  "primaryExpertise-en": "Primary expertise, English",
  "primaryExpertise-uk": "Primary expertise, Ukrainian",
  "introduction-en": "Introduction, English",
  "introduction-uk": "Introduction, Ukrainian",
  email: "Email",
  githubUrl: "GitHub",
  linkedinUrl: "LinkedIn",
  cv: "CV",
};

/** Kept for the identity fields' order and names (story 13.1). */
export const PROFILE_FIELD_NAMES: Readonly<Record<string, string>> =
  IDENTITY_NAMES;

/** Draft copy: the units' names, without the Locale. */
const UNIT_NAMES: Readonly<Record<string, string>> = {
  roleTitle: "Role title",
  summary: "Summary",
  employerDisclosure: "Employer disclosure",
  employerName: "Employer name",
  employerDescriptor: "Neutral descriptor",
  ndaSensitive: "NDA-sensitive content",
  periodStart: "Start date",
  periodEnd: "End date",
  name: "Group name",
  skills: "Skills",
  institution: "Institution",
  qualification: "Qualification",
};

/** Draft copy: the sections' and entries' names. */
const SECTION_NAMES: Readonly<Record<Collection, string>> = {
  experience: "Experience",
  skills: "Skills group",
  education: "Education",
};

/** Draft copy: an entry's name, by its English title when it has one. */
export function profileEntryName(
  form: ProfileForm,
  collection: Collection,
  id: string,
  options: { readonly withoutAnonymizedNames?: boolean } = {},
): string {
  const position = idsOf(form, collection).indexOf(id) + 1;
  const title = textOf(
    form,
    entryKey(
      collection,
      id,
      collection === "experience"
        ? "roleTitle-en"
        : collection === "skills"
          ? "name-en"
          : "institution-en",
    ),
  ).trim();
  const label = `${SECTION_NAMES[collection]} ${position}`;
  if (title === "") return label;
  if (options.withoutAnonymizedNames === true) {
    const key = anonymizedNameKey(title);
    if (anonymizedNamesOf(form).some((name) => key.includes(name))) {
      return label;
    }
  }
  return `${label} (${title})`;
}

/** The entry a field belongs to (`experience.<id>.…`), or `null`. */
export function entryOfField(
  field: string,
): { readonly collection: Collection; readonly id: string } | null {
  const match = /^(experience|skills|education)\.([^.]+)\./u.exec(field);
  return match === null
    ? null
    : { collection: match[1] as Collection, id: match[2]! };
}

/** Draft copy: a card's title while its entry has none. */
export const UNTITLED_ENTRY: Readonly<Record<Collection, string>> = {
  experience: "Untitled role",
  skills: "Untitled group",
  education: "Untitled institution",
};

/** The text of a localized unit: English, else Ukrainian, else `""`. */
function eitherLocale(form: ProfileForm, prefix: string): string {
  for (const locale of LOCALES) {
    const text = textOf(form, `${prefix}-${locale}`).trim();
    if (text !== "") return text;
  }
  return "";
}

/**
 * Draft copy: a collapsed card's title, the entry's role title, group name
 * or institution (English, else Ukrainian), or a label saying it has none.
 */
export function profileEntryTitle(
  form: ProfileForm,
  collection: Collection,
  id: string,
): string {
  const unit =
    collection === "experience"
      ? "roleTitle"
      : collection === "skills"
        ? "name"
        : "institution";
  return (
    eitherLocale(form, entryKey(collection, id, unit)) ||
    UNTITLED_ENTRY[collection]
  );
}

const SHORT_MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
});
const shortMonth = (value: YearMonth) =>
  `${SHORT_MONTH.format(new Date(Date.UTC(2000, value.month - 1, 1)))} ${value.year}`;

/** Draft copy: a period as a card shows it ("Mar 2021 – Ongoing"), or `""`. */
export function periodSummary(form: ProfileForm, prefix: string): string {
  const { start, ongoing, end } = periodCompared(form, prefix);
  if (start === null && end === null && !ongoing) return "";
  const from = start === null ? "No start date" : shortMonth(start);
  const to = ongoing ? "Ongoing" : end === null ? null : shortMonth(end);
  return to === null ? from : `${from} – ${to}`;
}

/**
 * Draft copy: a collapsed card's summary line. Experience: the employer as
 * the public site names it (the name while Named, the neutral descriptor
 * while Anonymized) and the period; a Skills group: its number of skills;
 * Education: the qualification and the period. Missing parts are named.
 */
export function profileEntrySummary(
  form: ProfileForm,
  collection: Collection,
  id: string,
): string {
  const at = (unit: string) => entryKey(collection, id, unit);
  const period = periodSummary(form, `${collection}.${id}`) || "No dates";
  if (collection === "skills") {
    const count = idsOf(form, skillOrderKey(id)).length;
    return count === 0
      ? "No skills"
      : `${count} skill${count === 1 ? "" : "s"}`;
  }
  if (collection === "education") {
    return [
      eitherLocale(form, at("qualification")) || "No qualification",
      period,
    ].join(" · ");
  }
  const employer =
    textOf(form, at("employerDisclosure")) === "anonymized"
      ? eitherLocale(form, at("employerDescriptor")) || "No neutral descriptor"
      : textOf(form, at("employerName")).trim() || "No employer";
  return [employer, period].join(" · ");
}

/**
 * The form's Anonymized employer names, as D5 compares them
 * (`anonymizedNameKey`): an entry title holding one is never shown in the
 * error summary.
 */
function anonymizedNamesOf(form: ProfileForm): string[] {
  return idsOf(form, "experience")
    .filter(
      (id) =>
        textOf(form, entryKey("experience", id, "employerDisclosure")) ===
        "anonymized",
    )
    .map((id) =>
      anonymizedNameKey(
        textOf(form, entryKey("experience", id, "employerName")),
      ).trim(),
    )
    .filter((name) => name !== "");
}

/**
 * Draft copy: an input's name in the error summary, its entry named by
 * position and English title, or by position alone when that title holds an
 * Anonymized employer name (D5: the summary never shows one).
 */
export function profileFieldName(
  field: ProfileFieldId,
  form: ProfileForm,
): string {
  const identity = IDENTITY_NAMES[field];
  if (identity !== undefined) return identity;
  if (field === FEATURED) return "Featured projects";
  if (field.startsWith(`${FEATURED}.p`)) {
    const id = field.slice(featuredKey("").length);
    return `Featured project ${idsOf(form, FEATURED).indexOf(id) + 1}`;
  }
  if (field === "experience") return "Experience";
  if (field === "skills") return "Skills";
  if (field === "education") return "Education";
  const match = /^(experience|skills|education)\.([^.]+)\.(.+)$/u.exec(field);
  if (match === null) return field;
  const collection = match[1] as Collection;
  const entry = profileEntryName(form, collection, match[2]!, {
    withoutAnonymizedNames: true,
  });
  const unit = match[3]!;
  const skill = /^skill\.([^.]+)-(en|uk)$/u.exec(unit);
  if (skill !== null) {
    const position =
      idsOf(form, skillOrderKey(match[2]!)).indexOf(skill[1]!) + 1;
    return `${entry}: Skill ${position}, ${LOCALE_NAMES[skill[2] as Locale]}`;
  }
  const localized = /^([A-Za-z]+)-(en|uk)$/u.exec(unit);
  if (localized !== null) {
    return `${entry}: ${UNIT_NAMES[localized[1]!] ?? localized[1]}, ${LOCALE_NAMES[localized[2] as Locale]}`;
  }
  return `${entry}: ${UNIT_NAMES[unit] ?? unit}`;
}

/** Every field of `form` in the editor's order. */
export function profileFieldOrder(form: ProfileForm): ProfileFieldId[] {
  const order = [
    ...IDENTITY_KEYS,
    FEATURED,
    ...idsOf(form, FEATURED).map(featuredKey),
  ];
  for (const collection of COLLECTIONS) {
    order.push(collection);
    for (const id of idsOf(form, collection)) {
      const at = (unit: string) => entryKey(collection, id, unit);
      const localized = (unit: string) =>
        LOCALES.map((locale) => at(`${unit}-${locale}`));
      if (collection === "experience") {
        // As ExperienceFields renders them.
        order.push(
          ...localized("roleTitle"),
          ...PERIOD_UNITS.map(at),
          at("employerDisclosure"),
          at("employerName"),
          ...localized("employerDescriptor"),
          ...localized("summary"),
          at("ndaSensitive"),
        );
      } else if (collection === "education") {
        order.push(
          ...localized("institution"),
          ...localized("qualification"),
          ...PERIOD_UNITS.map(at),
        );
      } else {
        order.push(...localized("name"));
        for (const skill of idsOf(form, skillOrderKey(id))) {
          order.push(...LOCALES.map((locale) => skillKey(id, skill, locale)));
        }
        order.push(skillOrderKey(id));
      }
    }
  }
  return order;
}

// -------------------------------------------------------------- validation

export type ProfileFieldIssue = FieldIssueOf<ProfileFieldId>;
export type ProfileFieldErrors = FieldErrorsOf<ProfileFieldId>;

/** Draft copy: the D5 refusal, on the field; it never names the employer. */
export const ANONYMIZED_NAME_FIELD_MESSAGE =
  "Contains the employer name of an Anonymized entry. Remove it to publish.";

/** Draft copy: a featured Project the API does not know. */
export const FEATURED_UNKNOWN_FIELD_MESSAGE =
  "This project no longer exists. Remove it.";

/** Draft copy: a featured Project without a published version. */
export const FEATURED_NOT_PUBLISHED_FIELD_MESSAGE =
  "Publish this project or remove it.";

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
  if (field !== null && /\.period(Start|End)$/u.test(field)) {
    return "Choose a month and year from the list.";
  }
  // The contracts' own words say what to do.
  if (issue.message === CV_UNKNOWN_MESSAGE) return CV_UNKNOWN_MESSAGE;
  if (issue.message === FEATURED_UNKNOWN_MESSAGE) {
    return FEATURED_UNKNOWN_FIELD_MESSAGE;
  }
  if (issue.code === "too_big" && typeof issue.maximum === "number") {
    if (field === FEATURED) return `Feature at most ${issue.maximum} projects.`;
    if (field === "experience")
      return `Add at most ${issue.maximum} Experience entries.`;
    if (field === "skills")
      return `Add at most ${issue.maximum} Skills groups.`;
    if (field === "education")
      return `Add at most ${issue.maximum} Education entries.`;
    if (field?.endsWith(".skills") === true) {
      return `List at most ${issue.maximum} skills in a group.`;
    }
  }
  if (/visible text/.test(issue.message)) return "Enter visible text.";
  if (/leading or trailing whitespace/.test(issue.message)) {
    return "Remove the spaces at the start or end.";
  }
  return messageFromText(issue.message) ?? GENERIC_FIELD_MESSAGE;
}

/**
 * The issues that block a Save, browser-side: the contracts save schema on
 * the request body, each on its entry's input. Missing required fields never
 * block a Save.
 */
export function validateProfile(
  form: ProfileForm,
  payload: ProfileSave,
): ProfileFieldIssue[] {
  const parsed = profileSaveSchema.safeParse(payload);
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => {
    const path = issue.path.filter(
      (segment): segment is string | number => typeof segment !== "symbol",
    );
    const mapped = profileFieldOfPath(path);
    const field = mapped === null ? null : resolveProfileField(mapped, form);
    return {
      field,
      message: profileMessage(field ?? mapped, {
        code: issue.code,
        message: issue.message,
        maximum: "maximum" in issue ? issue.maximum : undefined,
      }),
    };
  });
}

/** A 422's field errors as issues (their positions resolved when grouped). */
export function profileServerIssues(
  errors: readonly FieldError[],
): ProfileFieldIssue[] {
  if (errors.length === 0) {
    return [{ field: null, message: GENERIC_FIELD_MESSAGE }];
  }
  return errors.map((error) => {
    const field = profileFieldOfPath(error.path);
    return {
      field,
      message:
        error.message === ANONYMIZED_NAME_MESSAGE
          ? ANONYMIZED_NAME_FIELD_MESSAGE
          : profileMessage(field, error),
    };
  });
}

/** Draft copy: a publish-tier message by the contracts' text. */
export function profilePublishMessage(text: string): string {
  if (/Required in English for Publish/.test(text)) {
    return "Required in English to publish.";
  }
  if (text === ANONYMIZED_NAME_MESSAGE) return ANONYMIZED_NAME_FIELD_MESSAGE;
  if (text === FEATURED_NOT_PUBLISHED_MESSAGE) {
    return FEATURED_NOT_PUBLISHED_FIELD_MESSAGE;
  }
  if (/A period is required for Publish/.test(text)) {
    return "Choose the start month and year to publish.";
  }
  if (/must not end before it starts/.test(text)) {
    return "The end date is before the start date.";
  }
  if (/Employer Disclosure is required/.test(text)) {
    return "Choose Named or Anonymized to publish.";
  }
  if (/Named entry needs the employer name/.test(text)) {
    return "Enter the employer's name to publish, or choose Anonymized.";
  }
  if (/at least one skill/.test(text))
    return "Add at least one skill to publish.";
  return messageFromText(text) ?? GENERIC_FIELD_MESSAGE;
}

/**
 * Groups issues by field in the editor's order. With `form`, a field named
 * by position becomes its entry's input there (none: shown for the form).
 */
export function groupProfileIssues(
  issues: readonly ProfileFieldIssue[],
  form?: ProfileForm,
) {
  if (form === undefined) {
    const order = [
      ...IDENTITY_KEYS,
      ...issues.flatMap(({ field }) => (field === null ? [] : [field])),
    ];
    return groupIssuesIn([...new Set(order)], issues);
  }
  const resolved = issues.map(({ field, message }) => ({
    field: field === null ? null : resolveProfileField(field, form),
    message,
  }));
  return groupIssuesIn(profileFieldOrder(form), resolved);
}

export const profileErrorCount = (errors: ProfileFieldErrors) =>
  errorCountOf(errors);

/** The locale of a localized field id, or `null`. */
export function profileLocaleOf(field: ProfileFieldId): Locale | null {
  const match = /-(en|uk)$/.exec(field);
  return match === null ? null : (match[1] as Locale);
}

// ------------------------------------------------------- after a Save

/** One collection's keys and id list (every key under it). */
function collectionKeys(form: ProfileForm, collection: Collection): string[] {
  return Object.keys(form).filter(
    (each) => each === collection || each.startsWith(`${collection}.`),
  );
}

/**
 * The form after a confirmed Save of `sent`: an input still holding what was
 * sent shows the stored value; an input changed while the Save was in
 * flight keeps the newer edit, which stays unsaved. The featured Projects
 * and each collection are taken whole: the stored one when nothing in it changed in flight, else the
 * current one.
 */
export function mergeProfileAfterSave(
  current: ProfileForm,
  sent: ProfileForm,
  stored: ProfileForm,
): ProfileForm {
  const merged = { ...current } as Record<string, ProfileFormValue>;
  for (const id of IDENTITY_KEYS) {
    if (current[id] === sent[id]) merged[id] = stored[id]!;
  }
  if (featuredEqual(current, sent)) merged[FEATURED] = stored[FEATURED]!;
  for (const collection of COLLECTIONS) {
    if (
      !contentEqual(
        collectionContent(current, collection),
        collectionContent(sent, collection),
      )
    ) {
      continue;
    }
    for (const each of collectionKeys(current, collection)) delete merged[each];
    for (const each of collectionKeys(stored, collection)) {
      merged[each] = stored[each]!;
    }
    // A Named entry's descriptor was not sent: keep what the Owner typed.
    if (collection === "experience") {
      for (const each of Object.keys(current)) {
        if (each in merged && namedDescriptorKey(merged, each)) {
          merged[each] = current[each]!;
        }
      }
    }
  }
  return merged;
}

// ---------------------------------------------------------- copy my changes

/** Draft copy: an empty value in [Copy my changes]. */
const COPY_EMPTY = "(empty)";

const LOCALE_TOKENS: Readonly<Record<Locale, string>> = { en: "EN", uk: "УКР" };

const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  timeZone: "UTC",
});
const monthText = (value: YearMonth | null) =>
  value === null
    ? "No date"
    : `${MONTH.format(new Date(Date.UTC(2000, value.month - 1, 1)))} ${value.year}`;

/** One entry: on the label's line, or below it when it has several lines. */
const line = (label: string, value: string) =>
  value.includes("\n") ? `${label}:\n${value}` : `${label}: ${value}`;

/** A collection as plain text, every entry and input labelled. */
function collectionText(form: ProfileForm, collection: Collection): string {
  const ids = idsOf(form, collection);
  if (ids.length === 0) return line(SECTION_NAMES[collection], COPY_EMPTY);
  return ids
    .map((id) => {
      const at = (unit: string) => entryKey(collection, id, unit);
      const lines = [profileEntryName(form, collection, id)];
      const text = (label: string, value: string) =>
        lines.push(line(label, isBlank(value) ? COPY_EMPTY : value));
      const localizedText = (unit: string, label: string) => {
        for (const locale of LOCALES) {
          text(
            `${label} ${LOCALE_TOKENS[locale]}`,
            textOf(form, at(`${unit}-${locale}`)),
          );
        }
      };
      const period = () => {
        const ongoing = flagOf(form, at("periodOngoing"));
        const start = monthOf(form, at("periodStart"));
        const end = monthOf(form, at("periodEnd"));
        text(
          "Period",
          start === null && end === null && !ongoing
            ? ""
            : `${monthText(start)} – ${ongoing ? "Ongoing" : monthText(end)}`,
        );
      };
      if (collection === "experience") {
        localizedText("roleTitle", "Role title");
        period();
        text("Employer disclosure", textOf(form, at("employerDisclosure")));
        text("Employer name", textOf(form, at("employerName")));
        localizedText("employerDescriptor", "Neutral descriptor");
        for (const locale of LOCALES) {
          const doc = docOf(form, at(`summary-${locale}`));
          text(
            `Summary ${LOCALE_TOKENS[locale]}`,
            richTextIsBlank(doc) ? "" : richTextPlain(doc),
          );
        }
        text(
          "NDA-sensitive content",
          flagOf(form, at("ndaSensitive")) ? "Yes" : "No",
        );
      } else if (collection === "skills") {
        localizedText("name", "Group name");
        idsOf(form, skillOrderKey(id)).forEach((skill, index) => {
          text(
            `Skill ${index + 1}`,
            LOCALES.map((locale) => textOf(form, skillKey(id, skill, locale)))
              .map((each) => (isBlank(each) ? COPY_EMPTY : each))
              .join(" / "),
          );
        });
      } else {
        localizedText("institution", "Institution");
        localizedText("qualification", "Qualification");
        period();
      }
      return lines.join("\n");
    })
    .join("\n\n");
}

/**
 * [Copy my changes] (UX-H9): every identity input of `form` that differs
 * from `base`, and every changed section in full, as plain text labelled by
 * its name, in form order, separated by blank lines. A featured Project is
 * named by `projectName` and the CV by `cvName`, since the form holds only an
 * id and a hash. Empty when nothing differs.
 */
export function profileChangedText(
  form: ProfileForm,
  base: ProfileForm,
  projectName: (id: string) => string,
  cvName: (hash: string) => string,
): string {
  const entries = IDENTITY_KEYS.filter((id) => form[id] !== base[id]).map(
    (id) => {
      const text = textOf(form, id);
      const value = isBlank(text)
        ? COPY_EMPTY
        : id === CV
          ? cvName(text)
          : text;
      return line(IDENTITY_NAMES[id]!, value);
    },
  );
  if (!featuredEqual(form, base)) {
    const names = idsOf(form, FEATURED).map(
      (id, index) => `${index + 1}. ${projectName(id)}`,
    );
    entries.push(
      names.length === 0
        ? line("Featured projects", COPY_EMPTY)
        : `Featured projects:\n${names.join("\n")}`,
    );
  }
  for (const collection of COLLECTIONS) {
    if (
      !contentEqual(
        collectionContent(form, collection),
        collectionContent(base, collection),
      )
    ) {
      entries.push(collectionText(form, collection));
    }
  }
  return entries.join("\n\n");
}

/**
 * The inputs whose rules depend on `field` (refinement 2026-12-21): a
 * period's three units on each other (start, end, Ongoing), and an
 * Experience entry's Employer Disclosure on what it makes required (the
 * employer name while Named, the neutral descriptor while Anonymized).
 */
export function profileDependentFields(field: string): readonly string[] {
  const period =
    /^((?:experience|education)\.[^.]+)\.period(?:Start|Ongoing|End)$/u.exec(
      field,
    );
  if (period !== null)
    return PERIOD_UNITS.map((unit) => `${period[1]}.${unit}`);
  const disclosure = /^(experience\.[^.]+)\.employerDisclosure$/u.exec(field);
  if (disclosure !== null) {
    return [
      "employerName",
      ...LOCALES.map((locale) => `employerDescriptor-${locale}`),
    ].map((unit) => `${disclosure[1]}.${unit}`);
  }
  return [];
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
  dependentFields: profileDependentFields,
};

/** The limits the editor's [Add] buttons respect. */
export const SECTION_LIMITS = {
  experience: PROFILE_LIMITS.experienceMaxEntries,
  skills: PROFILE_LIMITS.skillGroupsMaxItems,
  education: PROFILE_LIMITS.educationMaxEntries,
  skillsPerGroup: PROFILE_LIMITS.skillsPerGroupMaxItems,
  featured: PROFILE_LIMITS.featuredProjectsMaxItems,
} as const;

// -------------------------------------------------------- structural edits

/** The form with one more, empty entry at the end of `collection`. */
export function addEntry(
  form: ProfileForm,
  collection: Collection,
  id: string = collection === "experience" ? newEntryId() : localId(),
): ProfileForm {
  const values =
    collection === "experience"
      ? emptyExperience(id)
      : collection === "skills"
        ? emptyGroup(id)
        : emptyEducation(id);
  return {
    ...form,
    ...values,
    [collection]: [...idsOf(form, collection), id],
  };
}

/**
 * The form without the entry `id` of `collection`, every input of it gone:
 * an Experience entry's NDA flag goes with it.
 */
export function removeEntry(
  form: ProfileForm,
  collection: Collection,
  id: string,
): ProfileForm {
  const next = { ...form } as Record<string, ProfileFormValue>;
  for (const each of entryKeys(form, collection, id)) delete next[each];
  next[collection] = idsOf(form, collection).filter((each) => each !== id);
  return next;
}

/** The form featuring one more Project, last. */
export function addFeatured(form: ProfileForm, id: string): ProfileForm {
  const ids = idsOf(form, FEATURED);
  return ids.includes(id) ? form : { ...form, [FEATURED]: [...ids, id] };
}

/** The form without the featured Project `id`. */
export function removeFeatured(form: ProfileForm, id: string): ProfileForm {
  return {
    ...form,
    [FEATURED]: idsOf(form, FEATURED).filter((each) => each !== id),
  };
}

/** The form with the id at `from` of the list `listKey` moved to `to`. */
export function moveEntry(
  form: ProfileForm,
  listKey: string,
  from: number,
  to: number,
): ProfileForm {
  const ids = [...idsOf(form, listKey)];
  if (from === to || to < 0 || to >= ids.length || ids[from] === undefined) {
    return form;
  }
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved!);
  return { ...form, [listKey]: ids };
}

/** The form with one more, empty skill at the end of `group`. */
export function addSkill(
  form: ProfileForm,
  group: string,
  skill: string = localId(),
): ProfileForm {
  return {
    ...form,
    ...emptySkill(group, skill),
    [skillOrderKey(group)]: [...idsOf(form, skillOrderKey(group)), skill],
  };
}

/** The form without the skill `skill` of `group`. */
export function removeSkill(
  form: ProfileForm,
  group: string,
  skill: string,
): ProfileForm {
  const next = { ...form } as Record<string, ProfileFormValue>;
  for (const locale of LOCALES) delete next[skillKey(group, skill, locale)];
  next[skillOrderKey(group)] = idsOf(form, skillOrderKey(group)).filter(
    (each) => each !== skill,
  );
  return next;
}
