"use client";

// The Project list (story 8.1; EXPERIENCE.md List table, DESIGN.md List
// table): Title, State, Last saved, last saved first as the API orders it.
// A real table; below 720px each row stacks as labelled pairs, with the
// table roles restated so the semantics survive the CSS. Each title links
// to its editor, and [New project] opens the editor for a new one (story
// 8.3), also in the empty state. A 401 shows the sign-in gate in place; any
// other failure says so and offers [Try again].
import { clsx } from "clsx";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { PageHeading } from "@/components/cms-shell/CmsShell";
import { PageLoading } from "@/components/delayed-loading/DelayedLoading";
import { StateChip } from "@/components/state-chip/StateChip";
import { StateExplainer } from "@/components/state-explainer/StateExplainer";
import {
  editorPath,
  fetchList,
  rowTitle,
  type ListState,
} from "@/lib/projects";
import { useSession } from "@/lib/session";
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
      <StateExplainer />
      {state.kind === "failed" && (
        <div className={styles.failure}>
          <p role="alert" className={styles.alert}>
            {LIST_COPY.failed}
          </p>
          <button type="button" className={styles.retry} onClick={retry}>
            Try again
          </button>
        </div>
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
                    <StateChip state={item.contentState} />
                  </td>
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
