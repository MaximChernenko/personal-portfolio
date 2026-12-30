"use client";

// The media library in the CMS (story 15.1; EXPERIENCE.md Media field): the
// uploaded images, read once and shared by every editor on the page, their
// upload (./upload.ts) and deletion (story 20.3). An editor's text names an
// asset by its id only; its size and variants come from here.
import {
  MEDIA_LIMITS,
  mediaAssetSchema,
  mediaListSchema,
  ownerMediaAssetPath,
  ownerMediaPath,
  type LibraryAsset,
  type MediaAsset,
} from "@portfolio/contracts";
import { useSyncExternalStore } from "react";
import { apiRequest, NO_CONTENT } from "./api";
import { IMAGE_GONE_MESSAGE } from "./project-form";
import {
  SHARED_UPLOAD_REASONS,
  uploadFile,
  type CreateRequest,
  type Upload,
  type UploadTarget,
} from "./upload";

export interface MediaLibrary {
  /** `loading` keeps the items an earlier read returned. */
  readonly status: "idle" | "loading" | "ready" | "failed";
  /** Newest first. */
  readonly items: readonly LibraryAsset[];
}

const EMPTY: MediaLibrary = { status: "idle", items: [] };
let library = EMPTY;
let reading: Promise<"ok" | "expired" | "failed"> | null = null;
/** Deleted since the read that runs began: its answer may still list them. */
let deletedMeanwhile = new Set<string>();
const listeners = new Set<() => void>();

function publish(next: MediaLibrary): void {
  library = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const currentMedia = (): MediaLibrary => library;

/** The library as it is now; reading it is `loadMedia`'s job. */
export const useMediaLibrary = (): MediaLibrary =>
  useSyncExternalStore(subscribe, currentMedia, () => EMPTY);

/** `GET /api/media`. Calls made while one runs share it. */
export function loadMedia(
  fetchImpl: typeof fetch = fetch,
): Promise<"ok" | "expired" | "failed"> {
  reading ??= (async () => {
    deletedMeanwhile = new Set();
    publish({ status: "loading", items: library.items });
    const result = await apiRequest(
      { method: "GET", path: "/api/media", schema: mediaListSchema },
      fetchImpl,
    );
    reading = null;
    if (result.kind === "ok") {
      const deleted = deletedMeanwhile;
      publish({
        status: "ready",
        items: result.data.items.filter(({ assetId }) => !deleted.has(assetId)),
      });
      return "ok";
    }
    publish({ status: "failed", items: library.items });
    return result.kind === "unauthenticated" ? "expired" : "failed";
  })();
  return reading;
}

/** Reads the library unless it was read, or is being read. */
export function ensureMedia(): void {
  if (library.status === "idle") void loadMedia();
}

/** Adds an uploaded asset, which may have been there, and in use, before. */
export function addMedia(asset: MediaAsset): void {
  const before = library.items.find(({ assetId }) => assetId === asset.assetId);
  publish({
    status: library.status,
    items: [
      { ...asset, inUse: before?.inUse ?? false },
      ...library.items.filter(({ assetId }) => assetId !== asset.assetId),
    ],
  });
}

/** The address of the smallest variant at least `width` wide, else the widest. */
export function mediaUrl(asset: MediaAsset, width: number): string {
  const { variantWidths } = asset;
  const fitting =
    variantWidths.find((each) => each >= width) ??
    variantWidths[variantWidths.length - 1]!;
  return ownerMediaPath(asset.assetId, fitting);
}

/** "2,560 × 1,440 pixels". */
export const mediaSize = ({ width, height }: MediaAsset) =>
  `${width.toLocaleString("en-GB")} × ${height.toLocaleString("en-GB")} pixels`;

const TARGET: UploadTarget<MediaAsset> = {
  path: "/api/media",
  schema: mediaAssetSchema,
  maxBytes: MEDIA_LIMITS.maxBytes,
  reasons: {
    ...SHARED_UPLOAD_REASONS,
    tooLarge: "it is larger than 10 MB or 40 megapixels",
    type: "it is not a still JPEG, PNG or WebP image",
    damaged: "the image is damaged or takes too long to read",
  },
};

export const UPLOAD_REASONS = TARGET.reasons;

/** `POST /api/media` with the raw file (`uploadFile`). */
export const uploadMedia = (
  file: File,
  onProgress: (percent: number) => void,
  createRequest?: CreateRequest,
): Upload<MediaAsset> => uploadFile(TARGET, file, onProgress, createRequest);

export type DeleteResult =
  /** Gone, now or already. */
  "deleted" | "in_use" | "expired" | "failed";

/**
 * `DELETE /api/media/:id` (story 20.3). The API decides whether the image is
 * unused. Gone, it leaves the library at once; in use after all, the library
 * is read again, so its tile says so.
 */
export async function deleteMedia(
  assetId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DeleteResult> {
  const result = await apiRequest(
    {
      method: "DELETE",
      path: ownerMediaAssetPath(assetId),
      schema: NO_CONTENT,
    },
    fetchImpl,
  );
  if (result.kind === "ok" || result.kind === "not_found") {
    deletedMeanwhile.add(assetId);
    publish({
      status: library.status,
      items: library.items.filter((item) => item.assetId !== assetId),
    });
    return "deleted";
  }
  if (result.kind === "unauthenticated") return "expired";
  if (result.kind === "rejected" && result.code === "media_in_use") {
    await loadMedia(fetchImpl);
    return "in_use";
  }
  return "failed";
}

/**
 * After a Save or Publish refused for an image that is gone (deleted from
 * another tab, story 20.3): the library again, so the image itself says so in
 * the text, beside the field's message. Nothing the Owner entered changes.
 */
export function refreshAfterRefusal(
  issues: readonly { readonly message: string }[],
): void {
  if (issues.some(({ message }) => message === IMAGE_GONE_MESSAGE)) {
    void loadMedia();
  }
}
