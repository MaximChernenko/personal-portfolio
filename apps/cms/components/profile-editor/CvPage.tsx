"use client";

// What the CV looks like (story 20.3, Owner's reviews): its first page, drawn
// by the browser's own PDF viewer in a frame. No PDF code of ours and no
// service: the file comes from the API, for the Owner only. It is a picture,
// so it takes no focus, key or press, and is hidden from assistive tech, which
// has the file's name and size and its actions beside it.
//
// The viewer is a dark, empty screen before it has drawn. So a frame draws
// behind the page shown so far, or behind the blank sheet, which goes once the
// frame has drawn its own (`onDrawn`). Behind, not invisible: Chrome shows one
// dark frame when an invisible one appears.
//
// A browser without a viewer (most phones) says so itself
// (`navigator.pdfViewerEnabled`) and gets a sheet with a line of text; the
// sheet also shows through a frame that draws nothing.
import { ownerCvPreviewPath } from "@portfolio/contracts";
import { clsx } from "clsx";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DocumentIcon } from "@/components/icons/Icons";
import { CV_COPY } from "@/lib/cv";
import styles from "./CvPage.module.scss";

const noSubscription = () => () => undefined;

/** Whether this browser shows a PDF in a page. */
export const useHasPdfViewer = () =>
  useSyncExternalStore(
    noSubscription,
    () => navigator.pdfViewerEnabled,
    () => false,
  );

/** The first page across the frame's width, without the viewer's controls. */
const VIEW = "#page=1&toolbar=0&navpanes=0&scrollbar=0&view=FitH";

/**
 * No event says that a page is drawn. Chrome draws it 100 to 150 ms after the
 * frame's `load`, 300 ms on a processor four times slower (measured
 * 2026-12-30).
 */
const DRAWN_AFTER_LOAD_MS = 400;
/** How long a replaced page stays behind the new one. */
const LEAVING_MS = 300;
/** A frame that never loads does not hold back the file's name and actions. */
const PATIENCE_MS = 4_000;

export function CvPage({
  shown,
  next,
  drawn,
  onDrawn,
}: {
  /** The file on show, or `null` for none that can be shown. */
  readonly shown: string | null;
  /** The file that takes its place once it is drawn. */
  readonly next: string | null;
  /** The file drawn last. */
  readonly drawn: string | null;
  onDrawn(hash: string): void;
}) {
  const hasViewer = useHasPdfViewer();
  // The page that was on show stays a moment behind the one that took its
  // place: Chrome's viewer goes dark when its frame is removed.
  const [last, setLast] = useState(shown);
  const [leaving, setLeaving] = useState<string | null>(null);
  if (last !== shown) {
    setLast(shown);
    setLeaving(shown === null ? null : last);
  }
  useEffect(() => {
    if (leaving === null) return undefined;
    const timer = setTimeout(() => setLeaving(null), LEAVING_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  // In this order, so that taking its place never moves a frame in the
  // document, which would load it again.
  const frames = hasViewer
    ? [leaving === next ? null : leaving, shown, next].filter(
        (hash) => hash !== null,
      )
    : [];
  return (
    <div className={styles.page} aria-hidden="true" inert>
      <span className={styles.sheet}>
        {/* Blank while a first page is drawn. */}
        {(shown === null || !hasViewer || drawn === shown) && <DocumentIcon />}
        {shown !== null && !hasViewer && <span>{CV_COPY.noPreview}</span>}
      </span>
      {frames.map((hash) => (
        <Frame
          key={hash}
          hash={hash}
          behind={hash !== shown || hash !== drawn}
          onDrawn={onDrawn}
        />
      ))}
    </div>
  );
}

function Frame({
  hash,
  behind,
  onDrawn,
}: {
  readonly hash: string;
  readonly behind: boolean;
  onDrawn(hash: string): void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drawnRef = useRef(onDrawn);
  useEffect(() => {
    drawnRef.current = onDrawn;
  }, [onDrawn]);
  const drawnIn = (delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => drawnRef.current(hash), delay);
  };
  useEffect(() => {
    timer.current ??= setTimeout(() => drawnRef.current(hash), PATIENCE_MS);
    return () => {
      clearTimeout(timer.current);
      timer.current = undefined;
    };
  }, [hash]);
  return (
    <iframe
      className={clsx(styles.viewer, !behind && styles.drawn)}
      src={`${ownerCvPreviewPath(hash)}${VIEW}`}
      title={CV_COPY.previewTitle}
      tabIndex={-1}
      onLoad={() => drawnIn(DRAWN_AFTER_LOAD_MS)}
    />
  );
}
