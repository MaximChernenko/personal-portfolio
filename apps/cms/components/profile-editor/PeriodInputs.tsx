"use client";

// An entry's period (story 13.3; the Project period's inputs): a start
// month, Ongoing, or an end month, under `‹prefix›.periodStart`,
// `.periodOngoing` and `.periodEnd`. An end entered before Ongoing was
// chosen is kept in the form and not sent, as on a Project.
import { Checkbox } from "@/components/checkbox/Checkbox";
import {
  formatYearMonth,
  MonthYearPicker,
} from "@/components/month-year-picker/MonthYearPicker";
import { EditorField, inputId } from "@/components/project-editor/EditorField";
import styles from "@/components/project-editor/ProjectEditor.module.scss";
import { flagOf, monthOf, type ProfileFormValue } from "@/lib/profile-form";
import type { SectionProps } from "./EntryActions";

/** Draft copy (the Project editor's wording). */
export const PERIOD_COPY = {
  ongoingNoEnd: "Ongoing: no end date.",
  keepsEnd: (end: string) =>
    `${end} is kept here but not saved while Ongoing is on.`,
} as const;

export interface PeriodInputsProps extends Pick<
  SectionProps,
  "form" | "errors"
> {
  /** The entry's key prefix, e.g. `experience.‹id›`. */
  readonly prefix: string;
  readonly idPrefix: string;
  /** Publish requires a start (an Experience entry). */
  readonly required: boolean;
  readonly hint: string;
  readonly tier: string;
  onValue(key: string, value: ProfileFormValue): void;
}

export function PeriodInputs({
  prefix,
  idPrefix,
  required,
  hint,
  tier,
  form,
  errors,
  onValue,
}: PeriodInputsProps) {
  const at = (unit: string) => `${prefix}.${unit}`;
  const base = inputId(at("period"), idPrefix);
  const metaId = `${base}-meta`;
  const hintId = `${base}-hint`;
  const group = [metaId, hintId];
  const thisYear = new Date().getFullYear();
  const start = monthOf(form, at("periodStart"));
  const end = monthOf(form, at("periodEnd"));
  const ongoing = flagOf(form, at("periodOngoing"));
  return (
    <fieldset className={styles.period}>
      <legend className={styles.pairLegend}>Period</legend>
      <p id={metaId} className={styles.meta}>
        <span>{required ? "Required" : "Optional"}</span>
        <span className={styles.tier}>{tier}</span>
      </p>
      <p id={hintId} className={styles.hint}>
        {hint}
      </p>
      <div className={styles.periodRow}>
        <EditorField
          field={at("periodStart")}
          idPrefix={idPrefix}
          label="Start date"
          describedBy={group}
          error={errors.get(at("periodStart"))}
        >
          {(wiring) => (
            <MonthYearPicker
              {...wiring}
              label="Start date"
              value={start}
              defaultYear={thisYear}
              onChange={(value) => onValue(at("periodStart"), value)}
            />
          )}
        </EditorField>
        {ongoing ? (
          <div className={styles.field}>
            <span className={styles.label}>End date</span>
            <p className={styles.lockText}>{PERIOD_COPY.ongoingNoEnd}</p>
            {end !== null && (
              <p className={styles.hint}>
                {PERIOD_COPY.keepsEnd(formatYearMonth(end))}
              </p>
            )}
          </div>
        ) : (
          <EditorField
            field={at("periodEnd")}
            idPrefix={idPrefix}
            label="End date"
            describedBy={group}
            error={errors.get(at("periodEnd"))}
          >
            {(wiring) => (
              <MonthYearPicker
                {...wiring}
                label="End date"
                value={end}
                defaultYear={start?.year ?? thisYear}
                onChange={(value) => onValue(at("periodEnd"), value)}
              />
            )}
          </EditorField>
        )}
      </div>
      <Checkbox
        id={inputId(at("periodOngoing"), idPrefix)}
        checked={ongoing}
        describedBy={group.join(" ")}
        onChange={(checked) => onValue(at("periodOngoing"), checked)}
      >
        Ongoing
      </Checkbox>
    </fieldset>
  );
}
