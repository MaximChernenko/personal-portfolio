"use client";

// An entry's actions (story 13.3): its reorder menu (Move to start /
// earlier / later / to end, the Technologies chips' pattern, the keyboard,
// screen-reader and single-pointer path beside dragging by the handle) and
// [Remove]. The menu button names the entry and its position; focus stays
// on it after a move.
import { MenuButton, MenuItem, MenuProvider } from "@ariakit/react";
import { ActionMenu } from "@/components/action-menu/ActionMenu";
import type { Locale, RichText } from "@portfolio/contracts";
import type {
  Collection,
  ProfileForm,
  ProfileFormValue,
} from "@/lib/profile-form";
import styles from "./ProfileSections.module.scss";

/** Draft copy. */
export const ENTRY_COPY = {
  reorder: (name: string, position: number, count: number) =>
    `${name}, ${position} of ${count}. Reorder`,
  remove: "Remove",
  removeName: (name: string) => `Remove ${name}`,
  moveFirst: "Move to start",
  moveEarlier: "Move earlier",
  moveLater: "Move later",
  moveLast: "Move to end",
} as const;

/** What every section receives from the Profile editor. */
export interface SectionProps {
  readonly form: ProfileForm;
  readonly errors: ReadonlyMap<string, string>;
  /** The missing Ukrainian inputs, by key (story 18.2). */
  readonly missing: ReadonlySet<string>;
  /** Each localized field's shown Locale, by field (default English). */
  readonly locales: Readonly<Record<string, Locale>>;
  onLocale(field: string, locale: Locale): void;
  /** One input's new value. */
  onValue(key: string, value: ProfileFormValue): void;
  onRichText(key: string, value: RichText): void;
  /** A structural edit (add, remove, move), then what to focus. */
  onEdit(edit: (form: ProfileForm) => ProfileForm, focus: string | null): void;
  /** Shows a field's Locale and focuses its control. */
  onReveal(field: string): void;
  /** Each section's expanded card, by entry id (none: all collapsed). */
  readonly expanded: Readonly<Partial<Record<Collection, string>>>;
  /** A card's toggle: expands it (collapsing the other) or collapses it. */
  onToggle(collection: Collection, id: string): void;
  /** Expands a card (an added entry), collapsing the one open before. */
  onExpand(collection: Collection, id: string): void;
}

export interface EntryActionsProps {
  /** The menu button's DOM id (focus returns here after a move). */
  readonly id: string;
  /** The entry's name, e.g. "Experience 2 (Lead Engineer)". */
  readonly name: string;
  readonly index: number;
  readonly count: number;
  onMove(to: number): void;
  onRemove(): void;
}

export function EntryActions({
  id,
  name,
  index,
  count,
  onMove,
  onRemove,
}: EntryActionsProps) {
  const first = index === 0;
  const last = index === count - 1;
  return (
    <div className={styles.entryActions}>
      {count > 1 && (
        <MenuProvider placement="bottom-end">
          <MenuButton
            id={id}
            aria-label={ENTRY_COPY.reorder(name, index + 1, count)}
            className={styles.action}
          >
            Reorder
          </MenuButton>
          <ActionMenu className={styles.menu}>
            <MenuItem
              className={styles.menuItem}
              disabled={first}
              accessibleWhenDisabled
              onClick={() => onMove(0)}
            >
              {ENTRY_COPY.moveFirst}
            </MenuItem>
            <MenuItem
              className={styles.menuItem}
              disabled={first}
              accessibleWhenDisabled
              onClick={() => onMove(index - 1)}
            >
              {ENTRY_COPY.moveEarlier}
            </MenuItem>
            <MenuItem
              className={styles.menuItem}
              disabled={last}
              accessibleWhenDisabled
              onClick={() => onMove(index + 1)}
            >
              {ENTRY_COPY.moveLater}
            </MenuItem>
            <MenuItem
              className={styles.menuItem}
              disabled={last}
              accessibleWhenDisabled
              onClick={() => onMove(count - 1)}
            >
              {ENTRY_COPY.moveLast}
            </MenuItem>
          </ActionMenu>
        </MenuProvider>
      )}
      <button
        type="button"
        aria-label={ENTRY_COPY.removeName(name)}
        className={styles.action}
        onClick={onRemove}
      >
        {ENTRY_COPY.remove}
      </button>
    </div>
  );
}
