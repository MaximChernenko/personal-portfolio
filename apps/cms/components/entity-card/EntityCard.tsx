"use client";

// A collapsible card for one entry of a repeatable section (refinement
// 2026-12-20; DESIGN.md "Entity card", EXPERIENCE.md "Repeatable entries"):
// the Profile's Experience entries, Skills groups and Education entries, and
// later any repeatable entity (Case Study sections, ADRs). The header is
// always shown: the drag handle, the disclosure toggle (a heading holding a
// button with `aria-expanded`, its chevron and the entry's title), the
// summary line, the error count and the entry's actions. The body holds the
// fields and stays mounted while collapsed (`hidden`), so every value, rich
// text history, caret and Locale choice survives collapsing. Which card is
// expanded is the section's state (one at most), keyed by the entry's
// stable id; the card only reports the toggle. It must sit in a
// `ReorderList`: its six-dot handle drags it there.
//
// While the entry has errors, the card shows them in every state, expanded
// or not: an `error` edge and "N fields to fix" in words, which the toggle
// names in its description. The count is not a live region: it changes as
// the Owner fixes fields, without announcing each change.
import { clsx } from "clsx";
import type { ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "@/components/icons/Icons";
import {
  DragHandle,
  DropIndicator,
  useReorderItem,
} from "@/components/reorder-list/ReorderList";
import styles from "./EntityCard.module.scss";

/** Draft copy: the card's error count. */
export const fieldsToFix = (count: number) =>
  `${count} field${count === 1 ? "" : "s"} to fix`;

export interface EntityCardProps {
  /** The toggle's DOM id: focus lands here after a neighbour is removed. */
  readonly id: string;
  readonly title: string;
  /** One line under the title: what the collapsed card stands for. */
  readonly summary: string;
  readonly expanded: boolean;
  onToggle(): void;
  /** The entry's fields with an error now (0: none). */
  readonly errorCount: number;
  /** The entry's stable id in its `ReorderList`. */
  readonly entryId: string;
  /** More than one entry: the handle can drag (else shown unavailable). */
  readonly reorderable: boolean;
  /** The entry's actions: its Reorder menu and [Remove]. */
  readonly actions: ReactNode;
  readonly children: ReactNode;
}

export function EntityCard({
  id,
  title,
  summary,
  expanded,
  onToggle,
  errorCount,
  entryId,
  reorderable,
  actions,
  children,
}: EntityCardProps) {
  const { setNode, dragging, edge } = useReorderItem(entryId);
  const bodyId = `${id}-body`;
  const summaryId = `${id}-summary`;
  const errorsId = `${id}-errors`;
  const invalid = errorCount > 0;
  return (
    <li
      ref={setNode}
      className={clsx(
        styles.card,
        expanded && styles.expanded,
        invalid && styles.invalid,
        dragging && styles.dragging,
      )}
    >
      <DropIndicator edge={edge} />
      <div className={styles.head}>
        <div className={styles.headRow}>
          <div className={styles.handle}>
            <DragHandle id={entryId} disabled={!reorderable} />
          </div>
          <div className={styles.titleBlock}>
            <h3 className={styles.heading}>
              <button
                id={id}
                type="button"
                aria-expanded={expanded}
                aria-controls={bodyId}
                aria-describedby={clsx(summaryId, invalid && errorsId)}
                className={styles.toggle}
                onClick={onToggle}
              >
                <span className={styles.chevron}>
                  {expanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
                </span>
                <span className={styles.title}>{title}</span>
              </button>
            </h3>
            <p id={summaryId} className={styles.summary}>
              {summary}
            </p>
          </div>
          <div className={styles.controls}>
            {invalid && (
              <p id={errorsId} className={styles.errors}>
                {fieldsToFix(errorCount)}
              </p>
            )}
            {actions}
          </div>
        </div>
      </div>
      <div id={bodyId} hidden={!expanded} className={styles.body}>
        {children}
      </div>
    </li>
  );
}
