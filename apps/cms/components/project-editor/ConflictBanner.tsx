"use client";

// The stale-write conflict banner (story 8.5; EXPERIENCE.md "Stale-write
// conflict", UX-H9; DESIGN.md Banner, error edge): persistent until
// resolved, announced and focused when it appears (the editor moves focus).
// With unsaved edits it offers [Copy my changes], [Keep my version] (only
// when the 412 carried the current ETag) and [Load the saved version]; the
// last two open a confirmation in the editor. Without edits the editor has
// already reloaded quietly and the banner only says what changed; if that
// reload did not go through, it offers [Load the saved version] alone
// (there is no version of the Owner's to keep). A notice
// line under the text reports a Copy, Keep or Load that did not go through;
// nothing in the editor changes then.
import type { Ref } from "react";
import styles from "./ProjectEditor.module.scss";

/** EXPERIENCE.md's button labels and result; the rest is Draft copy. */
export const CONFLICT_COPY = {
  copy: "Copy my changes",
  keep: "Keep my version",
  load: "Load the saved version",
  copied: "Your changes are copied.",
  copyFailed: "Could not copy. Your edits are still in their fields.",
  loadFailed: "Could not load the saved version. Your edits are still here.",
  keepTitle: "Keep your version?",
  loadTitle: "Load the saved version?",
  loadBody:
    "Your edits on this page will be lost. Copy them first if you need them.",
  cancel: "Cancel",
} as const;

export interface ConflictBannerProps {
  readonly ref?: Ref<HTMLDivElement>;
  readonly message: string;
  /**
   * `all`: unsaved edits, the Owner chooses. `load`: only [Load the saved
   * version]. `none`: the banner only informs.
   */
  readonly actions: "all" | "load" | "none";
  /** Whether [Keep my version] is offered (the 412 carried an ETag). */
  readonly canKeep: boolean;
  /** A request is running: Keep and Load are unavailable meanwhile. */
  readonly busy: boolean;
  readonly notice: { readonly key: number; readonly text: string } | null;
  readonly noticeRef?: Ref<HTMLParagraphElement>;
  onCopy(): void;
  onKeep(): void;
  onLoad(): void;
}

export function ConflictBanner({
  ref,
  message,
  actions,
  canKeep,
  busy,
  notice,
  noticeRef,
  onCopy,
  onKeep,
  onLoad,
}: ConflictBannerProps) {
  const unavailable = busy ? true : undefined;
  return (
    <div ref={ref} role="alert" tabIndex={-1} className={styles.banner}>
      <p className={styles.alertText}>{message}</p>
      {notice !== null && (
        <p key={notice.key} ref={noticeRef} tabIndex={-1}>
          {notice.text}
        </p>
      )}
      {actions !== "none" && (
        <div className={styles.inline}>
          {actions === "all" && (
            <button type="button" className={styles.secondary} onClick={onCopy}>
              {CONFLICT_COPY.copy}
            </button>
          )}
          {actions === "all" && canKeep && (
            <button
              type="button"
              aria-disabled={unavailable}
              className={styles.secondary}
              onClick={() => {
                if (!busy) onKeep();
              }}
            >
              {CONFLICT_COPY.keep}
            </button>
          )}
          <button
            type="button"
            aria-disabled={unavailable}
            className={styles.secondary}
            onClick={() => {
              if (!busy) onLoad();
            }}
          >
            {CONFLICT_COPY.load}
          </button>
        </div>
      )}
    </div>
  );
}
