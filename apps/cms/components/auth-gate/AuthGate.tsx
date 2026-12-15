"use client";

// The one global gate (story 8.1): until `get-session` confirms an Owner
// session, a page shows only the delayed loading status (SessionLoading), with no nav, no list
// and no Owner request; signed out, it shows the sign-in form in place, at
// the requested URL, path and query kept (Owner Decision D2). The document
// title stays "Portfolio CMS" throughout (story 8.3, D8): the gate never
// changes it.
import { useRef, useState, type ReactNode } from "react";
import { MAIN_CONTENT_ID } from "@portfolio/public-ui";
import { SessionLoading } from "@/components/session-loading/SessionLoading";
import { SignInForm } from "@/components/sign-in-form/SignInForm";
import { PRODUCT_NAME, UNREACHABLE_MESSAGE } from "@/lib/copy";
import { useSession } from "@/lib/session";
import styles from "./AuthGate.module.scss";

export interface AuthGateProps {
  readonly children: ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const { state, refresh } = useSession();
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

  if (state.status === "signed-in") return children;
  if (state.status === "loading") return <SessionLoading />;
  if (state.status === "signed-out") {
    return (
      <SignInForm focusHeading={state.cause !== "initial" || retries > 0} />
    );
  }
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.status}>
      <p className={styles.product}>{PRODUCT_NAME}</p>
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
    </main>
  );
}
