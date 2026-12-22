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
//
// [Preview] (story 8.8; EXPERIENCE.md action matrix) sits before Save, a
// secondary button. With nothing unsaved it opens the Preview of the saved
// version (a link, through the leave guard). With unsaved changes, or an
// earlier Save whose outcome is unknown, it asks [Save and preview] /
// [Cancel] first: Preview never shows unsaved edits. It is unavailable, with
// its reason shown beside it, for a Project never saved and for a Published
// one with nothing new to preview, and while a request runs.
//
// [Publish] / [Publish changes] (story 9.12; EXPERIENCE.md Action bar and
// the Publish gate order) sits between Preview and Save. It is the signal
// once everything is saved; with unsaved changes Save is, and Publish asks
// [Save and review publish] / [Cancel] first, never publishing unsaved
// edits. It is unavailable, with its reason, for a Project never saved, a
// Published one with nothing to publish, and while a request runs. One line
// holds the reasons of every unavailable button, each linked to it.
//
// [Jump to section] (refinement 2026-12-22) opens the bar while the nav is
// not a column: the bar is already sticky, so it needs no chrome of its own.
// On a phone it is an icon and the bar is two rows in every state (refinement
// 2026-12-22): the icon, the status or the reason, and Save; then Preview and
// Publish across the width. The DOM follows that order there, and the one row's
// order (Preview, Publish, Save) when wider, so Tab always moves as the eye
// does; the elements are keyed, so they move and are never made anew.
import { clsx } from "clsx";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type Ref,
} from "react";
import { SectionJump } from "@/components/section-nav/SectionNav";
import {
  BAR_ONE_ROW_QUERY,
  SIDEBAR_QUERY,
  useMediaQuery,
} from "@/lib/use-media-query";
import styles from "./ProjectEditor.module.scss";

/** EXPERIENCE.md copy. */
export const STATUS_UNSAVED = "Unsaved changes";
export const SAVING = "Saving…";
export const savedStatus = (time: string) => `Saved ${time}`;
/** Draft copy. */
export const SHOW_MESSAGE = "Show message";
/** EXPERIENCE.md copy. */
export const PREVIEW = "Preview";

/** What [Preview] does now. */
export type PreviewAction =
  /** Nothing unsaved: open the saved version's Preview. */
  | {
      readonly kind: "open";
      readonly href: string;
      onClick(event: MouseEvent<HTMLAnchorElement>): void;
    }
  /** Unsaved changes (or an unknown outcome): ask to save first. */
  | { readonly kind: "ask"; onAsk(): void }
  /** Nothing to preview; `reason` is shown beside it (empty while busy). */
  | { readonly kind: "unavailable"; readonly reason: string };

/** What [Publish] does now (lib/publish-flow.ts decides). */
export interface PublishBarAction {
  /** "Publish" or "Publish changes". */
  readonly label: string;
  readonly available: boolean;
  onPress(): void;
}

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
  readonly preview: PreviewAction;
  readonly publish: PublishBarAction;
  /** The reasons of the unavailable buttons, in one line; empty for none. */
  readonly reason: string;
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
  preview,
  publish,
  reason,
}: EditorActionsProps) {
  const { ref, fits } = useStickyBudget(placement);
  const sidebar = useMediaQuery(SIDEBAR_QUERY);
  const twoRows = !useMediaQuery(BAR_ONE_ROW_QUERY);
  const unavailable = saving || !canSave;
  const reasonId = useId();
  const describedBy = reason !== "" ? reasonId : undefined;
  const message = onShowMessage !== undefined && (
    <button
      key="message"
      type="button"
      className={styles.showMessage}
      onClick={onShowMessage}
    >
      {SHOW_MESSAGE}
    </button>
  );
  const open = (
    <div key="open" className={styles.openButtons}>
      {preview.kind === "open" ? (
        <Link
          href={preview.href}
          className={clsx(styles.previewAction, styles.secondary)}
          onClick={preview.onClick}
        >
          {PREVIEW}
        </Link>
      ) : (
        <button
          type="button"
          aria-disabled={preview.kind === "unavailable" ? true : undefined}
          aria-describedby={
            preview.kind === "unavailable" ? describedBy : undefined
          }
          className={clsx(styles.previewAction, styles.secondary)}
          onClick={() => {
            if (preview.kind === "ask") preview.onAsk();
          }}
        >
          {PREVIEW}
        </button>
      )}
      <button
        type="button"
        aria-disabled={publish.available ? undefined : true}
        aria-describedby={publish.available ? undefined : describedBy}
        className={clsx(
          styles.publishAction,
          publish.available && !dirty ? styles.primary : styles.secondary,
        )}
        onClick={() => {
          if (publish.available) publish.onPress();
        }}
      >
        {publish.label}
      </button>
    </div>
  );
  const save = (
    <button
      key="save"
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
  );
  return (
    <section
      ref={ref}
      aria-label="Editor actions"
      className={clsx(
        styles.actions,
        placement === "top" ? styles.actionsTop : styles.actionsBottom,
        twoRows && styles.actionsTwoRows,
        fits && styles.sticky,
      )}
    >
      {twoRows && message}
      {!sidebar && <SectionJump place="bar" className={styles.jump} />}
      <div className={styles.texts}>
        <p role="status" className={styles.status}>
          {status}
        </p>
        {reason !== "" && (
          <p id={reasonId} className={styles.previewReason}>
            {reason}
          </p>
        )}
      </div>
      {!twoRows && message}
      <div className={styles.actionButtons}>
        {twoRows ? [save, open] : [open, save]}
      </div>
    </section>
  );
}
