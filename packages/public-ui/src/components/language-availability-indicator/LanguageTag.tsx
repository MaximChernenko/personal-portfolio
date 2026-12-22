import { clsx } from "clsx";
import styles from "./LanguageTag.module.scss";

export interface LanguageTagProps {
  /** "англійською" at a link, or the compact "EN" at a rail station. */
  text: string;
  /** The text's language when it is not the page's ("EN"). */
  lang?: string;
  /**
   * The tag continues a title in its line: a wider word space before it,
   * which disappears where the tag wraps to a line of its own.
   */
  inline?: boolean;
  className?: string;
}

/**
 * The Language Availability Indicator's link tag (DESIGN.md, FR-14): the
 * content behind the link is in English only. Plain text in the link's
 * accessible name, never colour alone.
 */
export function LanguageTag({
  text,
  lang,
  inline = false,
  className,
}: LanguageTagProps) {
  return (
    <>
      {inline && <span className={styles.gap}> </span>}
      <span className={clsx(styles.tag, className)} lang={lang}>
        {text}
      </span>
    </>
  );
}
