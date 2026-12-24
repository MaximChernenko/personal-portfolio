"use client";

// The Profile's Education entries (story 13.3; FR-7, D3): an institution
// and a qualification, both localized and required in English to publish,
// and an optional period. The Owner's order is kept; zero entries are valid.
// Each entry is a collapsible card, reordered by menu or handle (refinement
// 2026-12-20).
import { EntityCard } from "@/components/entity-card/EntityCard";
import { inputId } from "@/components/project-editor/EditorField";
import { LocalizedField } from "@/components/project-editor/LocalizedField";
import editor from "@/components/project-editor/ProjectEditor.module.scss";
import { ReorderList } from "@/components/reorder-list/ReorderList";
import { EditorSection } from "@/components/section-nav/EditorSection";
import { errorsWithin } from "@/lib/live-errors";
import {
  addEntry,
  entryKey,
  idsOf,
  localId,
  moveEntry,
  profileEntryName,
  profileEntrySummary,
  profileEntryTitle,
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
    missing,
    locales,
    onLocale,
    onValue,
    onRichText,
    onEdit,
    onReveal,
    expanded,
    onToggle,
    onExpand,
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
        missing={missing}
        onText={onValue}
        onRichText={onRichText}
        onReveal={onReveal}
      />
    );
  };

  return (
    <EditorSection
      id="section-education"
      name={EDUCATION_COPY.heading}
      headingId="profile-education-heading"
      className={styles.section}
    >
      <h2 id="profile-education-heading" className={styles.sectionHeading}>
        {EDUCATION_COPY.heading}
      </h2>
      <p className={editor.hint}>{EDUCATION_COPY.hint}</p>
      {ids.length === 0 ? (
        <p className={styles.empty}>{EDUCATION_COPY.empty}</p>
      ) : (
        <ReorderList
          ids={ids}
          nameOf={(id) => profileEntryTitle(form, "education", id)}
          onMove={(from, to) =>
            onEdit((current) => moveEntry(current, "education", from, to), null)
          }
        >
          <ol className={styles.entries}>
            {ids.map((id, index) => {
              const name = profileEntryName(form, "education", id);
              return (
                <EntityCard
                  key={id}
                  id={titleId(id)}
                  entryId={id}
                  title={profileEntryTitle(form, "education", id)}
                  summary={profileEntrySummary(form, "education", id)}
                  expanded={expanded.education === id}
                  onToggle={() => onToggle("education", id)}
                  errorCount={errorsWithin(errors, `education.${id}.`)}
                  reorderable={ids.length > 1}
                  actions={
                    <EntryActions
                      id={menuId(id)}
                      name={name}
                      index={index}
                      count={ids.length}
                      onMove={(to) =>
                        onEdit(
                          (current) =>
                            moveEntry(current, "education", index, to),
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
                  }
                >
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
                </EntityCard>
              );
            })}
          </ol>
        </ReorderList>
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
          onExpand("education", id);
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
    </EditorSection>
  );
}
