// One editor field (story 8.3; EXPERIENCE.md Field, DESIGN.md Field): label,
// "Required"/"Optional" and the tier tag in words, hint, input, error, in
// that order. The input's `aria-describedby` names the requirement and tier,
// the hint, the "Ukrainian missing" note and the error. Native `required` is
// never used (Save accepts incomplete Drafts); `aria-required` marks only
// the fields Publish requires.
import { clsx } from "clsx";
import type { ReactNode } from "react";
import type { FieldId } from "@/lib/project-form";
import styles from "./ProjectEditor.module.scss";

/** The DOM id of a field's input. */
export const inputId = (field: FieldId) => `project-${field}`;

/** EXPERIENCE.md copy: an empty Tier-1 Ukrainian field. */
export const UKRAINIAN_MISSING = "Ukrainian missing";

export interface FieldMeta {
  readonly requirement: "Required" | "Optional";
  /** "Translate (Tier-1)", "English is enough (Tier-2)" or "Not translated". */
  readonly tier: string;
}

export interface Option {
  readonly value: string;
  readonly label: string;
}

export interface EditorFieldProps {
  readonly field: FieldId;
  readonly label: ReactNode;
  /** Shown above the input; omitted inside a group that shows its own. */
  readonly meta?: FieldMeta;
  readonly hint?: string;
  readonly error?: string;
  /** Ids of the group's own requirement and hint, for `aria-describedby`. */
  readonly describedBy?: readonly string[];
  /** Publish requires this field (`aria-required`). */
  readonly required?: boolean;
  readonly control: "input" | "textarea" | "select";
  readonly options?: readonly Option[];
  readonly value: string;
  onChange(value: string): void;
  readonly lang?: "uk";
  /** An empty Tier-1 Ukrainian field: shows "Ukrainian missing". */
  readonly missing?: boolean;
  readonly inputMode?: "numeric";
  readonly rows?: number;
  readonly className?: string;
}

export function EditorField({
  field,
  label,
  meta,
  hint,
  error,
  describedBy = [],
  required = false,
  control,
  options = [],
  value,
  onChange,
  lang,
  missing = false,
  inputMode,
  rows,
  className,
}: EditorFieldProps) {
  const id = inputId(field);
  const metaId = `${id}-meta`;
  const hintId = `${id}-hint`;
  const missingId = `${id}-missing`;
  const errorId = `${id}-error`;
  const ids = [
    ...describedBy,
    meta && metaId,
    hint && hintId,
    missing && missingId,
    error && errorId,
  ].filter(Boolean);
  const common = {
    id,
    name: field,
    lang,
    value,
    "aria-required": required ? true : undefined,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": ids.length > 0 ? ids.join(" ") : undefined,
  } as const;
  return (
    <div className={clsx(styles.field, className)}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {meta !== undefined && (
        <p id={metaId} className={styles.meta}>
          <span>{meta.requirement}</span>
          <span className={styles.tier}>{meta.tier}</span>
        </p>
      )}
      {hint !== undefined && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      <div className={clsx(styles.control, error && styles.invalid)}>
        {control === "textarea" ? (
          <textarea
            {...common}
            rows={rows ?? 4}
            className={clsx(styles.input, styles.textarea)}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : control === "select" ? (
          <select
            {...common}
            className={clsx(styles.input, styles.select)}
            onChange={(event) => onChange(event.target.value)}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...common}
            type="text"
            inputMode={inputMode}
            autoComplete="off"
            className={styles.input}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
      </div>
      {missing && (
        <p id={missingId} className={styles.missing}>
          {UKRAINIAN_MISSING}
        </p>
      )}
      {error !== undefined && (
        <p id={errorId} className={styles.fieldError}>
          {error}
        </p>
      )}
    </div>
  );
}
