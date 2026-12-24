import type { ReactNode } from "react";
import { clsx } from "clsx";
import styles from "./TitleBand.module.scss";

export interface TitleBandProps {
  /**
   * The text element: `p` for the Homepage statement under the hero name,
   * `h1` for the slim variant's page title.
   */
  as?: "p" | "h1";
  /**
   * `statement`: the Homepage band statement in heading-band. `slim`: the
   * Project and not-found page band, its H1 in display-title.
   */
  variant?: "statement" | "slim";
  /** The text's language when it may differ from the page's. */
  lang?: string;
  children: ReactNode;
}

/**
 * Full-bleed title band (DESIGN.md Title band): band surface, band-ink text in
 * uppercase, bottom-right lg chamfer and band ticks along the bottom. The
 * Homepage's has the Dark lit edge, its viewport's one glow. The slim variant (Project and not-found pages) is the same band at lower
 * intensity, holding the page H1. Holds nothing focusable.
 */
export function TitleBand({
  as: Text = "p",
  variant = "statement",
  lang,
  children,
}: TitleBandProps) {
  const slim = variant === "slim";
  return (
    <div className={clsx(styles.band, slim && styles.slimBand)}>
      {!slim && <span className={styles.litEdge} aria-hidden="true" />}
      <Text
        className={clsx(slim ? styles.title : styles.statement)}
        lang={lang}
      >
        {children}
      </Text>
    </div>
  );
}
