"use client";

// The Translation Status of an editor (story 18.2, Owner D8; EXPERIENCE.md
// "Localization"): one line in the state block, "Ukrainian translation", the
// version it describes, then "complete" or how many Tier-1 fields are
// missing. With gaps the line is a disclosure whose links open each field's
// card, show its Ukrainian input and focus it (`onSelect`, the editor's
// `reveal`). It follows every edit, so it is no live region: the count would
// be read at each change.
import { useId, useState } from "react";
import { inputId } from "@/components/project-editor/EditorField";
import {
  TRANSLATION_COPY,
  type TranslationGap,
} from "@/lib/translation-status";
import styles from "./TranslationStatus.module.scss";

export interface TranslationStatusProps<Id extends string> {
  /** The described version's name (`describedVersion`). */
  readonly version: string;
  readonly gaps: readonly TranslationGap<Id>[];
  /** The editor's id prefix (`inputId`). */
  readonly idPrefix?: string;
  /** Shows the field and focuses its control. */
  onSelect(field: Id): void;
}

export function TranslationStatus<Id extends string>({
  version,
  gaps,
  idPrefix,
  onSelect,
}: TranslationStatusProps<Id>) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (gaps.length === 0) {
    return (
      <p className={styles.status}>
        <span className={styles.label}>{TRANSLATION_COPY.title}</span>
        {` · ${version}: ${TRANSLATION_COPY.complete}`}
      </p>
    );
  }
  return (
    <div className={styles.status}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true" className={styles.marker}>
          {open ? "−" : "+"}
        </span>
        <span className={styles.text}>
          <span className={styles.label}>{TRANSLATION_COPY.title}</span>
          {` · ${version}: ${TRANSLATION_COPY.missing(gaps.length)}`}
        </span>
      </button>
      <ul id={listId} hidden={!open} className={styles.list}>
        {gaps.map(({ field, name }) => (
          <li key={field}>
            <a
              href={`#${inputId(field, idPrefix)}`}
              onClick={(event) => {
                event.preventDefault();
                onSelect(field);
              }}
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
