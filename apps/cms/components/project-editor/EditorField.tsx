// One editor field (story 8.3; EXPERIENCE.md Field, DESIGN.md Field): label,
// "Required"/"Optional" and the tier tag in words, hint, control, error, in
// that order. The control's `aria-describedby` names the requirement and
// tier, the hint and the error. Native `required` is never used (Save
// accepts incomplete Drafts); `aria-required` marks only the fields Publish
// requires. The control itself (a text input, Select, MonthYearPicker,
// chips) comes from `children`, which receives the ids to wire.
import { clsx } from "clsx";
import type { ReactNode } from "react";
import styles from "./ProjectEditor.module.scss";

/**
 * The DOM id of a field's control: `project-‹field›`, or with the editor's
 * own prefix (the Profile editor's `profile`, story 13.1).
 */
export const inputId = (field: string, prefix = "project") =>
  `${prefix}-${field}`;

/** EXPERIENCE.md copy: an empty Tier-1 Ukrainian field. */
export const UKRAINIAN_MISSING = "Ukrainian missing";

export interface FieldMeta {
  readonly requirement: "Required" | "Optional";
  /** "Translate (Tier-1)", "English is enough (Tier-2)" or "Not translated". */
  readonly tier: string;
}

/** What a field hands its control. */
export interface ControlWiring {
  readonly id: string;
  readonly labelledBy: string;
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
}

export interface EditorFieldProps {
  readonly field: string;
  /** The editor's id prefix (`inputId`); `project` by default. */
  readonly idPrefix?: string;
  readonly label: ReactNode;
  /** Shown under the label; omitted inside a group that shows its own. */
  readonly meta?: FieldMeta;
  readonly hint?: string;
  readonly error?: string;
  /** Ids of the group's own requirement and hint, for `aria-describedby`. */
  readonly describedBy?: readonly string[];
  /** A native input: the label is a `<label for>`, so a click focuses it. */
  readonly nativeLabel?: boolean;
  readonly className?: string;
  children(wiring: ControlWiring): ReactNode;
}

export function EditorField({
  field,
  idPrefix,
  label,
  meta,
  hint,
  error,
  describedBy = [],
  nativeLabel = false,
  className,
  children,
}: EditorFieldProps) {
  const id = inputId(field, idPrefix);
  const labelId = `${id}-label`;
  const metaId = `${id}-meta`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const ids = [
    ...describedBy,
    meta && metaId,
    hint && hintId,
    error && errorId,
  ].filter(Boolean);
  return (
    <div className={clsx(styles.field, className)}>
      {nativeLabel ? (
        <label id={labelId} htmlFor={id} className={styles.label}>
          {label}
        </label>
      ) : (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      )}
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
      {children({
        id,
        labelledBy: labelId,
        describedBy: ids.length > 0 ? ids.join(" ") : undefined,
        invalid: error !== undefined,
      })}
      {error !== undefined && (
        <p id={errorId} className={styles.fieldError}>
          {error}
        </p>
      )}
    </div>
  );
}
