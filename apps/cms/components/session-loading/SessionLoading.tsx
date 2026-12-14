"use client";

// The session-check status (story 8.1 follow-up): while `get-session` or the
// signed-in redirect is pending, the page stays quiet (the CMS ground only)
// and a compact, centred indicator fades in only if it is still pending after
// REVEAL_DELAY_MS. The exported HTML holds it unrevealed (opacity 0), so
// nothing flashes before hydration. The resolved page replaces it at once:
// no minimum display time. The `role="status"` text is present from the
// start, as before, so assistive tech can find it.
import { MAIN_CONTENT_ID } from "@portfolio/public-ui";
import { clsx } from "clsx";
import { useEffect, useState } from "react";
import { PRODUCT_NAME } from "@/lib/copy";
import styles from "./SessionLoading.module.scss";

/** How long a pending check stays visually quiet before the indicator shows. */
export const REVEAL_DELAY_MS = 200;

export function SessionLoading() {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setRevealed(true), REVEAL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.page}>
      <div
        className={clsx(styles.indicator, revealed && styles.revealed)}
        data-session-loading={revealed ? "revealed" : "pending"}
      >
        <p className={styles.product}>{PRODUCT_NAME}</p>
        <p role="status">Loading…</p>
      </div>
    </main>
  );
}
