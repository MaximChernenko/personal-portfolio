// The Save error summary (story 8.3; EXPERIENCE.md Error summary, Draft
// copy "Not saved. Fix N fields. Your content is kept."): shown when more
// than one field fails, takes focus, and each link moves focus into its
// input (not only the scroll position), first showing the locale an error
// is in when the field shows the other one (`onSelect`).
import type { Ref } from "react";
import {
  FIELD_NAMES,
  type FieldErrors,
  type FieldId,
} from "@/lib/project-form";
import { inputId } from "./EditorField";
import styles from "./ProjectEditor.module.scss";

/** Draft copy (EXPERIENCE.md): the Save validation summary. */
export function summaryTitle(count: number): string {
  return `Not saved. Fix ${count} field${count === 1 ? "" : "s"}. Your content is kept.`;
}

/** Moves focus into a field's control and brings it into view. */
export function focusField(field: FieldId): void {
  const input = document.getElementById(inputId(field));
  if (input === null || input.closest("[hidden]") !== null) return;
  // Centred, so its label and error clear any bar above or below it.
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: "center" });
}

export interface ErrorSummaryProps {
  readonly errors: FieldErrors;
  readonly count: number;
  /** The heading; the Save summary's by default (story 9.12: Publish's). */
  readonly title?: string;
  readonly ref?: Ref<HTMLDivElement>;
  /** Shows the field (its locale) and focuses its control. */
  onSelect(field: FieldId): void;
}

export function ErrorSummary({
  errors,
  count,
  title,
  ref,
  onSelect,
}: ErrorSummaryProps) {
  const titleId = "project-error-summary-title";
  return (
    <div
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      role="group"
      className={styles.summary}
    >
      <h2 id={titleId} className={styles.summaryTitle}>
        {title ?? summaryTitle(count)}
      </h2>
      <ul className={styles.summaryList}>
        {[...errors.byField].map(([field, message]) => (
          <li key={field}>
            <a
              href={`#${inputId(field)}`}
              onClick={(event) => {
                event.preventDefault();
                onSelect(field);
              }}
            >
              {FIELD_NAMES[field]}: {message}
            </a>
          </li>
        ))}
        {errors.general.map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </div>
  );
}
