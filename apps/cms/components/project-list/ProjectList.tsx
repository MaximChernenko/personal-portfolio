"use client";

// The Project list (story 8.1; EXPERIENCE.md List table, DESIGN.md List
// table): Title, State, Ukrainian, Last saved, last saved first as the API
// orders it. A real table; in a narrow list each row stacks as labelled
// pairs, with the table roles restated so the semantics survive the CSS. Each
// title links to its editor, and [New project] opens the editor for a new one
// (story 8.3), also in the empty state. A 401 shows the sign-in gate in place; any
// other failure says so and offers [Try again].
//
// Story 9.12: a Published item's publication status, from the API, is a
// second chip beside its Content State, for every status but Live (which
// the editor's state block shows); a status that changes while the list is
// open (lib/publish-flow.ts polling) is announced with the item's title,
// assertively for a failure, and focus stays. Story 12.1: an Unpublished
// item's removal is shown the same way, for every status, verified included.
//
// Story 18.2 (Owner D4): the Ukrainian column says whether the item's current
// content has all its Tier-1 Ukrainian, or how many fields are missing and
// which. On a row with Pending Changes it says that it describes those.
import type {
  ContentState,
  ProjectListItem,
  VisibilityStatus,
} from "@portfolio/contracts";
import { clsx } from "clsx";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { PageHeading } from "@/components/cms-shell/CmsShell";
import {
  PageLoadError,
  PageLoading,
} from "@/components/delayed-loading/DelayedLoading";
import {
  RemovalChip,
  StateChip,
  VisibilityChip,
} from "@/components/state-chip/StateChip";
import { StateExplainer } from "@/components/state-explainer/StateExplainer";
import {
  editorPath,
  fetchList,
  rowTitle,
  type ListState,
} from "@/lib/projects";
import {
  hasVisibility,
  statusText,
  type StatusChange,
} from "@/lib/publish-flow";
import { REMOVAL_COPY, removalNeedsFollowing } from "@/lib/removal-flow";
import { useSession } from "@/lib/session";
import { listTranslation, TRANSLATION_COPY } from "@/lib/translation-status";
import { usePublication } from "@/lib/use-publication";
import { useLeaveGuard } from "@/lib/unsaved-guard";
import styles from "./ProjectList.module.scss";

/** Owner-approved copy (2026-12-14; EXPERIENCE.md lacks these strings). */
export const LIST_COPY = {
  loading: "Loading projects…",
  failed: "Could not load projects.",
  empty: "No projects yet.",
  /** Draft copy (story 8.3; EXPERIENCE.md "Empty CMS list"). */
  newProject: "New project",
  notEdited: "Not edited since publishing",
} as const;

const SAVED_AT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function ProjectList() {
  const { signedOut } = useSession();
  const guard = useLeaveGuard();
  const headingId = useId();
  const [state, setState] = useState<ListState>({ kind: "loading" });
  // Each [Try again] loads the list once more.
  const [attempt, setAttempt] = useState(0);
  const [announcement, setAnnouncement] = useState<{
    readonly key: number;
    readonly text: string;
    readonly assertive: boolean;
  } | null>(null);

  const items = state.kind === "loaded" ? state.items : null;
  const publication = usePublication(
    useCallback(
      () =>
        (items ?? [])
          .filter(({ contentState }) => contentState !== "draft")
          .map((item) => item.id),
      [items],
    ),
    useCallback(
      (changes: readonly StatusChange[]) => {
        const text = changes
          .map((change) => {
            const item = items?.find((entry) => entry.id === change.id);
            const title = item === undefined ? "" : `${rowTitle(item)}: `;
            return `${title}${change.text.label}`;
          })
          .join(". ");
        const assertive = changes.some((change) => change.text.assertive);
        setAnnouncement((current) => ({
          key: (current?.key ?? 0) + 1,
          text,
          assertive,
        }));
      },
      [items],
    ),
  );

  /** The second chip's status, or `null` for none (Live, or not yet read). */
  function shownStatus(
    id: string,
    contentState: ContentState,
  ): VisibilityStatus | null {
    if (!hasVisibility(contentState)) return null;
    if (publication.state.kind === "loading") return null;
    const item =
      publication.state.kind === "ready"
        ? (publication.state.publication.items.find(
            (entry) => entry.id === id,
          ) ?? null)
        : null;
    const text = statusText(item);
    return text.status === "live" ? null : text.status;
  }

  // Some removal shown here could still change, but the page reads no more.
  const stopped =
    publication.stoppedFollowing &&
    (items ?? []).some(
      ({ id, contentState }) =>
        contentState === "unpublished" &&
        removalNeedsFollowing(
          publication.state.kind === "ready"
            ? (publication.state.publication.removals.find(
                (entry) => entry.id === id,
              ) ?? null)
            : null,
        ),
    );

  /**
   * An Unpublished item's removal chip, for every status (Owner, 2026-12-24);
   * Status unavailable when the API could not answer; `null` for any other
   * item and until the first answer.
   */
  function removalChip(id: string, contentState: ContentState) {
    if (contentState !== "unpublished") return null;
    if (publication.state.kind === "loading") return null;
    const removal =
      publication.state.kind === "ready"
        ? publication.state.publication.removals.find(
            (entry) => entry.id === id,
          )
        : undefined;
    return removal === undefined ? (
      <VisibilityChip status="status_unavailable" />
    ) : (
      <RemovalChip status={removal.status} />
    );
  }

  useEffect(() => {
    let active = true;
    void fetchList().then((next) => {
      if (!active) return;
      // A 401: the session ended; the sign-in gate shows in place.
      if (next === "expired") signedOut("expired");
      else setState(next);
    });
    return () => {
      active = false;
    };
  }, [attempt, signedOut]);

  function retry() {
    setState({ kind: "loading" });
    setAttempt((count) => count + 1);
  }

  // Loading: only the delayed indicator (DESIGN.md "Loading"); the page
  // appears whole when the list arrives.
  if (state.kind === "loading")
    return <PageLoading label={LIST_COPY.loading} />;

  return (
    <>
      {/* The status announcements (story 9.12): live regions present from
          the start, assertive for a failure. */}
      <p
        aria-live="polite"
        aria-atomic="true"
        className={styles.visuallyHidden}
      >
        {announcement !== null && !announcement.assertive && (
          <span key={announcement.key}>{announcement.text}</span>
        )}
      </p>
      <p
        aria-live="assertive"
        aria-atomic="true"
        className={styles.visuallyHidden}
      >
        {announcement !== null && announcement.assertive && (
          <span key={announcement.key}>{announcement.text}</span>
        )}
      </p>
      <div className={styles.header}>
        <PageHeading id={headingId}>Projects</PageHeading>
        {state.kind === "loaded" && state.items.length > 0 && (
          <p>
            <Link
              href={editorPath(null)}
              className={styles.newProject}
              onClick={(event) => guard.onLinkClick(event, editorPath(null))}
            >
              {LIST_COPY.newProject}
            </Link>
          </p>
        )}
      </div>
      <StateExplainer />
      {state.kind === "failed" && (
        <PageLoadError
          message={LIST_COPY.failed}
          attempt={attempt}
          onRetry={retry}
        />
      )}
      {state.kind === "loaded" && state.items.length === 0 && (
        <div className={styles.empty}>
          <p>{LIST_COPY.empty}</p>
          <Link
            href={editorPath(null)}
            className={styles.newProject}
            onClick={(event) => guard.onLinkClick(event, editorPath(null))}
          >
            {LIST_COPY.newProject}
          </Link>
        </div>
      )}
      {state.kind === "loaded" && state.items.length > 0 && (
        <div className={styles.list}>
          {stopped && (
            <p className={styles.notice}>{REMOVAL_COPY.notFollowed}</p>
          )}
          <table
            role="table"
            aria-labelledby={headingId}
            className={styles.table}
          >
            <thead role="rowgroup" className={styles.head}>
              <tr role="row">
                <th role="columnheader" scope="col">
                  Title
                </th>
                <th role="columnheader" scope="col" className={styles.fit}>
                  State
                </th>
                <th
                  role="columnheader"
                  scope="col"
                  className={styles.translation}
                >
                  {TRANSLATION_COPY.column}
                </th>
                <th role="columnheader" scope="col" className={styles.fit}>
                  Last saved
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {state.items.map((item) => (
                <tr key={item.id} role="row" className={styles.row}>
                  <th role="rowheader" scope="row" className={styles.title}>
                    <Link
                      href={editorPath(item.id)}
                      className={styles.titleLink}
                      onClick={(event) =>
                        guard.onLinkClick(event, editorPath(item.id))
                      }
                    >
                      {rowTitle(item)}
                    </Link>
                  </th>
                  <td role="cell" className={clsx(styles.cell, styles.fit)}>
                    <span aria-hidden="true" className={styles.cellLabel}>
                      State
                    </span>
                    <span className={styles.chips}>
                      <StateChip state={item.contentState} />
                      <VisibilityChip
                        status={shownStatus(item.id, item.contentState)}
                      />
                      {removalChip(item.id, item.contentState)}
                    </span>
                  </td>
                  <TranslationCell item={item} />
                  <td role="cell" className={clsx(styles.cell, styles.fit)}>
                    <span aria-hidden="true" className={styles.cellLabel}>
                      Last saved
                    </span>
                    {item.savedAt === null ? (
                      <span className={styles.meta}>{LIST_COPY.notEdited}</span>
                    ) : (
                      <time dateTime={item.savedAt} className={styles.time}>
                        {SAVED_AT.format(new Date(item.savedAt))}
                      </time>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** The row's Ukrainian cell: the status, then the missing fields' names. */
function TranslationCell({ item }: { readonly item: ProjectListItem }) {
  const { status, names } = listTranslation(item);
  return (
    <td role="cell" className={clsx(styles.cell, styles.translation)}>
      <span aria-hidden="true" className={styles.cellLabel}>
        {TRANSLATION_COPY.column}
      </span>
      <span className={styles.translationText}>
        <span className={clsx(names !== "" && styles.missing)}>{status}</span>
        {names !== "" && <span className={styles.missingNames}> {names}</span>}
      </span>
    </td>
  );
}
