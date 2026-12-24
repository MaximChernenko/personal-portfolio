"use client";

// The technologies chips input (story 8.3 UX upgrade). Each technology is a
// chip with a stable identity; chips wrap onto rows. Add with Enter or
// [Add] (Enter never submits the Project form), one name or several
// separated by commas (lib/technologies.ts); [Add] is disabled while the
// input holds no entry. Remove with the chip's ×.
// Reorder by dragging a chip (mouse, or touch after a short press; dnd kit)
// or, without dragging, from the chip's menu: Move to start / earlier /
// later / to end. That menu is the keyboard, screen-reader and
// single-pointer path (WCAG 2.5.7); focus stays on the moved chip. A
// duplicate is refused ignoring case, as the contract compares names.
import { MenuButton, MenuItem, MenuProvider } from "@ariakit/react";
import { ActionMenu } from "@/components/action-menu/ActionMenu";
import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { clsx } from "clsx";
import { useEffect, useId, useRef, useState } from "react";
import { CloseIcon, GripIcon } from "@/components/icons/Icons";
import { technologyChip, type TechnologyChip } from "@/lib/project-form";
import {
  ADD_COPY,
  planTechnologyAdd,
  technologyEntries,
} from "@/lib/technologies";
import styles from "./TechnologiesInput.module.scss";

/** Draft copy. */
export const TECHNOLOGIES_COPY = {
  addLabel: "Add a technology",
  add: "Add",
  empty: "No technologies yet.",
  reorder: (name: string, position: number, count: number) =>
    `${name}, ${position} of ${count}. Reorder`,
  remove: (name: string) => `Remove ${name}`,
  moveFirst: "Move to start",
  moveEarlier: "Move earlier",
  moveLater: "Move later",
  moveLast: "Move to end",
  duplicate: ADD_COPY.duplicate,
  tooLong: ADD_COPY.tooLong,
  full: ADD_COPY.full,
} as const;

export interface TechnologiesInputProps {
  /** The add input's DOM id (the field id, for focus and links). */
  readonly id: string;
  readonly labelledBy: string;
  readonly describedBy?: string;
  readonly invalid?: boolean;
  readonly value: readonly TechnologyChip[];
  onChange(value: readonly TechnologyChip[]): void;
}

const menuButtonId = (chip: TechnologyChip) => `${chip.id}-menu`;

export function TechnologiesInput({
  id,
  labelledBy,
  describedBy,
  invalid = false,
  value,
  onChange,
}: TechnologiesInputProps) {
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const messageId = useId();
  // What to focus once the list has re-rendered: a chip's menu button id,
  // or the add input.
  const pendingFocus = useRef<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
  );

  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (target !== null) document.getElementById(target)?.focus();
  }, [value]);

  const canAdd = technologyEntries(draft).length > 0;

  /** Adds every valid entry; refused ones stay in the input, explained. */
  function add(fromButton: boolean) {
    if (!canAdd) return;
    const plan = planTechnologyAdd(
      draft,
      value.map((chip) => chip.name),
    );
    setDraft(plan.remaining);
    setMessage(plan.message);
    if (plan.added.length === 0) return;
    // [Add] turns disabled once the input is empty: keep focus in the input.
    if (fromButton && plan.remaining === "") pendingFocus.current = id;
    onChange([...value, ...plan.added.map(technologyChip)]);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= value.length || to === from) return;
    pendingFocus.current = menuButtonId(value[from]!);
    onChange(arrayMove([...value], from, to));
  }

  function remove(index: number) {
    const next = value[index + 1] ?? value[index - 1];
    pendingFocus.current = next === undefined ? id : menuButtonId(next);
    setMessage(null);
    onChange(value.filter((_, at) => at !== index));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (over === null || active.id === over.id) return;
    const from = value.findIndex((chip) => chip.id === active.id);
    const to = value.findIndex((chip) => chip.id === over.id);
    if (from !== -1 && to !== -1) onChange(arrayMove([...value], from, to));
  }

  const nameOf = (chipId: string | number) =>
    value.find((chip) => chip.id === chipId)?.name ?? "the technology";

  const inputDescribedBy =
    [describedBy, message === null ? undefined : messageId]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className={styles.root}>
      {value.length === 0 ? (
        <p className={styles.empty}>{TECHNOLOGIES_COPY.empty}</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={{
            announcements: {
              onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
              onDragOver: ({ active, over }) =>
                over === null
                  ? `${nameOf(active.id)} is no longer over a position.`
                  : `${nameOf(active.id)} is over ${nameOf(over.id)}.`,
              onDragEnd: ({ active, over }) =>
                over === null
                  ? `${nameOf(active.id)} was dropped back.`
                  : `${nameOf(active.id)} was moved to the place of ${nameOf(over.id)}.`,
              onDragCancel: ({ active }) =>
                `Moving ${nameOf(active.id)} was cancelled.`,
            },
          }}
        >
          <SortableContext
            items={value.map((chip) => chip.id)}
            strategy={rectSortingStrategy}
          >
            <ul aria-labelledby={labelledBy} className={styles.chips}>
              {value.map((chip, index) => (
                <Chip
                  key={chip.id}
                  chip={chip}
                  index={index}
                  count={value.length}
                  onMove={(to) => move(index, to)}
                  onRemove={() => remove(index)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <div className={styles.addRow}>
        <div className={clsx(styles.addControl, invalid && styles.invalid)}>
          <input
            id={id}
            type="text"
            autoComplete="off"
            aria-label={TECHNOLOGIES_COPY.addLabel}
            aria-describedby={inputDescribedBy}
            aria-invalid={invalid || message !== null ? true : undefined}
            value={draft}
            className={styles.addInput}
            onChange={(event) => {
              setDraft(event.target.value);
              setMessage(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                // Adds the technology; never submits the Project form.
                event.preventDefault();
                add(false);
              }
            }}
          />
        </div>
        <button
          type="button"
          className={styles.addButton}
          disabled={!canAdd}
          onClick={() => add(true)}
        >
          {TECHNOLOGIES_COPY.add}
        </button>
      </div>
      <p id={messageId} className={styles.message} aria-live="polite">
        {message}
      </p>
    </div>
  );
}

function Chip({
  chip,
  index,
  count,
  onMove,
  onRemove,
}: {
  readonly chip: TechnologyChip;
  readonly index: number;
  readonly count: number;
  onMove(to: number): void;
  onRemove(): void;
}) {
  const { setNodeRef, listeners, transform, isDragging } = useSortable({
    id: chip.id,
  });
  const first = index === 0;
  const last = index === count - 1;
  return (
    <li
      ref={setNodeRef}
      // Only the transform: no transition (M0).
      style={{ transform: CSS.Translate.toString(transform) }}
      className={clsx(styles.chip, isDragging && styles.dragging)}
      {...listeners}
    >
      <span className={styles.grip}>
        <GripIcon />
      </span>
      <MenuProvider placement="bottom-start">
        <MenuButton
          id={menuButtonId(chip)}
          aria-label={TECHNOLOGIES_COPY.reorder(chip.name, index + 1, count)}
          className={styles.name}
        >
          {chip.name}
        </MenuButton>
        <ActionMenu className={styles.menu}>
          <MenuItem
            className={styles.menuItem}
            disabled={first}
            accessibleWhenDisabled
            onClick={() => onMove(0)}
          >
            {TECHNOLOGIES_COPY.moveFirst}
          </MenuItem>
          <MenuItem
            className={styles.menuItem}
            disabled={first}
            accessibleWhenDisabled
            onClick={() => onMove(index - 1)}
          >
            {TECHNOLOGIES_COPY.moveEarlier}
          </MenuItem>
          <MenuItem
            className={styles.menuItem}
            disabled={last}
            accessibleWhenDisabled
            onClick={() => onMove(index + 1)}
          >
            {TECHNOLOGIES_COPY.moveLater}
          </MenuItem>
          <MenuItem
            className={styles.menuItem}
            disabled={last}
            accessibleWhenDisabled
            onClick={() => onMove(count - 1)}
          >
            {TECHNOLOGIES_COPY.moveLast}
          </MenuItem>
        </ActionMenu>
      </MenuProvider>
      <button
        type="button"
        aria-label={TECHNOLOGIES_COPY.remove(chip.name)}
        className={styles.remove}
        onClick={onRemove}
      >
        <CloseIcon />
      </button>
    </li>
  );
}
