"use client";

// One repeatable section of a Project (story 14.2): key decisions, evidence
// rows or ADRs as collapsible cards in a reorderable list, with the
// behaviour of EXPERIENCE.md "Repeatable entries". The section's fields come
// from `children`, called with an entry's id.
//
// A card's body is mounted when the card is first opened and stays mounted
// afterwards (`hidden` while collapsed), so a Project with many ADRs does
// not start eight rich-text editors for each, and an opened card keeps its
// undo history, caret and Locale choices.
import { useState, type ReactNode } from "react";
import { EntityCard } from "@/components/entity-card/EntityCard";
import { EntryActions } from "@/components/profile-editor/EntryActions";
import { ReorderList } from "@/components/reorder-list/ReorderList";
import { EditorSection } from "@/components/section-nav/EditorSection";
import { errorsWithin } from "@/lib/live-errors";
import {
  addEntry,
  ENTRY_LIMITS,
  entryKey,
  entryName,
  entrySummary,
  entryTitle,
  moveEntry,
  removeEntry,
  type EntryKey,
  type EntryValue,
  type ProjectCollection,
  type ProjectForm,
} from "@/lib/project-form";
import type { Locale } from "@portfolio/contracts";
import { inputId } from "./EditorField";
import editor from "./ProjectEditor.module.scss";
import styles from "./ProjectSections.module.scss";

/** What every section receives from the Project editor. */
export interface ProjectSectionProps {
  readonly form: ProjectForm;
  readonly errors: ReadonlyMap<string, string>;
  /** The missing Ukrainian inputs, by key (story 18.2). */
  readonly missing: ReadonlySet<string>;
  /** The permanent ADR numbers, by ADR id. */
  readonly numbers: Readonly<Record<string, number>>;
  /** Each localized field's shown Locale, by field (default English). */
  readonly locales: Readonly<Record<string, Locale>>;
  onLocale(field: string, locale: Locale): void;
  onValue(key: EntryKey, value: EntryValue): void;
  /** A structural edit (add, remove, move), then what to focus. */
  onEdit(edit: (form: ProjectForm) => ProjectForm, focus: string | null): void;
  /** Shows a field (its Locale) and focuses its control. */
  onReveal(field: string): void;
  /** Each section's one expanded card, by entry id. */
  readonly expanded: Readonly<Partial<Record<ProjectCollection, string>>>;
  onToggle(collection: ProjectCollection, id: string): void;
  onExpand(collection: ProjectCollection, id: string): void;
}

export interface EntrySectionProps extends ProjectSectionProps {
  readonly collection: ProjectCollection;
  readonly copy: {
    readonly heading: string;
    readonly hint: string;
    readonly empty: string;
    readonly add: string;
    readonly full: string;
  };
  /** The unit a new entry's focus goes to, e.g. `title-en`. */
  readonly firstUnit: string;
  children(id: string): ReactNode;
}

export function EntrySection({
  collection,
  copy,
  firstUnit,
  form,
  errors,
  numbers,
  onEdit,
  expanded,
  onToggle,
  onExpand,
  children,
}: EntrySectionProps) {
  const ids = form[collection];
  const full = ids.length >= ENTRY_LIMITS[collection];
  const headingId = `project-${collection}-heading`;
  const addId = inputId(collection);
  const cardId = (id: string) => inputId(entryKey(collection, id, "card"));
  const menuId = (id: string) => inputId(entryKey(collection, id, "reorder"));
  const listError = errors.get(collection);
  const describedBy = [
    full && `${addId}-limit`,
    listError !== undefined && `${addId}-error`,
  ].filter(Boolean);
  return (
    <EditorSection
      id={`section-${collection}`}
      name={copy.heading}
      headingId={headingId}
      className={styles.section}
    >
      <h2 id={headingId} className={styles.heading}>
        {copy.heading}
      </h2>
      <p className={styles.note}>{copy.hint}</p>
      {ids.length === 0 ? (
        <p className={styles.note}>{copy.empty}</p>
      ) : (
        <ReorderList
          ids={ids}
          nameOf={(id) => entryTitle(form, collection, id)}
          onMove={(from, to) =>
            onEdit((current) => moveEntry(current, collection, from, to), null)
          }
        >
          <ol className={styles.entries}>
            {ids.map((id, index) => (
              <EntityCard
                key={id}
                id={cardId(id)}
                entryId={id}
                title={entryTitle(form, collection, id)}
                summary={entrySummary(form, collection, id, numbers)}
                expanded={expanded[collection] === id}
                onToggle={() => onToggle(collection, id)}
                errorCount={errorsWithin(errors, `${collection}.${id}.`)}
                reorderable={ids.length > 1}
                actions={
                  <EntryActions
                    id={menuId(id)}
                    name={entryName(form, collection, id)}
                    index={index}
                    count={ids.length}
                    onMove={(to) =>
                      onEdit(
                        (current) => moveEntry(current, collection, index, to),
                        menuId(id),
                      )
                    }
                    onRemove={() => {
                      const next = ids[index + 1] ?? ids[index - 1];
                      onEdit(
                        (current) => removeEntry(current, collection, id),
                        next === undefined ? addId : cardId(next),
                      );
                    }}
                  />
                }
              >
                <OnceOpened open={expanded[collection] === id}>
                  {() => children(id)}
                </OnceOpened>
              </EntityCard>
            ))}
          </ol>
        </ReorderList>
      )}
      <button
        id={addId}
        type="button"
        aria-disabled={full ? true : undefined}
        aria-describedby={
          describedBy.length === 0 ? undefined : describedBy.join(" ")
        }
        className={styles.add}
        onClick={() => {
          if (full) return;
          const id = crypto.randomUUID();
          onExpand(collection, id);
          onEdit(
            (current) => addEntry(current, collection, id),
            inputId(entryKey(collection, id, firstUnit)),
          );
        }}
      >
        {copy.add}
      </button>
      {full && (
        <p id={`${addId}-limit`} className={styles.note}>
          {copy.full}
        </p>
      )}
      {listError !== undefined && (
        <p id={`${addId}-error`} className={editor.fieldError}>
          {listError}
        </p>
      )}
    </EditorSection>
  );
}

/** Renders nothing until `open` is first true, then stays mounted. */
function OnceOpened({
  open,
  children,
}: {
  readonly open: boolean;
  children(): ReactNode;
}) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return open || opened ? children() : null;
}
