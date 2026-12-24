"use client";

// The Profile's featured Projects (story 14.3; FR-24, D1, D3 and D5): the
// one to three Projects the Homepage shows, in the Owner's order. A row is a
// reference, not an entry with fields: its handle, the Project's title and
// Content State, its reorder menu and [Remove], as a Skills row (ReorderList
// and EntryActions unchanged). [Add project] is a menu of the published
// Projects not chosen yet. Titles and states come from the Project list
// (`GET /api/projects`), so a title is the latest saved one, which can differ
// from the public title while that Project has Pending Changes. When the
// list cannot be read, the selection stays as it is and Save still works.
import { MenuButton, MenuItem, MenuProvider } from "@ariakit/react";
import { ActionMenu } from "@/components/action-menu/ActionMenu";
import type { ProjectListItem } from "@portfolio/contracts";
import { clsx } from "clsx";
import { inputId } from "@/components/project-editor/EditorField";
import editor from "@/components/project-editor/ProjectEditor.module.scss";
import {
  DragHandle,
  DropIndicator,
  ReorderList,
  useReorderItem,
} from "@/components/reorder-list/ReorderList";
import { EditorSection } from "@/components/section-nav/EditorSection";
import { StateChip } from "@/components/state-chip/StateChip";
import {
  addFeatured,
  FEATURED,
  FEATURED_NOT_PUBLISHED_FIELD_MESSAGE,
  FEATURED_UNKNOWN_FIELD_MESSAGE,
  featuredKey,
  idsOf,
  moveEntry,
  removeFeatured,
  SECTION_LIMITS,
  type ProfileForm,
} from "@/lib/profile-form";
import { publishedProjects, rowTitle, type ListState } from "@/lib/projects";
import { EntryActions, type SectionProps } from "./EntryActions";
import styles from "./ProfileSections.module.scss";

/** Draft copy. */
export const FEATURED_COPY = {
  heading: "Featured projects",
  hint: `Up to ${SECTION_LIMITS.featured} published projects for the Homepage, in the order you choose. Each always shows its current published version.`,
  empty: "No featured projects. The Homepage shows only “View work”.",
  add: "Add project",
  count: (count: number) => `${count} of ${SECTION_LIMITS.featured} chosen.`,
  full: `The Homepage features at most ${SECTION_LIMITS.featured} projects. Remove one to add another.`,
  nonePublished: "No published projects to feature yet.",
  allChosen: "Every published project is already featured.",
  loading: "Loading projects…",
  failed: "Could not load projects. Your selection is kept.",
  tryAgain: "Try again",
  /** A row whose title cannot be shown (the list is loading or failed). */
  unnamed: (position: number) => `Featured project ${position}`,
} as const;

const ID_PREFIX = "profile";

/** The Project list as the editor holds it. */
export type FeaturedProjects = ListState;

const itemOf = (projects: FeaturedProjects, id: string) =>
  projects.kind === "loaded"
    ? projects.items.find((item) => item.id === id)
    : undefined;

/** A featured Project's name in the editor: its title, else its place. */
function featuredName(
  projects: FeaturedProjects,
  form: ProfileForm,
  id: string,
): string {
  const item = itemOf(projects, id);
  return item === undefined
    ? FEATURED_COPY.unnamed(idsOf(form, FEATURED).indexOf(id) + 1)
    : rowTitle(item);
}

/** Why [Add project] has nothing to offer, or `null`. */
function unavailable(
  projects: FeaturedProjects,
  chosen: number,
  candidates: readonly ProjectListItem[],
): string | null {
  if (chosen >= SECTION_LIMITS.featured) return FEATURED_COPY.full;
  if (projects.kind === "loading") return FEATURED_COPY.loading;
  // The failure has its own line, with [Try again].
  if (projects.kind === "failed") return "";
  if (candidates.length > 0) return null;
  return publishedProjects(projects.items).length === 0
    ? FEATURED_COPY.nonePublished
    : FEATURED_COPY.allChosen;
}

export interface FeaturedFieldsProps extends Pick<
  SectionProps,
  "form" | "errors" | "onEdit"
> {
  readonly projects: FeaturedProjects;
  /** Reads the Project list again after a failure. */
  onRetry(): void;
}

export function FeaturedFields({
  form,
  errors,
  onEdit,
  projects,
  onRetry,
}: FeaturedFieldsProps) {
  const ids = idsOf(form, FEATURED);
  const candidates =
    projects.kind === "loaded"
      ? publishedProjects(projects.items).filter(({ id }) => !ids.includes(id))
      : [];
  const reason = unavailable(projects, ids.length, candidates);
  const failed = projects.kind === "failed";
  const addId = inputId(FEATURED, ID_PREFIX);
  const rowId = (id: string) => inputId(featuredKey(id), ID_PREFIX);
  const menuId = (id: string) => `${rowId(id)}-reorder`;
  const error = errors.get(FEATURED);

  return (
    <EditorSection
      id="section-featured"
      name={FEATURED_COPY.heading}
      headingId="profile-featured-heading"
      className={styles.section}
    >
      <h2 id="profile-featured-heading" className={styles.sectionHeading}>
        {FEATURED_COPY.heading}
      </h2>
      <p className={editor.hint}>{FEATURED_COPY.hint}</p>
      {ids.length === 0 ? (
        <p className={styles.empty}>{FEATURED_COPY.empty}</p>
      ) : (
        <ReorderList
          ids={ids}
          nameOf={(id) => featuredName(projects, form, id)}
          onMove={(from, to) =>
            onEdit((current) => moveEntry(current, FEATURED, from, to), null)
          }
        >
          <ol className={styles.featured}>
            {ids.map((id, index) => (
              <FeaturedRow
                key={id}
                id={id}
                elementId={rowId(id)}
                menuId={menuId(id)}
                name={featuredName(projects, form, id)}
                item={itemOf(projects, id)}
                loaded={projects.kind === "loaded"}
                error={errors.get(featuredKey(id))}
                index={index}
                count={ids.length}
                onMove={(to) =>
                  onEdit(
                    (current) => moveEntry(current, FEATURED, index, to),
                    menuId(id),
                  )
                }
                onRemove={() => {
                  const next = ids[index + 1] ?? ids[index - 1];
                  onEdit(
                    (current) => removeFeatured(current, id),
                    next === undefined ? addId : rowId(next),
                  );
                }}
              />
            ))}
          </ol>
        </ReorderList>
      )}
      {failed && (
        <div className={styles.listFailed}>
          <p id={`${addId}-failed`} role="alert" className={editor.fieldError}>
            {FEATURED_COPY.failed}
          </p>
          <button type="button" className={styles.add} onClick={onRetry}>
            {FEATURED_COPY.tryAgain}
          </button>
        </div>
      )}
      <div className={styles.addRow}>
        <MenuProvider placement="bottom-start">
          <MenuButton
            id={addId}
            disabled={reason !== null}
            accessibleWhenDisabled
            aria-describedby={[
              `${addId}-note`,
              failed && `${addId}-failed`,
              error !== undefined && `${addId}-error`,
            ]
              .filter(Boolean)
              .join(" ")}
            className={styles.add}
          >
            {FEATURED_COPY.add}
          </MenuButton>
          <ActionMenu className={styles.menu}>
            <div className={styles.projectMenu}>
              {candidates.map((item) => (
                <MenuItem
                  key={item.id}
                  className={styles.menuItem}
                  onClick={() =>
                    onEdit((current) => addFeatured(current, item.id), null)
                  }
                >
                  <span className={styles.projectName}>{rowTitle(item)}</span>
                </MenuItem>
              ))}
            </div>
          </ActionMenu>
        </MenuProvider>
        <p id={`${addId}-note`} className={styles.limit}>
          {reason || FEATURED_COPY.count(ids.length)}
        </p>
      </div>
      {error !== undefined && (
        <p id={`${addId}-error`} className={editor.fieldError}>
          {error}
        </p>
      )}
    </EditorSection>
  );
}

interface FeaturedRowProps {
  readonly id: string;
  /** The row's DOM id: an error link or a neighbour's removal focuses it. */
  readonly elementId: string;
  readonly menuId: string;
  readonly name: string;
  /** Absent while the list is not loaded, or when it has no such Project. */
  readonly item: ProjectListItem | undefined;
  readonly loaded: boolean;
  /** The last attempt's error on this row. */
  readonly error: string | undefined;
  readonly index: number;
  readonly count: number;
  onMove(to: number): void;
  onRemove(): void;
}

/**
 * One featured Project. A Project that is not published, or not there at
 * all, says what to do before any attempt, as a warning: Preview and Publish
 * need it. A failed attempt makes it the row's error.
 */
function FeaturedRow({
  id,
  elementId,
  menuId,
  name,
  item,
  loaded,
  error,
  index,
  count,
  onMove,
  onRemove,
}: FeaturedRowProps) {
  const { setNode, dragging, edge } = useReorderItem(id);
  const problem =
    error ??
    (!loaded
      ? undefined
      : item === undefined
        ? FEATURED_UNKNOWN_FIELD_MESSAGE
        : publishedProjects([item]).length === 0
          ? FEATURED_NOT_PUBLISHED_FIELD_MESSAGE
          : undefined);
  return (
    <li
      ref={setNode}
      className={clsx(
        styles.featuredRow,
        error !== undefined && styles.featuredInvalid,
        dragging && styles.featuredDragging,
      )}
    >
      <DropIndicator edge={edge} />
      <DragHandle
        id={id}
        disabled={count < 2}
        className={styles.featuredHandle}
      />
      <div
        id={elementId}
        tabIndex={-1}
        role="group"
        aria-labelledby={`${elementId}-title`}
        aria-describedby={
          problem === undefined ? undefined : `${elementId}-problem`
        }
        className={styles.featuredText}
      >
        <p id={`${elementId}-title`} className={styles.featuredTitle}>
          {name}
        </p>
        {item !== undefined && <StateChip state={item.contentState} />}
        {problem !== undefined && (
          <p
            id={`${elementId}-problem`}
            className={clsx(
              error === undefined ? editor.missing : editor.fieldError,
              styles.featuredProblem,
            )}
          >
            {problem}
          </p>
        )}
      </div>
      <div className={styles.featuredActions}>
        <EntryActions
          id={menuId}
          name={name}
          index={index}
          count={count}
          onMove={onMove}
          onRemove={onRemove}
        />
      </div>
    </li>
  );
}
