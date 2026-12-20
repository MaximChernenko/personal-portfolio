"use client";

// Drag-and-drop reordering of a list (refinement 2026-12-20; DESIGN.md
// "Reorderable lists"), on dnd kit, which the Technologies chips already
// use. Dragging starts only from an item's six-dot handle (`DragHandle`),
// with a mouse, a pen or a finger: the handle alone sets `touch-action:
// none`, so inputs, text selection and scrolling elsewhere are untouched.
// While dragging, a compact preview (the grip and the item's name) follows
// the pointer, the item itself stays in place dimmed, and a line marks
// where it will land; nothing animates (M0). Escape or a cancelled pointer
// drops it back. A drop is one `onMove(from, to)`, the same edit as the
// item's Reorder menu, which stays the keyboard, screen-reader and
// single-pointer path (WCAG 2.5.7): the handle is pointer-only and hidden
// from assistive tech.
//
// Each list is its own context: a nested list (a group's skills) drags only
// within itself and never starts its parent's drag. Items are keyed by
// their stable ids, so a move carries every value, state and association
// with the item.
import {
  closestCenter,
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
} from "@dnd-kit/core";
import { clsx } from "clsx";
import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { GripIcon } from "@/components/icons/Icons";
import styles from "./ReorderList.module.scss";

/** Draft copy. */
export const REORDER_COPY = {
  handle: "Drag to reorder",
  pickedUp: (name: string) => `Picked up ${name}.`,
  over: (name: string, target: string) => `${name} is over ${target}.`,
  notOver: (name: string) => `${name} is no longer over a position.`,
  dropped: (name: string, target: string) =>
    `${name} was moved to the place of ${target}.`,
  droppedBack: (name: string) => `${name} was dropped back.`,
  cancelled: (name: string) => `Moving ${name} was cancelled.`,
} as const;

const IdsContext = createContext<readonly string[]>([]);

// The item under the pointer; between items (in a gap), the nearest one.
const collision: CollisionDetection = (args) => {
  const within = pointerWithin(args);
  return within.length > 0 ? within : closestCenter(args);
};

export interface ReorderListProps {
  /** The items' stable ids, in order. */
  readonly ids: readonly string[];
  /** One move, as `moveEntry` makes it: the item at `from` goes to `to`. */
  onMove(from: number, to: number): void;
  /** An item's name, for the preview and the announcements. */
  nameOf(id: string): string;
  readonly children: ReactNode;
}

export function ReorderList({
  ids,
  onMove,
  nameOf,
  children,
}: ReorderListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );
  const [active, setActive] = useState<string | null>(null);
  const name = (id: string | number) => nameOf(String(id));
  const announcements: Announcements = {
    onDragStart: ({ active: item }) => REORDER_COPY.pickedUp(name(item.id)),
    onDragOver: ({ active: item, over }) =>
      over === null
        ? REORDER_COPY.notOver(name(item.id))
        : REORDER_COPY.over(name(item.id), name(over.id)),
    onDragEnd: ({ active: item, over }) =>
      over === null || over.id === item.id
        ? REORDER_COPY.droppedBack(name(item.id))
        : REORDER_COPY.dropped(name(item.id), name(over.id)),
    onDragCancel: ({ active: item }) => REORDER_COPY.cancelled(name(item.id)),
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      accessibility={{ announcements, restoreFocus: false }}
      onDragStart={({ active: item }) => setActive(String(item.id))}
      onDragCancel={() => setActive(null)}
      onDragEnd={({ active: item, over }) => {
        setActive(null);
        if (over === null) return;
        const from = ids.indexOf(String(item.id));
        const to = ids.indexOf(String(over.id));
        if (from !== -1 && to !== -1 && from !== to) onMove(from, to);
      }}
    >
      <IdsContext value={ids}>{children}</IdsContext>
      {active !== null &&
        createPortal(
          // The preview starts on the handle and follows the pointer; no
          // drop animation (M0).
          <DragOverlay dropAnimation={null}>
            <div className={styles.preview}>
              <GripIcon />
              <span className={styles.previewName}>{name(active)}</span>
            </div>
          </DragOverlay>,
          document.body,
        )}
    </DndContext>
  );
}

/** Where a dragged item would land, relative to this one. */
export type DropEdge = "before" | "after";

export interface ReorderItem {
  /** Sets the item's node, the drop target (pass it as `ref`). */
  readonly setNode: (node: HTMLElement | null) => void;
  /** This item is being dragged. */
  readonly dragging: boolean;
  /** The dragged item would land before or after this one. */
  readonly edge: DropEdge | null;
}

/**
 * One item of a `ReorderList`. It changes only when the drag starts, ends
 * or moves over another item, never on every pointer move, so an item with
 * a large form inside stays cheap to drag over.
 */
export function useReorderItem(id: string): ReorderItem {
  const ids = useContext(IdsContext);
  const { setNodeRef, active, isOver } = useDroppable({ id });
  const from = active === null ? -1 : ids.indexOf(String(active.id));
  const at = ids.indexOf(id);
  return {
    setNode: setNodeRef,
    dragging: active !== null && active.id === id,
    edge:
      isOver && from !== -1 && from !== at
        ? from < at
          ? "after"
          : "before"
        : null,
  };
}

/** The line that marks where the dragged item lands (inside the item). */
export function DropIndicator({ edge }: { readonly edge: DropEdge | null }) {
  if (edge === null) return null;
  return (
    <span
      aria-hidden="true"
      className={clsx(
        styles.indicator,
        edge === "before" ? styles.before : styles.after,
      )}
    />
  );
}

export interface DragHandleProps {
  /** The item's id in its `ReorderList`. */
  readonly id: string;
  /** Nothing to reorder (a single item): shown, but unavailable. */
  readonly disabled?: boolean;
  readonly className?: string;
}

/**
 * The six-dot handle, the only place a drag starts. Pointer-only and
 * `aria-hidden`: the item's Reorder menu is the accessible path.
 */
export function DragHandle({
  id,
  disabled = false,
  className,
}: DragHandleProps) {
  const { setNodeRef, setActivatorNodeRef, listeners } = useDraggable({
    id,
    disabled,
  });
  return (
    <span
      ref={(node) => {
        setNodeRef(node);
        setActivatorNodeRef(node);
      }}
      aria-hidden="true"
      title={disabled ? undefined : REORDER_COPY.handle}
      data-disabled={disabled ? "true" : undefined}
      className={clsx(styles.handle, className)}
      {...(disabled ? {} : listeners)}
    >
      <GripIcon />
    </span>
  );
}
