"use client";

// The item actions (story 12.1; EXPERIENCE.md "Item actions"): Unpublish and
// Delete at the end of the editor, apart from the authoring actions, as
// neutral buttons with a one-line consequence each. An action that cannot
// run stays focusable (`aria-disabled`) and is described by its reason. The
// confirmations and what the requests end in are the editor's.
import { useId } from "react";
import {
  DELETE_COPY,
  ITEM_ACTIONS_TITLE,
  UNPUBLISH_COPY,
  type ItemAction,
  type ItemActions as Actions,
} from "@/lib/removal-flow";
import styles from "./ProjectEditor.module.scss";

export interface ItemActionsProps {
  readonly actions: Actions;
  onUnpublish(): void;
  onDelete(): void;
}

export function ItemActions({
  actions,
  onUnpublish,
  onDelete,
}: ItemActionsProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={styles.itemActions}>
      <h2 id={headingId} className={styles.itemActionsTitle}>
        {ITEM_ACTIONS_TITLE}
      </h2>
      {actions.unpublish !== null && (
        <Action
          label={UNPUBLISH_COPY.action}
          hint={UNPUBLISH_COPY.hint}
          action={actions.unpublish}
          onPress={onUnpublish}
        />
      )}
      <Action
        label={DELETE_COPY.action}
        hint={DELETE_COPY.hint}
        action={actions.delete}
        onPress={onDelete}
      />
    </section>
  );
}

function Action({
  label,
  hint,
  action,
  onPress,
}: {
  readonly label: string;
  readonly hint: string;
  readonly action: ItemAction;
  onPress(): void;
}) {
  const hintId = useId();
  const unavailable = action.kind === "unavailable";
  return (
    <div className={styles.stateAction}>
      <button
        type="button"
        aria-disabled={unavailable ? true : undefined}
        aria-describedby={hintId}
        className={styles.secondary}
        onClick={() => {
          if (!unavailable) onPress();
        }}
      >
        {label}
      </button>
      <p id={hintId} className={styles.hint}>
        {action.kind === "unavailable" && action.reason !== ""
          ? action.reason
          : hint}
      </p>
    </div>
  );
}
