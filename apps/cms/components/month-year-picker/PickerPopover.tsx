"use client";

// What the date pickers share (story 14.2, from story 8.3's month picker):
// the Field-frame trigger naming the chosen date, the raised popover it
// opens, and [Clear date]. Escape closes without a change and focus returns
// to the trigger. Tab and Shift+Tab stay in the popover, from its last control
// to its first (the APG's date picker dialog; story 19.2): focus opens on the
// grid, after the steps and the title in the order, so a forward Tab would
// otherwise leave, and close, without ever reaching them. A press outside
// still closes it. When the popover changes its view (days, months, years),
// focus moves to the new view's target, since the pressed control is gone.
// The popover flips and shifts to stay in the viewport (Ariakit, inline
// style only) and renders in place, after its trigger.
import {
  Popover,
  PopoverDisclosure,
  usePopoverStore,
  useStoreState,
} from "@ariakit/react";
import { clsx } from "clsx";
import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { CalendarIcon } from "@/components/icons/Icons";
import { Held } from "@/components/held/Held";
import { focusFor } from "@/lib/focus";
import { usePopupSide } from "@/lib/popup";
import { PICKER_COPY } from "./CalendarGrids";
import styles from "./MonthYearPicker.module.scss";

/** What every date picker takes, besides its value. */
export interface PickerProps {
  /** The trigger's DOM id (the field id, for focus and links). */
  readonly id: string;
  readonly labelledBy: string;
  readonly describedBy?: string;
  readonly invalid?: boolean;
  /** The popover's name, e.g. "Start date". */
  readonly label: string;
}

export interface PickerPopoverProps extends PickerProps {
  /** The chosen date in words, or `null`. */
  readonly text: string | null;
  readonly placeholder: string;
  /** Which grid is shown; a change moves focus to `initialFocus`. */
  readonly view: string;
  /** Every opening starts on the chosen date again. */
  onOpen(): void;
  onClear(): void;
  readonly className?: string;
  children(
    close: () => void,
    initialFocus: RefObject<HTMLButtonElement | null>,
  ): ReactNode;
}

/**
 * Tab from the last control goes to the first, and back. The page behind is
 * inert, so without this it would go to the browser's own controls. Every
 * control here is a button; a grid's roving tab index leaves one in the order.
 */
function keepTabInside(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab" || event.ctrlKey || event.metaKey) return;
  const controls = [...event.currentTarget.querySelectorAll("button")].filter(
    ({ tabIndex }) => tabIndex === 0,
  );
  const ends = [controls.at(0), controls.at(-1)];
  const [to, from] = event.shiftKey ? ends.reverse() : ends;
  if (event.target !== from) return;
  event.preventDefault();
  focusFor(to);
}

export function PickerPopover({
  id,
  labelledBy,
  describedBy,
  invalid = false,
  label,
  text,
  placeholder,
  view,
  onOpen,
  onClear,
  className,
  children,
}: PickerPopoverProps) {
  const popover = usePopoverStore({ placement: "bottom-start" });
  const open = useStoreState(popover, "open");
  const initialFocus = useRef<HTMLButtonElement>(null);
  const shownView = useRef(view);

  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    if (open) focusFor(initialFocus.current);
  }, [view, open]);

  return (
    <>
      <PopoverDisclosure
        store={popover}
        id={id}
        // Named by the label and the shown value, so the visible text is
        // part of the name (WCAG 2.5.3): "Start date March 2021".
        aria-labelledby={`${labelledBy} ${id}-value`}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        className={styles.trigger}
        onClick={onOpen}
      >
        <span
          id={`${id}-value`}
          className={clsx(styles.value, text === null && styles.placeholder)}
        >
          {text ?? placeholder}
        </span>
        <CalendarIcon />
      </PopoverDisclosure>
      <Popover
        store={popover}
        {...usePopupSide(popover)}
        unmountOnHide
        gutter={4}
        // The page behind is inert, but stays undimmed and free to scroll.
        modal
        onKeyDown={keepTabInside}
        portal={false}
        backdrop={false}
        preventBodyScroll={false}
        aria-label={label}
        className={clsx(styles.popover, className)}
        initialFocus={initialFocus}
      >
        <Held held={!open}>
          {children(() => popover.hide(), initialFocus)}
          {text !== null && (
            <div className={styles.footer}>
              <button
                type="button"
                className={styles.clear}
                onClick={() => {
                  onClear();
                  popover.hide();
                }}
              >
                {PICKER_COPY.clear}
              </button>
            </div>
          )}
        </Held>
      </Popover>
    </>
  );
}
