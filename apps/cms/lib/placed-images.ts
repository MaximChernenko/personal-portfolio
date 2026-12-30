"use client";

// The images the editor's text places right now, saved or not, in both
// languages (story 20.3). The image dialog is far below the editor and asks
// when it opens, so the editor registers a function, as it does for an expired
// session (./session-expired.ts), and nothing is drawn again for it. The API
// knows every saved text; another tab's unsaved one nobody knows.
import {
  placedAssetIds,
  type LocatedRichText,
  type RichText,
} from "@portfolio/contracts";
import { useEffect } from "react";

type PlacedImages = () => ReadonlySet<string>;

const none: PlacedImages = () => new Set();
let current = none;

/** The asset ids in the text of the editor on screen; none without one. */
export const placedImages: PlacedImages = () => current();

/** The editor's own answer, while it is on screen. A stable function. */
export function usePlacedImages(placed: PlacedImages): void {
  useEffect(() => {
    current = placed;
    return () => {
      if (current === placed) current = none;
    };
  }, [placed]);
}

const isDoc = (value: unknown): value is RichText =>
  typeof value === "object" &&
  value !== null &&
  "type" in value &&
  value.type === "doc";

/** The asset ids of every rich-text input of a form (a flat record). */
export function placedInForm(
  form: Readonly<Record<string, unknown>>,
): ReadonlySet<string> {
  const docs = Object.entries(form).flatMap(([key, doc]): LocatedRichText[] =>
    isDoc(doc) ? [{ path: [key], doc }] : [],
  );
  return new Set(placedAssetIds(docs));
}
