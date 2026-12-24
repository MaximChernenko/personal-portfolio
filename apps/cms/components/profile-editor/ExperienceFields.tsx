"use client";

// The Profile's Experience entries (story 13.3; FR-5, AD-9; EXPERIENCE.md
// Employer Disclosure field). Each entry: role title, period, Employer
// Disclosure (Named / Anonymized, with the consequence line), the employer
// name, the neutral descriptor (shown and required while Anonymized), the
// summary in the rich-text editor (D1) and its NDA-Sensitive Content
// checkbox, which is separate from Employer Disclosure. Entries keep the
// Owner's order here; the public site sorts them (13.2). Add, remove and
// reorder (the menu, or dragging the card's handle) are form edits, saved
// with Save. Each entry is a collapsible card (refinement 2026-12-20).
import { clsx } from "clsx";
import { Checkbox } from "@/components/checkbox/Checkbox";
import { EntityCard } from "@/components/entity-card/EntityCard";
import { EditorField, inputId } from "@/components/project-editor/EditorField";
import { LocalizedField } from "@/components/project-editor/LocalizedField";
import editor from "@/components/project-editor/ProjectEditor.module.scss";
import { ReorderList } from "@/components/reorder-list/ReorderList";
import { EditorSection } from "@/components/section-nav/EditorSection";
import { errorsWithin } from "@/lib/live-errors";
import {
  addEntry,
  entryKey,
  idsOf,
  moveEntry,
  newEntryId,
  profileEntryName,
  profileEntrySummary,
  profileEntryTitle,
  removeEntry,
  SECTION_LIMITS,
  textOf,
  flagOf,
} from "@/lib/profile-form";
import { EntryActions, type SectionProps } from "./EntryActions";
import { PeriodInputs } from "./PeriodInputs";
import styles from "./ProfileSections.module.scss";

/** Draft copy (the consequence line: EXPERIENCE.md Draft copy). */
export const EXPERIENCE_COPY = {
  heading: "Experience",
  hint: "Your roles, newest first on the public site. Each entry is published with the profile.",
  empty: "No Experience entries yet.",
  add: "Add Experience entry",
  full: `The profile holds at most ${SECTION_LIMITS.experience} Experience entries.`,
  period: "Month and year. Choose Ongoing if you are still in this role.",
  disclosure: "Employer disclosure",
  named: "Named",
  anonymized: "Anonymized",
  consequence:
    "Anonymized: the public site shows the neutral descriptor instead of the employer's name, including page metadata and link previews.",
  employerName: "Employer name",
  employerNameNamed: "Shown on the public site.",
  employerNameAnonymized:
    "Kept in the CMS only: never shown on the public site. Publish refuses any public text that contains it.",
  descriptor: "Neutral descriptor",
  descriptorHint:
    "Shown instead of the employer's name, such as “A fintech company”.",
  summary: "Summary",
  summaryHint:
    "Paragraphs, subheadings, lists, links, bold, italic and code. Shown on the profile page.",
  nda: "NDA-sensitive content",
  ndaHint:
    "Owner-only. While any entry is NDA-sensitive, publishing the profile asks for the NDA-safe Publishing Checklist.",
} as const;

const TIER1 = "Translate (Tier-1)";
const NOT_TRANSLATED = "Not translated";
const ID_PREFIX = "profile";

export function ExperienceFields(props: SectionProps) {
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
  const ids = idsOf(form, "experience");
  const full = ids.length >= SECTION_LIMITS.experience;
  const addId = inputId("experience", ID_PREFIX);
  const titleId = (id: string) =>
    inputId(entryKey("experience", id, "title"), ID_PREFIX);
  const menuId = (id: string) =>
    inputId(entryKey("experience", id, "reorder"), ID_PREFIX);

  const localized = (
    id: string,
    unit: string,
    name: string,
    options: {
      readonly hint?: string;
      readonly rich?: boolean;
      readonly required?: boolean;
    } = {},
  ) => {
    const field = entryKey("experience", id, unit);
    return (
      <LocalizedField
        field={field}
        idPrefix={ID_PREFIX}
        rich={options.rich}
        name={name}
        required={options.required ?? true}
        tier={TIER1}
        hint={options.hint}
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
      id="section-experience"
      name={EXPERIENCE_COPY.heading}
      headingId="profile-experience-heading"
      className={styles.section}
    >
      <h2 id="profile-experience-heading" className={styles.sectionHeading}>
        {EXPERIENCE_COPY.heading}
      </h2>
      <p className={editor.hint}>{EXPERIENCE_COPY.hint}</p>
      {ids.length === 0 ? (
        <p className={styles.empty}>{EXPERIENCE_COPY.empty}</p>
      ) : (
        <ReorderList
          ids={ids}
          nameOf={(id) => profileEntryTitle(form, "experience", id)}
          onMove={(from, to) =>
            onEdit(
              (current) => moveEntry(current, "experience", from, to),
              null,
            )
          }
        >
          <ol className={styles.entries}>
            {ids.map((id, index) => {
              const at = (unit: string) => entryKey("experience", id, unit);
              const name = profileEntryName(form, "experience", id);
              const disclosure = textOf(form, at("employerDisclosure"));
              const anonymized = disclosure === "anonymized";
              const disclosureId = inputId(at("employerDisclosure"), ID_PREFIX);
              const disclosureError = errors.get(at("employerDisclosure"));
              const consequenceId = `${disclosureId}-consequence`;
              const ndaMetaId = `${inputId(at("ndaSensitive"), ID_PREFIX)}-meta`;
              const ndaError = errors.get(at("ndaSensitive"));
              return (
                <EntityCard
                  key={id}
                  id={titleId(id)}
                  entryId={id}
                  title={profileEntryTitle(form, "experience", id)}
                  summary={profileEntrySummary(form, "experience", id)}
                  expanded={expanded.experience === id}
                  onToggle={() => onToggle("experience", id)}
                  errorCount={errorsWithin(errors, `experience.${id}.`)}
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
                            moveEntry(current, "experience", index, to),
                          menuId(id),
                        )
                      }
                      onRemove={() => {
                        const next = ids[index + 1] ?? ids[index - 1];
                        onEdit(
                          (current) => removeEntry(current, "experience", id),
                          next === undefined ? addId : titleId(next),
                        );
                      }}
                    />
                  }
                >
                  {localized(id, "roleTitle", "Role title")}
                  <PeriodInputs
                    prefix={`experience.${id}`}
                    idPrefix={ID_PREFIX}
                    required
                    hint={EXPERIENCE_COPY.period}
                    tier={NOT_TRANSLATED}
                    form={form}
                    errors={errors}
                    onValue={onValue}
                  />
                  <fieldset
                    className={editor.period}
                    aria-describedby={[
                      `${disclosureId}-meta`,
                      consequenceId,
                      disclosureError !== undefined && `${disclosureId}-error`,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <legend className={editor.pairLegend}>
                      {EXPERIENCE_COPY.disclosure}
                    </legend>
                    <p id={`${disclosureId}-meta`} className={editor.meta}>
                      <span>Required</span>
                      <span className={editor.tier}>{NOT_TRANSLATED}</span>
                    </p>
                    <div className={styles.radios}>
                      {(["named", "anonymized"] as const).map((value) => (
                        <label
                          key={value}
                          htmlFor={
                            value === "named"
                              ? disclosureId
                              : `${disclosureId}-${value}`
                          }
                          className={styles.radioRow}
                        >
                          <input
                            id={
                              value === "named"
                                ? disclosureId
                                : `${disclosureId}-${value}`
                            }
                            type="radio"
                            name={disclosureId}
                            value={value}
                            checked={disclosure === value}
                            onChange={() =>
                              onValue(at("employerDisclosure"), value)
                            }
                            className={styles.radioInput}
                          />
                          <span
                            className={styles.radioBox}
                            aria-hidden="true"
                          />
                          <span className={styles.radioLabel}>
                            {EXPERIENCE_COPY[value]}
                          </span>
                        </label>
                      ))}
                    </div>
                    <p id={consequenceId} className={styles.consequence}>
                      {EXPERIENCE_COPY.consequence}
                    </p>
                    {disclosureError !== undefined && (
                      <p
                        id={`${disclosureId}-error`}
                        className={editor.fieldError}
                      >
                        {disclosureError}
                      </p>
                    )}
                  </fieldset>
                  <EditorField
                    field={at("employerName")}
                    idPrefix={ID_PREFIX}
                    label={EXPERIENCE_COPY.employerName}
                    nativeLabel
                    meta={{
                      requirement:
                        disclosure === "named" ? "Required" : "Optional",
                      tier: NOT_TRANSLATED,
                    }}
                    hint={
                      anonymized
                        ? EXPERIENCE_COPY.employerNameAnonymized
                        : EXPERIENCE_COPY.employerNameNamed
                    }
                    error={errors.get(at("employerName"))}
                    className={editor.single}
                  >
                    {(wiring) => (
                      <div
                        className={clsx(
                          editor.control,
                          wiring.invalid && editor.invalid,
                        )}
                      >
                        <input
                          id={wiring.id}
                          type="text"
                          autoComplete="off"
                          aria-describedby={wiring.describedBy}
                          aria-invalid={wiring.invalid ? true : undefined}
                          aria-required={
                            disclosure === "named" ? true : undefined
                          }
                          value={textOf(form, at("employerName"))}
                          className={editor.input}
                          onChange={(event) =>
                            onValue(at("employerName"), event.target.value)
                          }
                        />
                      </div>
                    )}
                  </EditorField>
                  {anonymized &&
                    localized(
                      id,
                      "employerDescriptor",
                      EXPERIENCE_COPY.descriptor,
                      {
                        hint: EXPERIENCE_COPY.descriptorHint,
                      },
                    )}
                  {localized(id, "summary", EXPERIENCE_COPY.summary, {
                    hint: EXPERIENCE_COPY.summaryHint,
                    rich: true,
                  })}
                  <div className={editor.field}>
                    <Checkbox
                      id={inputId(at("ndaSensitive"), ID_PREFIX)}
                      checked={flagOf(form, at("ndaSensitive"))}
                      describedBy={ndaMetaId}
                      onChange={(checked) =>
                        onValue(at("ndaSensitive"), checked)
                      }
                    >
                      {EXPERIENCE_COPY.nda}
                    </Checkbox>
                    <p id={ndaMetaId} className={editor.meta}>
                      <span>Optional</span>
                      <span className={editor.tier}>{NOT_TRANSLATED}</span>
                      <span className={editor.hint}>
                        {EXPERIENCE_COPY.ndaHint}
                      </span>
                    </p>
                    {ndaError !== undefined && (
                      <p className={editor.fieldError}>{ndaError}</p>
                    )}
                  </div>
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
          const id = newEntryId();
          onExpand("experience", id);
          onEdit(
            (current) => addEntry(current, "experience", id),
            inputId(entryKey("experience", id, "roleTitle-en"), ID_PREFIX),
          );
        }}
      >
        {EXPERIENCE_COPY.add}
      </button>
      {full && (
        <p id={`${addId}-limit`} className={styles.limit}>
          {EXPERIENCE_COPY.full}
        </p>
      )}
      {errors.get("experience") !== undefined && (
        <p className={editor.fieldError}>{errors.get("experience")}</p>
      )}
    </EditorSection>
  );
}
