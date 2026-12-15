"use client";

// The signed-in frame (story 8.1; DESIGN.md CMS nav): the skip link (in the
// layout) moves past a `nav` labelled "CMS" holding Projects, marked
// `aria-current="page"` on its page, and Sign out. Desktop: a left column;
// below 720px a top bar with the same two items (the Menu button arrives
// when the nav outgrows them, Owner Decision D4 c). Each page renders one H1
// through PageHeading. While the editor holds unsaved changes, the nav link
// and Sign out ask first (story 8.3, lib/unsaved-guard.tsx).
import { MAIN_CONTENT_ID } from "@portfolio/public-ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PRODUCT_NAME } from "@/lib/copy";
import { useSession } from "@/lib/session";
import { useLeaveGuard } from "@/lib/unsaved-guard";
import styles from "./CmsShell.module.scss";

export type CmsSection = "projects";

export interface CmsShellProps {
  /** The nav item of the current page, or of its section. */
  readonly current: CmsSection;
  /**
   * `true` (default) on the item's own page (`aria-current="page"`);
   * `false` inside its section, e.g. the editor (`aria-current="true"`).
   */
  readonly exact?: boolean;
  readonly children: ReactNode;
}

export function CmsShell({ current, exact = true, children }: CmsShellProps) {
  const { signOut } = useSession();
  const guard = useLeaveGuard();
  const [failed, setFailed] = useState(0);
  const busy = useRef(false);

  async function signOutNow(): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    try {
      // On success the session context shows the sign-in gate.
      const ended = await signOut();
      if (!ended) setFailed((count) => count + 1);
      return ended;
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
              aria-current={
                current === "projects" ? (exact ? "page" : "true") : undefined
              }
              onClick={(event) => guard.onLinkClick(event, "/projects/")}
            >
              Projects
            </Link>
          </li>
          <li className={styles.signOut}>
            <button
              type="button"
              className={styles.item}
              onClick={() => void guard.leave(signOutNow)}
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

// The path the last page heading showed on: `null` until the first one.
let headingPath: string | null = null;

/**
 * The page's one H1. It takes focus once right after the Owner signs in
 * (story 8.3: `consumeSignInFocus`), and when it appears after a client
 * navigation to another path; never on the first page of a load, and
 * never for a query-only change (the editor's `?id=` after a create).
 */
export function PageHeading({ children, id }: PageHeadingProps) {
  const { consumeSignInFocus } = useSession();
  const pathname = usePathname();
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const navigated = headingPath !== null && headingPath !== pathname;
    headingPath = pathname;
    if (consumeSignInFocus() || navigated) ref.current?.focus();
  }, [consumeSignInFocus, pathname]);
  return (
    <h1 ref={ref} id={id} tabIndex={-1} className={styles.heading}>
      {children}
    </h1>
  );
}
