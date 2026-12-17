"use client";

// The CMS loading convention (story 8.1 follow-up; maintenance 2026-12-16;
// DESIGN.md "Loading"). The request starts at once; the place it will fill
// stays quiet (the CMS ground only) and a compact, centred indicator fades
// in only if it is still pending after REVEAL_DELAY_MS. A fast response
// shows no indicator at all; the resolved content replaces it at once, with
// no minimum display time and no placeholder heading before it. The
// exported HTML holds it unrevealed (opacity 0), so nothing flashes before
// hydration. The `role="status"` text is present from the start, so
// assistive tech can find it; errors replace it with their own alert.
//
// SessionLoading: the whole CMS (the session check), centred in the
// viewport. PageLoading: one page's data inside the CMS shell, centred in
// the main content area. PageLoadError (story 8.5): that page's load
// failed; the same centred area, the alert above [Try again]. Only for
// page-level loading failures, never for validation, Save, conflict or
// session-expiry messages.
import { MAIN_CONTENT_ID } from "@portfolio/public-ui";
import { clsx } from "clsx";
import { useEffect, useState } from "react";
import { PRODUCT_NAME } from "@/lib/copy";
import styles from "./DelayedLoading.module.scss";

/** How long a pending request stays visually quiet before the indicator. */
export const REVEAL_DELAY_MS = 200;

/** `false` until `REVEAL_DELAY_MS` after mount; the timer is cleared. */
function useRevealed(): boolean {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setRevealed(true), REVEAL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return revealed;
}

/** The whole CMS while the session check is pending. */
export function SessionLoading() {
  const revealed = useRevealed();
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

export interface PageLoadingProps {
  /** The status text, e.g. "Loading project…". */
  readonly label: string;
}

export interface PageLoadErrorProps {
  /** The failure, announced as an alert, e.g. "Could not load projects.". */
  readonly message: string;
  /** A new key announces a repeated failure again. */
  readonly attempt?: number;
  onRetry(): void;
}

/**
 * A page's load failure inside the shell, centred where its content would
 * be (below the page heading the page keeps): the alert, then [Try again].
 */
export function PageLoadError({
  message,
  attempt,
  onRetry,
}: PageLoadErrorProps) {
  return (
    <div className={styles.area}>
      <div className={styles.error}>
        <p key={attempt} role="alert" className={styles.errorText}>
          {message}
        </p>
        <button type="button" className={styles.retry} onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

/** One page's content while its request is pending, inside the shell. */
export function PageLoading({ label }: PageLoadingProps) {
  const revealed = useRevealed();
  return (
    <div className={styles.area}>
      <div
        className={clsx(styles.indicator, revealed && styles.revealed)}
        data-page-loading={revealed ? "revealed" : "pending"}
      >
        <p role="status">{label}</p>
      </div>
    </div>
  );
}
