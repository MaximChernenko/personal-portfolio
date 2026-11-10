import type { ReactNode } from "react";
import styles from "./TitleBand.module.scss";

export interface TitleBandProps {
  /**
   * The text element: `p` under the Homepage hero name, `h1` for the slim
   * Project variant (story 6.5).
   */
  as?: "p" | "h1" | "h2";
  children: ReactNode;
}

/**
 * Full-bleed title band (DESIGN.md Title band): band surface, band-ink
 * statement in heading-band uppercase, bottom-right lg chamfer and band ticks
 * along the bottom. No lit edge (Launch). Holds nothing focusable.
 */
export function TitleBand({ as: Text = "p", children }: TitleBandProps) {
  return (
    <div className={styles.band}>
      <Text className={styles.text}>{children}</Text>
    </div>
  );
}
