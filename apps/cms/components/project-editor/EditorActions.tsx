// The action bar (story 8.3; EXPERIENCE.md Action bar, DESIGN.md Action
// bar): the region "Editor actions" holding Save and the save status. Save
// is the signal plate while there are unsaved changes; while a Save runs it
// reads "Saving…" and is `aria-disabled` (still focusable), and a second
// press does nothing. The status is the editor's one polite live region,
// present from the moment the editor shows: "Unsaved changes" (once per
// dirty cycle: the text stays the same while unsaved) and "Saved HH:MM".
import { clsx } from "clsx";
import type { Ref } from "react";
import styles from "./ProjectEditor.module.scss";

/** EXPERIENCE.md copy. */
export const STATUS_UNSAVED = "Unsaved changes";
export const SAVING = "Saving…";
export const savedStatus = (time: string) => `Saved ${time}`;

export interface EditorActionsProps {
  readonly dirty: boolean;
  readonly saving: boolean;
  /** The status text; empty when there is nothing to say. */
  readonly status: string;
  onSave(): void;
  readonly saveRef?: Ref<HTMLButtonElement>;
}

export function EditorActions({
  dirty,
  saving,
  status,
  onSave,
  saveRef,
}: EditorActionsProps) {
  return (
    <section aria-label="Editor actions" className={styles.actions}>
      <button
        ref={saveRef}
        type="button"
        aria-disabled={saving ? true : undefined}
        className={clsx(dirty ? styles.primary : styles.secondary)}
        onClick={() => {
          if (!saving) onSave();
        }}
      >
        {saving ? SAVING : "Save"}
      </button>
      <p role="status" className={styles.status}>
        {status}
      </p>
    </section>
  );
}
