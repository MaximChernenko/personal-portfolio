"use client";

// The Profile's Education entries (story 13.3; FR-7, D3): an institution
// and a qualification, both localized and required in English to publish,
// and an optional period. The Owner's order is kept; zero entries are valid.
import { inputId } from "@/components/project-editor/EditorField";
import { LocalizedField } from "@/components/project-editor/LocalizedField";
import editor from "@/components/project-editor/ProjectEditor.module.scss";
import {
  addEntry,
  entryKey,
  idsOf,
  localId,
  moveEntry,
  profileEntryName,
  removeEntry,
  SECTION_LIMITS,
} from "@/lib/profile-form";
import { EntryActions, type SectionProps } from "./EntryActions";
import { PeriodInputs } from "./PeriodInputs";
import styles from "./ProfileSections.module.scss";

/** Draft copy. */
export const EDUCATION_COPY = {
  heading: "Education",
  hint: "Optional. The public site shows Education only when it has entries.",
  empty: "No Education entries yet.",
  add: "Add Education entry",
  full: `The profile holds at most ${SECTION_LIMITS.education} Education entries.`,
  institution: "Institution",
  qualification: "Qualification",
  period: "Optional. Month and year; choose Ongoing if you are still studying.",
} as const;

const TIER1 = "Translate (Tier-1)";
const NOT_TRANSLATED = "Not translated";
const ID_PREFIX = "profile";

export function EducationFields(props: SectionProps) {
  const {
    form,
    errors,
    locales,
    onLocale,
    onValue,
    onRichText,
    onEdit,
    onReveal,
  } = props;
  const ids = idsOf(form, "education");
  const full = ids.length >= SECTION_LIMITS.education;
  const addId = inputId("education", ID_PREFIX);
  const titleId = (id: string) =>
    inputId(entryKey("education", id, "title"), ID_PREFIX);
  const menuId = (id: string) =>
    inputId(entryKey("education", id, "reorder"), ID_PREFIX);

  const localized = (id: string, unit: string, name: string) => {
    const field = entryKey("education", id, unit);
    return (
      <LocalizedField
        field={field}
        idPrefix={ID_PREFIX}
        name={name}
        required
        tier={TIER1}
        locale={locales[field] ?? "en"}
        onLocale={(locale) => onLocale(field, locale)}
        form={form}
        errors={errors}
        onText={onValue}
        onRichText={onRichText}
        onReveal={onReveal}
      />
    );
  };

  return (
    <section
      aria-labelledby="profile-education-heading"
      className={styles.section}
    >
      <h2 id="profile-education-heading" className={styles.sectionHeading}>
        {EDUCATION_COPY.heading}
      </h2>
      <p className={editor.hint}>{EDUCATION_COPY.hint}</p>
      {ids.length === 0 ? (
        <p className={styles.empty}>{EDUCATION_COPY.empty}</p>
      ) : (
        <ol className={styles.entries}>
          {ids.map((id, index) => {
            const name = profileEntryName(form, "education", id);
            return (
              <li key={id} className={styles.entry}>
                <div className={styles.entryHead}>
                  <h3
                    id={titleId(id)}
                    tabIndex={-1}
                    className={styles.entryTitle}
                  >
                    {name}
                  </h3>
                  <EntryActions
                    id={menuId(id)}
                    name={name}
                    index={index}
                    count={ids.length}
                    onMove={(to) =>
                      onEdit(
                        (current) => moveEntry(current, "education", index, to),
                        menuId(id),
                      )
                    }
                    onRemove={() => {
                      const next = ids[index + 1] ?? ids[index - 1];
                      onEdit(
                        (current) => removeEntry(current, "education", id),
                        next === undefined ? addId : titleId(next),
                      );
                    }}
                  />
                </div>
                {localized(id, "institution", EDUCATION_COPY.institution)}
                {localized(id, "qualification", EDUCATION_COPY.qualification)}
                <PeriodInputs
                  prefix={`education.${id}`}
                  idPrefix={ID_PREFIX}
                  required={false}
                  hint={EDUCATION_COPY.period}
                  tier={NOT_TRANSLATED}
                  form={form}
                  errors={errors}
                  onValue={onValue}
                />
              </li>
            );
          })}
        </ol>
      )}
      <button
        id={addId}
        type="button"
        aria-disabled={full ? true : undefined}
        aria-describedby={full ? `${addId}-limit` : undefined}
        className={styles.add}
        onClick={() => {
          if (full) return;
          const id = localId();
          onEdit(
            (current) => addEntry(current, "education", id),
            inputId(entryKey("education", id, "institution-en"), ID_PREFIX),
          );
        }}
      >
        {EDUCATION_COPY.add}
      </button>
      {full && (
        <p id={`${addId}-limit`} className={styles.limit}>
          {EDUCATION_COPY.full}
        </p>
      )}
      {errors.get("education") !== undefined && (
        <p className={editor.fieldError}>{errors.get("education")}</p>
      )}
    </section>
  );
}
