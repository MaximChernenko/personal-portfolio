// The Save error summary (story 8.3; EXPERIENCE.md Error summary, Draft
// copy "Not saved. Fix N fields. Your content is kept."): shown when more
// than one field fails, takes focus, and each link moves focus into its
// input (not only the scroll position), first showing the locale an error
// is in when the field shows the other one (`onSelect`).
import type { Ref } from "react";
import type { FieldErrorsOf } from "@/lib/form-kind";
import { FIELD_NAMES } from "@/lib/project-form";
import { inputId } from "./EditorField";
import styles from "./ProjectEditor.module.scss";

/** Draft copy (EXPERIENCE.md): the Save validation summary. */
export function summaryTitle(count: number): string {
  return `Not saved. Fix ${count} field${count === 1 ? "" : "s"}. Your content is kept.`;
}

/** Moves focus into a field's control and brings it into view. */
export function focusField(field: string, idPrefix?: string): void {
  const input = document.getElementById(inputId(field, idPrefix));
  if (input === null || input.closest("[hidden]") !== null) return;
  // Centred, so its label and error clear any bar above or below it.
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: "center" });
}

export interface ErrorSummaryProps<Id extends string> {
  readonly errors: FieldErrorsOf<Id>;
  readonly count: number;
  /** The inputs' names (the Project's by default, story 13.1). */
  readonly names?: Readonly<Record<Id, string>>;
  /** The editor's id prefix (`inputId`). */
  readonly idPrefix?: string;
  /** The heading; the Save summary's by default (story 9.12: Publish's). */
  readonly title?: string;
  readonly ref?: Ref<HTMLDivElement>;
  /** Shows the field (its locale) and focuses its control. */
  onSelect(field: Id): void;
}

export function ErrorSummary<Id extends string>({
  errors,
  count,
  names = FIELD_NAMES as Readonly<Record<Id, string>>,
  idPrefix,
  title,
  ref,
  onSelect,
}: ErrorSummaryProps<Id>) {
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
              href={`#${inputId(field, idPrefix)}`}
              onClick={(event) => {
                event.preventDefault();
                onSelect(field);
              }}
            >
              {names[field]}: {message}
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
