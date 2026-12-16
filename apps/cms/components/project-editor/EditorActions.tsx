"use client";

// The action bar (story 8.3; EXPERIENCE.md Action bar, DESIGN.md Action
// bar; UX upgrade: compact). The region "Editor actions" holds the save
// status, Save and, while a Save failure, conflict, expiry or validation
// message is showing, [Show message], which brings that message into view
// and focus (it may be far above a bottom bar). Save is the signal plate
// while there are unsaved changes. It is unavailable (`aria-disabled`,
// drawn disabled, a press does nothing) when there is nothing to save (a
// pristine new Project, no changes, all changes reverted, or right after a
// confirmed Save) and while a Save runs, when it reads "Saving…". It stays
// available while an earlier Save's outcome is unknown, so that recovery
// is never blocked. `aria-disabled`, not `disabled`: Save keeps keyboard
// focus when it turns unavailable after a Save. The status is the editor's one polite live region: "Unsaved
// changes" (once per dirty cycle) and "Saved HH:MM".
//
// Desktop: a slim strip under the header, sticky at the top. Below 720px:
// a compact bar sticky at the bottom, above the safe area. Sticky only
// within the sticky-chrome budget (25% of the viewport height, measured),
// and on touch devices not while a text field has focus (the on-screen
// keyboard); otherwise it sits in the flow. Its measured height becomes
// the page's scroll padding, so a focused control never hides under it.
import { clsx } from "clsx";
import { useEffect, useRef, useState, type Ref } from "react";
import styles from "./ProjectEditor.module.scss";

/** EXPERIENCE.md copy. */
export const STATUS_UNSAVED = "Unsaved changes";
export const SAVING = "Saving…";
export const savedStatus = (time: string) => `Saved ${time}`;
/** Draft copy. */
export const SHOW_MESSAGE = "Show message";

/** The share of the viewport height all sticky chrome may use. */
const STICKY_BUDGET = 0.25;

export interface EditorActionsProps {
  readonly placement: "top" | "bottom";
  readonly dirty: boolean;
  /** Whether a Save has something to do: changes, or a recovery. */
  readonly canSave: boolean;
  readonly saving: boolean;
  /** The status text; empty when there is nothing to say. */
  readonly status: string;
  onSave(): void;
  readonly saveRef?: Ref<HTMLButtonElement>;
  /** Present while a message about the last Save is showing. */
  readonly onShowMessage?: () => void;
}

/** Sticky while the bar fits the budget; publishes its height as padding. */
function useStickyBudget(placement: "top" | "bottom") {
  const ref = useRef<HTMLElement>(null);
  const [fits, setFits] = useState(true);
  useEffect(() => {
    const bar = ref.current;
    if (bar === null) return;
    const root = document.documentElement;
    const property =
      placement === "top" ? "--cms-sticky-top" : "--cms-sticky-bottom";
    const measure = () => {
      const height = bar.getBoundingClientRect().height;
      const ok = height <= window.innerHeight * STICKY_BUDGET;
      setFits(ok);
      root.style.setProperty(property, ok ? `${Math.ceil(height)}px` : "0px");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      root.style.removeProperty(property);
    };
  }, [placement]);
  return { ref, fits };
}

export function EditorActions({
  placement,
  dirty,
  canSave,
  saving,
  status,
  onSave,
  saveRef,
  onShowMessage,
}: EditorActionsProps) {
  const { ref, fits } = useStickyBudget(placement);
  const unavailable = saving || !canSave;
  return (
    <section
      ref={ref}
      aria-label="Editor actions"
      className={clsx(
        styles.actions,
        placement === "top" ? styles.actionsTop : styles.actionsBottom,
        fits && styles.sticky,
      )}
    >
      <p role="status" className={styles.status}>
        {status}
      </p>
      {onShowMessage !== undefined && (
        <button
          type="button"
          className={styles.showMessage}
          onClick={onShowMessage}
        >
          {SHOW_MESSAGE}
        </button>
      )}
      <button
        ref={saveRef}
        type="button"
        aria-disabled={unavailable ? true : undefined}
        className={clsx(styles.save, dirty ? styles.primary : styles.secondary)}
        onClick={() => {
          if (!unavailable) onSave();
        }}
      >
        {saving ? SAVING : "Save"}
      </button>
    </section>
  );
}
