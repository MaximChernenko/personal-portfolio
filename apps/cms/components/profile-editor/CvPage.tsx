"use client";

// What the CV looks like (story 20.3, Owner's reviews): its first page as a
// still picture (lib/cv-page.ts). It takes no focus, key or press, and is hidden
// from assistive tech, which has the file's name and size and its actions beside
// it. A file without a picture gets a sheet with a document icon.
import { useLayoutEffect, useRef } from "react";
import { DocumentIcon } from "@/components/icons/Icons";
import { CV_COPY } from "@/lib/cv";
import styles from "./CvPage.module.scss";

export function CvPage({
  picture,
  drawing,
  stored,
}: {
  readonly picture: HTMLCanvasElement | null;
  /** The first picture is on its way: the sheet is blank until then. */
  readonly drawing: boolean;
  /** The API holds the file, so it can be downloaded without a picture. */
  readonly stored: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Before the browser paints, so a new file's page follows the last one with
  // nothing between them.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null || picture === null) return;
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext("2d")?.drawImage(picture, 0, 0);
  }, [picture]);
  return (
    <div className={styles.page} aria-hidden="true" inert>
      {picture !== null ? (
        <canvas ref={canvasRef} className={styles.picture} />
      ) : (
        !drawing && (
          <span className={styles.sheet}>
            <DocumentIcon />
            {stored && <span>{CV_COPY.noPreview}</span>}
          </span>
        )
      )}
    </div>
  );
}
