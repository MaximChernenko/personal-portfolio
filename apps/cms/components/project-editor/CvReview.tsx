// Publish Review's section about the CV (story 20.3; FR-44): the version under
// review makes this file public, and nothing here can read it, so the Owner is
// asked to have checked it. It blocks nothing.
import { CV_COPY, cvName, useCv } from "@/lib/cv";
import styles from "./FallbackWarning.module.scss";

export function CvReview({
  hash,
  textId,
}: {
  readonly hash: string;
  /** The text's DOM id, for the dialog's `aria-describedby`. */
  readonly textId: string;
}) {
  const load = useCv(hash);
  return (
    <div className={styles.warning}>
      <h3 className={styles.title}>{CV_COPY.reviewTitle}</h3>
      <p className={styles.file}>{cvName(load ?? undefined)}</p>
      <p id={textId}>{CV_COPY.check}</p>
      <p>{CV_COPY.caches}</p>
    </div>
  );
}
