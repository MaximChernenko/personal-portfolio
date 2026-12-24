"use client";

// A CMS select (story 8.3 D18): Ariakit's select-only combobox with a
// listbox popover, styled as a Field input. Keyboard: Enter, Space and the
// arrows open it; arrows, Home, End and typeahead move; Enter or Space
// chooses; Escape closes without a change; focus returns to the trigger.
// The popover flips and shifts to stay in the viewport, rendered in place
// after its trigger (no portal). No native
// `<select>`, no injected styles (CSP): Ariakit positions it with inline
// style properties only.
import {
  Select as AriakitSelect,
  SelectItem,
  SelectPopover,
  SelectProvider,
  useSelectStore,
} from "@ariakit/react";
import { clsx } from "clsx";
import { CheckIcon, ChevronDownIcon } from "@/components/icons/Icons";
import { usePopupSide } from "@/lib/popup";
import styles from "./Select.module.scss";

export interface SelectOption<V extends string> {
  readonly value: V;
  readonly label: string;
}

export interface SelectProps<V extends string> {
  /** The trigger's DOM id (the field id, for focus and links). */
  readonly id: string;
  readonly labelledBy: string;
  readonly describedBy?: string;
  readonly invalid?: boolean;
  /** Publish requires the field (`aria-required`). */
  readonly required?: boolean;
  readonly options: readonly SelectOption<V>[];
  readonly value: V;
  onChange(value: V): void;
  readonly className?: string;
}

export function Select<V extends string>({
  id,
  labelledBy,
  describedBy,
  invalid = false,
  required = false,
  options,
  value,
  onChange,
  className,
}: SelectProps<V>) {
  const selected = options.find((option) => option.value === value);
  const select = useSelectStore({
    value: value as string,
    setValue: (next) => onChange(next as V),
    placement: "bottom-start",
  });
  const popup = usePopupSide(select);
  return (
    <SelectProvider store={select}>
      <AriakitSelect
        id={id}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        aria-required={required ? true : undefined}
        className={clsx(styles.trigger, className)}
      >
        <span className={styles.value}>{selected?.label ?? value}</span>
        <ChevronDownIcon />
      </AriakitSelect>
      {/* In place, not portaled: the list follows its trigger in the tab
          order, and no focusable aria-hidden sentinels are needed. */}
      <SelectPopover
        {...popup}
        gutter={4}
        sameWidth
        portal={false}
        unmountOnHide
        className={styles.popover}
      >
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className={styles.option}
          >
            <span className={styles.check}>
              {option.value === value && <CheckIcon />}
            </span>
            {option.label}
          </SelectItem>
        ))}
      </SelectPopover>
    </SelectProvider>
  );
}
