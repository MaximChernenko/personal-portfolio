"use client";

// The one global gate (story 8.1): until `get-session` confirms an Owner
// session, a page shows only a neutral loading status, with no nav, no list
// and no Owner request; signed out, it shows the sign-in form in place, at
// the requested URL, path and query kept (Owner Decision D2). The document
// title names what is on screen.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MAIN_CONTENT_ID } from "@portfolio/public-ui";
import { SignInForm } from "@/components/sign-in-form/SignInForm";
import { documentTitle, PRODUCT_NAME, UNREACHABLE_MESSAGE } from "@/lib/copy";
import { useSession } from "@/lib/session";
import styles from "./AuthGate.module.scss";

export interface AuthGateProps {
  /** The page's title, e.g. "Projects". */
  readonly title: string;
  readonly children: ReactNode;
}

export function AuthGate({ title, children }: AuthGateProps) {
  const { state, refresh } = useSession();
  const signedOut = state.status === "signed-out";
  // Completed [Try again] attempts: a repeated failure is announced again,
  // and a gate that appears after one takes focus.
  const [retries, setRetries] = useState(0);
  const retrying = useRef(false);

  async function retry() {
    if (retrying.current) return;
    retrying.current = true;
    try {
      await refresh();
    } finally {
      retrying.current = false;
      setRetries((count) => count + 1);
    }
  }

  useEffect(() => {
    document.title = documentTitle(signedOut ? "Sign in" : title);
  }, [signedOut, title]);

  if (state.status === "signed-in") return children;
  if (state.status === "signed-out") {
    return (
      <SignInForm focusHeading={state.cause !== "initial" || retries > 0} />
    );
  }
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.status}>
      <p className={styles.product}>{PRODUCT_NAME}</p>
      {state.status === "loading" ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <p key={retries} role="alert" className={styles.alert}>
            {UNREACHABLE_MESSAGE}
          </p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => void retry()}
          >
            Try again
          </button>
        </>
      )}
    </main>
  );
}
