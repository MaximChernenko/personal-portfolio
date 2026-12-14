"use client";

// The signed-in frame (story 8.1; DESIGN.md CMS nav): the skip link (in the
// layout) moves past a `nav` labelled "CMS" holding Projects, marked
// `aria-current="page"` on its page, and Sign out. Desktop: a left column;
// below 720px a top bar with the same two items (the Menu button arrives
// when the nav outgrows them, Owner Decision D4 c). Each page renders one H1
// through PageHeading.
import { MAIN_CONTENT_ID } from "@portfolio/public-ui";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PRODUCT_NAME } from "@/lib/copy";
import { useSession } from "@/lib/session";
import styles from "./CmsShell.module.scss";

export type CmsSection = "projects";

export interface CmsShellProps {
  /** The nav item of the current page. */
  readonly current: CmsSection;
  readonly children: ReactNode;
}

export function CmsShell({ current, children }: CmsShellProps) {
  const { signOut } = useSession();
  const [failed, setFailed] = useState(0);
  const busy = useRef(false);

  async function onSignOut() {
    if (busy.current) return;
    busy.current = true;
    try {
      // On success the session context shows the sign-in gate.
      if (!(await signOut())) setFailed((count) => count + 1);
    } finally {
      busy.current = false;
    }
  }

  return (
    <div className={styles.shell}>
      <nav aria-label="CMS" className={styles.nav}>
        <p className={styles.product}>{PRODUCT_NAME}</p>
        <ul className={styles.items}>
          <li>
            <Link
              href="/projects/"
              className={styles.item}
              aria-current={current === "projects" ? "page" : undefined}
            >
              Projects
            </Link>
          </li>
          <li className={styles.signOut}>
            <button
              type="button"
              className={styles.item}
              onClick={() => void onSignOut()}
            >
              Sign out
            </button>
          </li>
        </ul>
      </nav>
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
        {failed > 0 && (
          <p key={failed} role="alert" className={styles.alert}>
            Could not sign out. Try again.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}

export interface PageHeadingProps {
  readonly children: ReactNode;
  readonly id?: string;
}

/** The page's one H1; it takes focus right after the Owner signs in. */
export function PageHeading({ children, id }: PageHeadingProps) {
  const { state } = useSession();
  const ref = useRef<HTMLHeadingElement>(null);
  const justSignedIn = state.status === "signed-in" && state.justSignedIn;
  useEffect(() => {
    if (justSignedIn) ref.current?.focus();
  }, [justSignedIn]);
  return (
    <h1 ref={ref} id={id} tabIndex={-1} className={styles.heading}>
      {children}
    </h1>
  );
}
