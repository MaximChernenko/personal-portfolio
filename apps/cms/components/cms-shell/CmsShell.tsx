"use client";

// The signed-in frame (story 8.1; DESIGN.md CMS nav): the skip link (in the
// layout) moves past a `nav` labelled "CMS" holding Profile (story 13.1),
// Projects, the Theme switch (story 17.1) and Sign out.
// The current item follows the route by section (lib/nav.ts, story 8.5):
// `aria-current="page"` on its own page, `"true"` on every route nested
// under it (the editor, a new Project), drawn the same in the column and
// in the top bar. Below bp-max (1280px:
// phones, tablets, smaller desktop windows) a top bar with the items
// and full-width content; from bp-max a left column (the Menu button
// arrives when the nav outgrows them, Owner Decision D4 c). Each page
// renders one H1 through PageHeading. While the editor holds unsaved
// changes, the nav link asks first (story 8.3, lib/unsaved-guard.tsx); Sign
// out always asks, in one confirmation that names unsaved changes too.
//
// The desktop column can be hidden completely (maintenance 2026-12-16): it
// slides out to the left and the content takes the space, up to its
// max-width. The choice is kept in localStorage across pages and reloads.
// The shell first renders after the session check, on the client only, so
// the stored choice applies on the first render with no expanded flash.
// Hidden, the nav is `inert` (out of the tab order and the accessibility
// tree); a fixed [Show navigation] button in the left gutter brings it
// back, with a Theme switch of its own under it and, in an editor, the
// section navigation, which the column shows under its items. Focus moves to
// the control that replaces the one pressed. Only classes and attributes
// change: the page below is never remounted.
import { MAIN_CONTENT_ID, ThemeSwitch } from "@portfolio/public-ui";
import { clsx } from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
} from "@/components/icons/Icons";
import { SectionJump, SectionNav } from "@/components/section-nav/SectionNav";
import { PRODUCT_NAME, THEME_SWITCH_NAME } from "@/lib/copy";
import { focusFor } from "@/lib/focus";
import { navCurrent } from "@/lib/nav";
import { useSession } from "@/lib/session";
import { useLeaveGuard } from "@/lib/unsaved-guard";
import { SIDEBAR_QUERY, useMediaQuery } from "@/lib/use-media-query";
import styles from "./CmsShell.module.scss";

export interface CmsShellProps {
  readonly children: ReactNode;
}

/** The Profile (story 13.1): the Singleton's editor. */
const PROFILE_HREF = "/profile/";
/** The Projects section: the list and every route under it. */
const PROJECTS_HREF = "/projects/";

/** localStorage key and value for a hidden desktop nav. */
export const NAV_STORAGE_KEY = "cms-nav";
const HIDDEN = "hidden";

function storedHidden(): boolean {
  try {
    return window.localStorage.getItem(NAV_STORAGE_KEY) === HIDDEN;
  } catch {
    return false;
  }
}

function storeHidden(hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(NAV_STORAGE_KEY, HIDDEN);
    else window.localStorage.removeItem(NAV_STORAGE_KEY);
  } catch {
    // Storage unavailable: the choice lasts for this page only.
  }
}

export function CmsShell({ children }: CmsShellProps) {
  const { signOut } = useSession();
  const pathname = usePathname();
  const guard = useLeaveGuard();
  const [failed, setFailed] = useState(0);
  const busy = useRef(false);
  const sidebar = useMediaQuery(SIDEBAR_QUERY);
  const [hidden, setHidden] = useState(storedHidden);
  const navHidden = sidebar && hidden;
  // The toggle that should take focus after the next render, if any.
  const focusToggle = useRef<"open" | "close" | null>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const target = focusToggle.current;
    focusToggle.current = null;
    // Without scrolling (refinement 2026-12-21): when the column opens, its
    // [Hide navigation] is still sliding in from off-screen, and focusing it
    // would scroll the page to reveal it, moving the content by a large
    // offset on every open. Both toggles are in view at rest (the column is
    // sticky, [Show navigation] fixed), so nothing needs scrolling.
    if (target === "open") focusFor(openRef.current, { preventScroll: true });
    if (target === "close") {
      focusFor(closeRef.current, { preventScroll: true });
    }
  }, [hidden]);

  function setNavHidden(next: boolean) {
    focusToggle.current = next ? "open" : "close";
    storeHidden(next);
    setHidden(next);
  }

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
    <div className={clsx(styles.shell, navHidden && styles.navHidden)}>
      <nav aria-label="CMS" className={styles.nav} inert={navHidden}>
        <div className={styles.navHead}>
          <p className={styles.product}>{PRODUCT_NAME}</p>
          <button
            ref={closeRef}
            type="button"
            className={styles.toggle}
            aria-label="Hide navigation"
            onClick={() => setNavHidden(true)}
          >
            <PanelLeftCloseIcon />
          </button>
        </div>
        <ul className={styles.items}>
          <li>
            <Link
              href={PROFILE_HREF}
              className={styles.item}
              aria-current={navCurrent(pathname, PROFILE_HREF)}
              onClick={(event) => guard.onLinkClick(event, PROFILE_HREF)}
            >
              Profile
            </Link>
          </li>
          <li>
            <Link
              href={PROJECTS_HREF}
              className={styles.item}
              aria-current={navCurrent(pathname, PROJECTS_HREF)}
              onClick={(event) => guard.onLinkClick(event, PROJECTS_HREF)}
            >
              Projects
            </Link>
          </li>
          <li>
            <ThemeSwitch
              label={THEME_SWITCH_NAME}
              appearance="tile"
              className={styles.theme}
              labelClassName={styles.themeName}
            />
          </li>
          <li>
            <button
              type="button"
              className={styles.item}
              onClick={() => guard.signOut(signOutNow)}
            >
              Sign out
            </button>
          </li>
        </ul>
        {sidebar && <SectionNav />}
      </nav>
      {navHidden && (
        <div className={styles.gutter}>
          <button
            ref={openRef}
            type="button"
            className={styles.toggle}
            aria-label="Show navigation"
            onClick={() => setNavHidden(false)}
          >
            <PanelLeftOpenIcon />
          </button>
          <ThemeSwitch
            label={THEME_SWITCH_NAME}
            appearance="tile"
            className={styles.toggle}
          />
          <SectionJump place="gutter" className={styles.toggle} />
        </div>
      )}
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
        <div className={styles.content}>
          {failed > 0 && (
            <p key={failed} role="alert" className={styles.alert}>
              Could not sign out. Try again.
            </p>
          )}
          {children}
        </div>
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
    // For assistive tech on every input; the ring only for keyboard use.
    if (consumeSignInFocus() || navigated) focusFor(ref.current);
  }, [consumeSignInFocus, pathname]);
  return (
    <h1 ref={ref} id={id} tabIndex={-1} className={styles.heading}>
      {children}
    </h1>
  );
}
