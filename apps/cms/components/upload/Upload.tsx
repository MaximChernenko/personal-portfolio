// The parts of a file upload that the image dialog and the CV field share
// (story 20.3, Owner's second review; EXPERIENCE.md Media field, CV field): the
// area that asks for a file, its progress, and its failure. Each sits in a
// frame of the caller's that keeps its size, so nothing below moves.
import { useId, type ReactNode, type Ref } from "react";
import { UploadIcon } from "@/components/icons/Icons";
import { UPLOAD_COPY } from "@/lib/upload";
import styles from "./Upload.module.scss";

/** A rectangle to press: it opens the browser's file picker. */
export function UploadArea({
  id,
  label,
  detail,
  describedBy,
  buttonRef,
  onPress,
}: {
  readonly id?: string;
  readonly label: string;
  /** A quiet line under it, part of the button's name. */
  readonly detail?: string;
  readonly describedBy?: string;
  readonly buttonRef?: Ref<HTMLButtonElement>;
  onPress(): void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      id={id}
      aria-describedby={describedBy}
      className={styles.area}
      onClick={onPress}
    >
      <span className={styles.icon}>
        <UploadIcon />
      </span>
      <span>{label}</span>{" "}
      {detail !== undefined && <span className={styles.detail}>{detail}</span>}
    </button>
  );
}

/**
 * How much of the file is sent, in whole percents. Then the server works on it,
 * and how far it is nobody knows: the bar stays full and still, and the words
 * say so. No number is made up.
 */
export function UploadProgress({
  name,
  percent,
}: {
  readonly name: string;
  readonly percent: number;
}) {
  const id = useId();
  const sent = percent >= 100;
  return (
    <div className={styles.progress}>
      <div className={styles.line}>
        <label htmlFor={id} className={styles.name}>
          {sent ? UPLOAD_COPY.processing(name) : UPLOAD_COPY.uploading(name)}
        </label>
        {/* The bar's value says it. */}
        <span aria-hidden="true" className={styles.percent}>
          {sent ? UPLOAD_COPY.sent : `${percent}%`}
        </span>
      </div>
      <progress
        id={id}
        className={styles.bar}
        max={100}
        value={percent}
        aria-valuetext={sent ? UPLOAD_COPY.sentProcessing : undefined}
      />
    </div>
  );
}

/** Why it failed; it takes the focus. */
export function UploadFailure({
  failureRef,
  children,
}: {
  readonly failureRef: Ref<HTMLParagraphElement>;
  readonly children: ReactNode;
}) {
  return (
    <p ref={failureRef} tabIndex={-1} className={styles.failure}>
      {children}
    </p>
  );
}
