// The session-expired banner (story 8.3; EXPERIENCE.md Session expired,
// Draft copy; DESIGN.md Banner, warning edge): persistent until the next
// confirmed Save, takes focus when it appears, and links the sign-in in a
// new tab, so the edits on this page stay. There is no in-place sign-in
// and no automatic retry: the Owner Saves again.
import { clsx } from "clsx";
import type { Ref } from "react";
import styles from "./ProjectEditor.module.scss";

export const SESSION_EXPIRED =
  "Your session has expired. Your edits on this page are kept. Sign in again in a new tab, then Save.";
export const SIGN_IN_NEW_TAB = "Sign in (opens in a new tab)";

export function SessionBanner({ ref }: { readonly ref?: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={clsx(styles.banner, styles.warning)}
    >
      <p>{SESSION_EXPIRED}</p>
      <p>
        <a href="/" target="_blank" rel="noopener noreferrer">
          {SIGN_IN_NEW_TAB}
        </a>
      </p>
    </div>
  );
}
