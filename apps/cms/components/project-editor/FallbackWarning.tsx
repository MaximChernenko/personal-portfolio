// Publish Review's English Fallback warning (story 18.2; FR-18; Owner D1,
// D7): what the public site will do with this version, and every Tier-1
// field it lacks in Ukrainian. A section of the dialog above the NDA
// checklist; the text is part of the dialog's description (`textId`), the
// names are not: a Profile can miss dozens.
import { FALLBACK_COPY, type TranslationGap } from "@/lib/translation-status";
import styles from "./FallbackWarning.module.scss";

export interface FallbackWarningProps {
  readonly noun: "project" | "profile";
  readonly gaps: readonly TranslationGap[];
  /** The text's DOM id, for the dialog's `aria-describedby`. */
  readonly textId: string;
}

export function FallbackWarning({ noun, gaps, textId }: FallbackWarningProps) {
  return (
    <div className={styles.warning}>
      <h3 className={styles.title}>{FALLBACK_COPY.title}</h3>
      <p id={textId}>{FALLBACK_COPY.warning[noun](gaps.length)}</p>
      <p>{FALLBACK_COPY.list}</p>
      <ul className={styles.names}>
        {gaps.map(({ field, name }) => (
          <li key={field}>{name}</li>
        ))}
      </ul>
    </div>
  );
}
