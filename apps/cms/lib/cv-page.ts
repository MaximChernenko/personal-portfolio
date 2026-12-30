"use client";

// The CV's first page as a picture (story 20.3; EXPERIENCE.md "CV field"),
// drawn once by pdf.js. A live viewer in a frame was tried first: Chrome's fits
// the page only when it loads, so a browser zoom left dark areas and
// scrollbars, and it drops its picture off screen, so scrolling flickered.
//
// pdf.js and its worker are the CMS's own files, never a CDN's, and load with
// the first CV that has to be shown. It only draws: no scripts of the PDF's
// (pdf.js's sandbox for them is never loaded), no forms, no annotations, no
// WebAssembly, which the CSP does not allow. The file comes from the Owner-only
// download route. Fonts that a PDF does not embed are the computer's.
import { ownerCvPath } from "@portfolio/contracts";
import { useEffect, useState } from "react";

/**
 * The picture's size at most, an A4 page: the card shows it 296px wide, so it
 * stays sharp up to 250%. A longer page is cut at its foot.
 */
export const PAGE_PIXELS = { width: 740, height: 1047 } as const;

/** A file that takes longer has no picture. */
const PATIENCE_MS = 15_000;

/** The largest image in a PDF that is decoded: 25 megapixels. */
const MAX_IMAGE_PIXELS = 25_000_000;

/** How much a page of this size is scaled, and the picture it makes. */
export function pictureOf(page: {
  readonly width: number;
  readonly height: number;
}): { scale: number; width: number; height: number } {
  const scale = PAGE_PIXELS.width / page.width;
  return {
    scale,
    width: PAGE_PIXELS.width,
    height: Math.max(
      1,
      Math.min(PAGE_PIXELS.height, Math.round(page.height * scale)),
    ),
  };
}

async function loadPdfJs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return pdfjs;
}

/** Draws the first page of the stored file. Rejects for one it cannot draw. */
export async function drawFirstPage(
  hash: string,
  signal: AbortSignal,
): Promise<HTMLCanvasElement> {
  const [pdfjs, data] = await Promise.all([
    loadPdfJs(),
    fetch(ownerCvPath(hash), { signal }).then((response) => {
      if (!response.ok) throw new Error(`the CV answered ${response.status}`);
      return response.arrayBuffer();
    }),
  ]);
  signal.throwIfAborted();
  const task = pdfjs.getDocument({
    data,
    enableXfa: false,
    useWasm: false,
    maxImageSize: MAX_IMAGE_PIXELS,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });
  const stop = () => void task.destroy();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const page = await (await task.promise).getPage(1);
    const size = page.getViewport({ scale: 1 });
    const { scale, width, height } = pictureOf(size);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    await page.render({
      canvas,
      viewport: page.getViewport({ scale }),
      annotationMode: pdfjs.AnnotationMode.DISABLE,
    }).promise;
    signal.throwIfAborted();
    return canvas;
  } finally {
    signal.removeEventListener("abort", stop);
    // The worker and the PDF's fonts go; the picture stays.
    await task.destroy();
  }
}

/** A stored file's picture; `null` when it cannot be drawn. */
export interface CvPicture {
  readonly hash: string;
  readonly picture: HTMLCanvasElement | null;
}

/**
 * The picture of the file with this hash, or of the one before it while that
 * is being drawn; `null` before the first. Nothing is loaded without a hash.
 */
export function useCvPicture(hash: string | null): CvPicture | null {
  const [last, setLast] = useState<CvPicture | null>(null);
  useEffect(() => {
    if (hash === null) return undefined;
    const left = new AbortController();
    const signal = AbortSignal.any([
      left.signal,
      AbortSignal.timeout(PATIENCE_MS),
    ]);
    const settle = (picture: HTMLCanvasElement | null) => {
      if (!left.signal.aborted) setLast({ hash, picture });
    };
    drawFirstPage(hash, signal).then(settle, () => settle(null));
    return () => left.abort();
  }, [hash]);
  return last;
}
