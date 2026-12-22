"use client";

// The Project editor's case-study and ADR sections (story 14.2; FR-8 to
// FR-11; EXPERIENCE.md Case Study and Public ADR), in public page order: the
// problem, the Commercial statement (while the Evidence Label is Commercial,
// or while it still holds text), constraints, architecture, key decisions,
// evidence rows and ADRs. Everything is optional to Save; Publish needs the
// English problem once the case study has any content, and every listed entry
// complete in English.
import { EVIDENCE_TYPES, type RichText } from "@portfolio/contracts";
import { clsx } from "clsx";
import { DatePicker } from "@/components/month-year-picker/DatePicker";
import { Select } from "@/components/select/Select";
import { EditorSection } from "@/components/section-nav/EditorSection";
import {
  adrNumberText,
  ENTRY_LIMITS,
  entryKey,
  entryTitle,
  EVIDENCE_TYPE_NAMES,
  formHasCaseStudy,
  localizedIsBlank,
  textOf,
  type EntryKey,
  type LocalizedField as LocalizedFieldName,
  type ProjectCollection,
  type RichTextKey,
  type TitleKey,
} from "@/lib/project-form";
import { EditorField } from "./EditorField";
import { EntrySection, type ProjectSectionProps } from "./EntrySection";
import { LocalizedField } from "./LocalizedField";
import editor from "./ProjectEditor.module.scss";
import styles from "./ProjectSections.module.scss";

const TIER1 = "Translate (Tier-1)";
const TIER2 = "English is enough (Tier-2)";
const NOT_TRANSLATED = "Not translated";

/** Draft copy, except the statement's hint (EXPERIENCE.md). */
export const CASE_STUDY_COPY = {
  heading: "Case study",
  hint: "Optional. Once any case-study field, key decision or evidence row has content, Publish needs the problem in English.",
  problemHint: "What was wrong or missing, before the solution.",
  statementHint:
    "Edit if the client is named or the statement does not match what is shown. Leave it empty to use the default wording.",
  statementUnused:
    "Shown only on a Commercial case study. Clear it if this project is Personal.",
  constraintsHint: "Time, team, budgets and targets.",
  architectureHint: "How the solution is put together.",
  decisions: {
    heading: "Key decisions",
    hint: "Shown in this order. Link the ADR that records a decision, if there is one.",
    empty: "No key decisions yet.",
    add: "Add key decision",
    full: `A project holds at most ${ENTRY_LIMITS.keyDecisions} key decisions.`,
  },
  evidence: {
    heading: "Evidence",
    hint: "Public links only, shown in this order.",
    empty: "No evidence yet.",
    add: "Add evidence",
    full: `A project holds at most ${ENTRY_LIMITS.evidence} evidence rows.`,
  },
  adrs: {
    heading: "Public ADRs",
    hint: "Each ADR gets its own page. Publish gives a new ADR the next number, in this order; the number never changes and is never reused, even if the ADR is removed.",
    empty: "No ADRs yet.",
    add: "Add ADR",
    full: `A project holds at most ${ENTRY_LIMITS.adrs} ADRs.`,
  },
  rationaleHint: "One short paragraph of plain text.",
  noAdr: "No ADR",
  linkHint: "A public page that starts with https://.",
} as const;

const TYPE_OPTIONS = [
  { value: "", label: "Not chosen yet" },
  ...EVIDENCE_TYPES.map((value) => ({
    value,
    label: EVIDENCE_TYPE_NAMES[value],
  })),
];

export interface CaseStudyFieldsProps extends ProjectSectionProps {
  onText(key: TitleKey, value: string): void;
  onRichText(key: RichTextKey, value: RichText): void;
}

export function CaseStudyFields(props: CaseStudyFieldsProps) {
  const { form, errors, locales, onLocale, onValue, onReveal } = props;
  const hasCaseStudy = formHasCaseStudy(form);
  const commercial = form.evidenceLabel === "commercial";
  const statementGiven = (["en", "uk"] as const).some(
    (locale) => !localizedIsBlank(form, `commercialStatement-${locale}`),
  );

  const text = (
    field: LocalizedFieldName,
    name: string,
    options: {
      readonly hint: string;
      readonly tier: string;
      readonly required?: boolean;
      readonly expectsUkrainian?: boolean;
      readonly plain?: boolean;
    },
  ) => (
    <LocalizedField
      field={field}
      rich={options.plain !== true}
      multiline
      name={name}
      required={options.required ?? false}
      tier={options.tier}
      expectsUkrainian={options.expectsUkrainian}
      hint={options.hint}
      locale={locales[field] ?? "en"}
      onLocale={(locale) => onLocale(field, locale)}
      form={form}
      errors={errors}
      onText={(key, value) => props.onText(key as TitleKey, value)}
      onRichText={(key, value) => props.onRichText(key as RichTextKey, value)}
      onReveal={onReveal}
    />
  );

  /** One localized input of an entry; Publish requires all in English. */
  const entryText = (
    collection: ProjectCollection,
    id: string,
    unit: string,
    name: string,
    options: {
      readonly hint?: string;
      readonly rich?: boolean;
      readonly multiline?: boolean;
    } = {},
  ) => {
    const field = entryKey(collection, id, unit);
    return (
      <LocalizedField
        field={field}
        rich={options.rich}
        multiline={options.multiline}
        name={name}
        required
        tier={TIER2}
        hint={options.hint}
        locale={locales[field] ?? "en"}
        onLocale={(locale) => onLocale(field, locale)}
        form={form}
        errors={errors}
        onText={(key, value) => onValue(key as EntryKey, value)}
        onRichText={(key, value) => onValue(key as EntryKey, value)}
        onReveal={onReveal}
      />
    );
  };

  /** One link input of an entry, in no Locale. */
  const entryLink = (
    collection: ProjectCollection,
    id: string,
    unit: string,
    label: string,
    hint: string,
  ) => {
    const field = entryKey(collection, id, unit);
    return (
      <EditorField
        field={field}
        label={label}
        nativeLabel
        meta={{ requirement: "Required", tier: NOT_TRANSLATED }}
        hint={hint}
        error={errors.get(field)}
        className={editor.single}
      >
        {(wiring) => (
          <div
            className={clsx(editor.control, wiring.invalid && editor.invalid)}
          >
            <input
              id={wiring.id}
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              aria-describedby={wiring.describedBy}
              aria-invalid={wiring.invalid ? true : undefined}
              aria-required
              value={textOf(form, field)}
              className={editor.input}
              onChange={(event) => onValue(field, event.target.value)}
            />
          </div>
        )}
      </EditorField>
    );
  };

  /** One full date of an entry, stored as `YYYY-MM-DD`. */
  const entryDate = (
    collection: ProjectCollection,
    id: string,
    unit: string,
    label: string,
  ) => {
    const field = entryKey(collection, id, unit);
    return (
      <EditorField
        field={field}
        label={label}
        meta={{ requirement: "Required", tier: NOT_TRANSLATED }}
        error={errors.get(field)}
        className={editor.single}
      >
        {(wiring) => (
          <DatePicker
            {...wiring}
            label={label}
            value={textOf(form, field)}
            onChange={(value) => onValue(field, value)}
          />
        )}
      </EditorField>
    );
  };

  const adrOptions = [
    { value: "", label: CASE_STUDY_COPY.noAdr },
    ...form.adrs.map((id) => ({
      value: id,
      label:
        props.numbers[id] === undefined
          ? entryTitle(form, "adrs", id)
          : `${adrNumberText(id, props.numbers)}: ${entryTitle(form, "adrs", id)}`,
    })),
  ];

  return (
    <>
      <EditorSection
        id="section-case-study"
        name={CASE_STUDY_COPY.heading}
        headingId="project-case-study-heading"
        className={styles.section}
      >
        <h2 id="project-case-study-heading" className={styles.heading}>
          {CASE_STUDY_COPY.heading}
        </h2>
        <p className={styles.note}>{CASE_STUDY_COPY.hint}</p>
        <div className={styles.fields}>
          {text("problem", "Problem", {
            hint: CASE_STUDY_COPY.problemHint,
            tier: TIER1,
            required: hasCaseStudy,
            expectsUkrainian: hasCaseStudy,
          })}
          {(commercial || statementGiven) &&
            text("commercialStatement", "Commercial statement", {
              hint: commercial
                ? CASE_STUDY_COPY.statementHint
                : CASE_STUDY_COPY.statementUnused,
              tier: TIER1,
              expectsUkrainian: statementGiven,
              plain: true,
            })}
          {text("constraints", "Constraints", {
            hint: CASE_STUDY_COPY.constraintsHint,
            tier: TIER2,
          })}
          {text("architecture", "Architecture", {
            hint: CASE_STUDY_COPY.architectureHint,
            tier: TIER2,
          })}
        </div>
      </EditorSection>
      <EntrySection
        {...props}
        collection="keyDecisions"
        copy={CASE_STUDY_COPY.decisions}
        firstUnit="title-en"
      >
        {(id) => {
          const field = entryKey("keyDecisions", id, "adrId");
          return (
            <>
              {entryText("keyDecisions", id, "title", "Title")}
              {entryText("keyDecisions", id, "rationale", "Rationale", {
                hint: CASE_STUDY_COPY.rationaleHint,
                multiline: true,
              })}
              <EditorField
                field={field}
                label="ADR"
                meta={{ requirement: "Optional", tier: NOT_TRANSLATED }}
                error={errors.get(field)}
                className={editor.single}
              >
                {(wiring) => (
                  <Select
                    {...wiring}
                    options={adrOptions}
                    value={textOf(form, field)}
                    onChange={(value) => onValue(field, value)}
                  />
                )}
              </EditorField>
            </>
          );
        }}
      </EntrySection>
      <EntrySection
        {...props}
        collection="evidence"
        copy={CASE_STUDY_COPY.evidence}
        firstUnit="type"
      >
        {(id) => {
          const field = entryKey("evidence", id, "type");
          return (
            <>
              <EditorField
                field={field}
                label="Type"
                meta={{ requirement: "Required", tier: NOT_TRANSLATED }}
                error={errors.get(field)}
                className={editor.single}
              >
                {(wiring) => (
                  <Select
                    {...wiring}
                    required
                    options={TYPE_OPTIONS}
                    value={textOf(form, field)}
                    onChange={(value) => onValue(field, value)}
                  />
                )}
              </EditorField>
              {entryText("evidence", id, "label", "Label")}
              {entryLink(
                "evidence",
                id,
                "url",
                "Link",
                CASE_STUDY_COPY.linkHint,
              )}
            </>
          );
        }}
      </EntrySection>
      <EntrySection
        {...props}
        collection="adrs"
        copy={CASE_STUDY_COPY.adrs}
        firstUnit="title-en"
      >
        {(id) => (
          <>
            {entryText("adrs", id, "title", "Title")}
            {entryDate("adrs", id, "date", "Date")}
            {entryText("adrs", id, "context", "Context", { rich: true })}
            {entryText("adrs", id, "decision", "Decision", { rich: true })}
            {entryText("adrs", id, "alternatives", "Alternatives considered", {
              rich: true,
            })}
            {entryText("adrs", id, "consequences", "Consequences", {
              rich: true,
            })}
          </>
        )}
      </EntrySection>
    </>
  );
}
