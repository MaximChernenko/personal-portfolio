// The CMS checkbox (story 8.3; DESIGN.md Checkbox): a native checkbox, so
// its semantics, label click, Space and form behaviour stay the browser's,
// drawn as a 22px box with a 2px `line-strong` edge on `surface-sunken`,
// checked as an `ink` fill with a `surface` check; the row (≥ 44px tall,
// as wide as the box and its label, never stretched by its parent) is the
// target and carries the focus ring.
import { clsx } from "clsx";
import type { ReactNode } from "react";
import styles from "./Checkbox.module.scss";

export interface CheckboxProps {
  readonly id: string;
  readonly checked: boolean;
  onChange(checked: boolean): void;
  readonly children: ReactNode;
  readonly describedBy?: string;
  /** It must be checked and is not (`aria-invalid`). */
  readonly invalid?: boolean;
  /** Plain `body` text, for a statement instead of a field's name. */
  readonly plain?: boolean;
  readonly className?: string;
}

export function Checkbox({
  id,
  checked,
  onChange,
  children,
  describedBy,
  invalid = false,
  plain = false,
  className,
}: CheckboxProps) {
  return (
    <label htmlFor={id} className={clsx(styles.row, className)}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        onChange={(event) => onChange(event.target.checked)}
        className={styles.input}
      />
      <span className={styles.box} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" focusable="false">
          <path
            d="M5 12l5 5 9-10"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="square"
          />
        </svg>
      </span>
      <span className={clsx(styles.label, plain && styles.plain)}>
        {children}
      </span>
    </label>
  );
}
