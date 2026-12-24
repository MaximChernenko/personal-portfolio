// The Translation Status (story 18.2; FR-17, FR-18; EXPERIENCE.md
// "Localization"): which Tier-1 fields lack Ukrainian, named as the editor
// names its inputs, and which version that is true of. The rule is the
// contracts' (`projectMissingTier1`, `profileMissingTier1`), the one the
// public site's English Fallback follows; nothing here decides it again.
import {
  PROJECT_TIER1_FIELDS,
  profileMissingTier1,
  projectMissingTier1,
  type ContentState,
  type ProfileSave,
  type ProjectListItem,
  type ProjectSave,
  type ProjectTier1Field,
} from "@portfolio/contracts";
import {
  profileFieldName,
  profileFieldOfPath,
  profileFieldOrder,
  resolveProfileField,
  toProfilePayload,
  type ProfileFieldId,
  type ProfileForm,
} from "./profile-form";
import {
  FIELD_NAMES,
  fieldName,
  fieldOfPath,
  fieldOrder,
  resolveField,
  toPayload,
  type FieldId,
  type ProjectForm,
} from "./project-form";

/** One Tier-1 field without Ukrainian: its Ukrainian input and its name. */
export interface TranslationGap<Id extends string = string> {
  readonly field: Id;
  /** The input's name without its Locale, e.g. "Summary". */
  readonly name: string;
}

interface Loaded<C, F> {
  readonly content: C;
  readonly form: F;
}

/** "Summary, Ukrainian" → "Summary": every gap is a Ukrainian input. */
const withoutLocale = (name: string) => name.replace(/, Ukrainian$/u, "");

/** The gaps at `fields`, in the editor's order. */
function gapsIn<Id extends string>(
  order: readonly Id[],
  fields: readonly (Id | null)[],
  nameOf: (field: Id) => string,
): TranslationGap<Id>[] {
  const found = new Set(fields);
  return order
    .filter((field) => found.has(field))
    .map((field) => ({ field, name: withoutLocale(nameOf(field)) }));
}

/**
 * What a Project form lacks in Ukrainian, judged on the content a Save of it
 * would store (`loaded`: the confirmed version it was loaded from).
 */
export function projectGaps(
  form: ProjectForm,
  loaded: Loaded<ProjectSave, ProjectForm>,
): TranslationGap<FieldId>[] {
  const { body } = toPayload(form, loaded);
  return gapsIn(
    fieldOrder(form),
    projectMissingTier1(body, "uk").map((field) =>
      resolveField(fieldOfPath(["body", field, "uk"])!, form),
    ),
    (field) => fieldName(field, form),
  );
}

/**
 * What the Profile form lacks in Ukrainian, as `projectGaps`. An entry whose
 * title holds an Anonymized employer's name is named by its position alone
 * (`profileFieldName`).
 */
export function profileGaps(
  form: ProfileForm,
  loaded: Loaded<ProfileSave, ProfileForm>,
): TranslationGap<ProfileFieldId>[] {
  const { body } = toProfilePayload(form, loaded);
  return gapsIn(
    profileFieldOrder(form),
    profileMissingTier1(body, "uk").map((path) =>
      resolveProfileField(profileFieldOfPath(["body", ...path, "uk"])!, form),
    ),
    (field) => profileFieldName(field, form),
  );
}

/** The gaps' Ukrainian inputs, for the fields' "Ukrainian missing". */
export const gapFields = (
  gaps: readonly TranslationGap[],
): ReadonlySet<string> => new Set(gaps.map(({ field }) => field));

// -------------------------------------------------------------------- copy

/** Owner-approved copy (2026-12-24; D4, D8). */
export const TRANSLATION_COPY = {
  /** The Projects list's column. */
  column: "Ukrainian",
  listComplete: "Complete",
  listMissing: (count: number) => `${count} missing`,
  /** A row with Pending Changes describes them, not the public page. */
  pending: "Pending Changes:",
  /** The editors' summary. */
  title: "Ukrainian translation",
  complete: "complete",
  missing: (count: number) => `${count} field${count === 1 ? "" : "s"} missing`,
} as const;

/** Owner-approved copy (2026-12-24; D1, D7): Publish Review's warning. */
export const FALLBACK_COPY = {
  title: "Ukrainian translation incomplete",
  confirm: "Publish with English fallback",
  warning: {
    project: (count: number) =>
      `${missingIn(count)} This Project's Ukrainian address will show the English content with a notice. It will not be listed as a separate Ukrainian page: the sitemap and the language links (hreflang) leave it out, and it names the English page as its canonical address.`,
    profile: (count: number) =>
      `${missingIn(count)} The Ukrainian Homepage and Profile addresses will show the English content with a notice. They will not be listed as separate Ukrainian pages: the sitemap and the language links (hreflang) leave them out, and they name the English pages as their canonical addresses.`,
  },
  list: "Missing in Ukrainian:",
} as const;

function missingIn(count: number): string {
  return `This version has no Ukrainian in ${count} field${count === 1 ? "" : "s"}.`;
}

/** What the editors' summary is about. */
export interface DescribedVersion {
  readonly contentState: ContentState;
  /** A saved version exists: `false` for a new Project until its first Save. */
  readonly saved: boolean;
  /** The form differs from the saved version. */
  readonly dirty: boolean;
}

/**
 * The name of the version a summary describes (D8). Never "Published" for
 * Pending Changes or unsaved edits: the public page's language is the
 * published version's.
 */
export function describedVersion({
  contentState,
  saved,
  dirty,
}: DescribedVersion): string {
  if (!saved) return "Unsaved draft";
  if (dirty) return "Unsaved edits";
  switch (contentState) {
    case "published":
      return "Published version";
    case "published_with_pending_changes":
      return "Pending Changes";
    case "draft":
    case "unpublished":
      return "Saved version";
  }
}

const LIST_NAMES = Object.fromEntries(
  PROJECT_TIER1_FIELDS.map((field) => [
    field,
    withoutLocale(FIELD_NAMES[`${field}-uk`]),
  ]),
) as Readonly<Record<ProjectTier1Field, string>>;

/** A list row's Ukrainian cell (D4): its status and the missing names. */
export function listTranslation({
  contentState,
  missingUkrainian: missing,
}: Pick<ProjectListItem, "contentState" | "missingUkrainian">): {
  readonly status: string;
  readonly names: string;
} {
  const status =
    missing.length === 0
      ? TRANSLATION_COPY.listComplete
      : TRANSLATION_COPY.listMissing(missing.length);
  return {
    status:
      contentState === "published_with_pending_changes"
        ? `${TRANSLATION_COPY.pending} ${status}`
        : status,
    names: missing.map((field) => LIST_NAMES[field]).join(", "),
  };
}
