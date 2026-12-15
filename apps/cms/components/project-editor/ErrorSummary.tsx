// The Save error summary (story 8.3; EXPERIENCE.md Error summary, Draft
// copy "Not saved. Fix N fields. Your content is kept."): shown when more
// than one field fails, takes focus, and each link moves focus into its
// input (not only the scroll position).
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

/** Moves focus into a field's input and brings it into view. */
export function focusField(field: FieldId): void {
  const input = document.getElementById(inputId(field));
  if (input === null) return;
  // Centred, so its label and error clear any bar above or below it.
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: "center" });
}

export interface ErrorSummaryProps {
  readonly errors: FieldErrors;
  readonly count: number;
  readonly ref?: Ref<HTMLDivElement>;
}

export function ErrorSummary({ errors, count, ref }: ErrorSummaryProps) {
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
        {summaryTitle(count)}
      </h2>
      <ul className={styles.summaryList}>
        {[...errors.byField].map(([field, message]) => (
          <li key={field}>
            <a
              href={`#${inputId(field)}`}
              onClick={(event) => {
                event.preventDefault();
                focusField(field);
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
