"use client";

// The media library in the CMS (story 15.1; EXPERIENCE.md Media field): the
// uploaded images, read once and shared by every editor on the page, and the
// upload itself. An editor's text names an asset by its id only; its size and
// variants come from here.
//
// The upload uses XMLHttpRequest, the one browser API that reports how much
// of a request's body was sent. Its answer goes through `resultOf`, like every
// other API answer. Nothing is retried on its own; sending the same file again
// is always safe (the API returns the one asset).
import {
  MEDIA_FILE_NAME_HEADER,
  MEDIA_LIMITS,
  mediaAssetSchema,
  mediaListSchema,
  ownerMediaPath,
  type MediaAsset,
} from "@portfolio/contracts";
import { useSyncExternalStore } from "react";
import { apiRequest, requestHeaders, resultOf, type ApiResult } from "./api";

export interface MediaLibrary {
  /** `loading` keeps the items an earlier read returned. */
  readonly status: "idle" | "loading" | "ready" | "failed";
  /** Newest first. */
  readonly items: readonly MediaAsset[];
}

const EMPTY: MediaLibrary = { status: "idle", items: [] };
let library = EMPTY;
let reading: Promise<"ok" | "expired" | "failed"> | null = null;
const listeners = new Set<() => void>();

function publish(next: MediaLibrary): void {
  library = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The library as it is now; reading it is `loadMedia`'s job. */
export const useMediaLibrary = (): MediaLibrary =>
  useSyncExternalStore(
    subscribe,
    () => library,
    () => EMPTY,
  );

/** `GET /api/media`. Calls made while one runs share it. */
export function loadMedia(
  fetchImpl: typeof fetch = fetch,
): Promise<"ok" | "expired" | "failed"> {
  reading ??= (async () => {
    publish({ status: "loading", items: library.items });
    const result = await apiRequest(
      { method: "GET", path: "/api/media", schema: mediaListSchema },
      fetchImpl,
    );
    reading = null;
    if (result.kind === "ok") {
      publish({ status: "ready", items: result.data.items });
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

/** Adds an uploaded asset, which may have been there before. */
export function addMedia(asset: MediaAsset): void {
  publish({
    status: library.status,
    items: [
      asset,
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

/** Draft copy (EXPERIENCE.md): the reasons in "Upload failed: ‹reason›." */
export const UPLOAD_REASONS = {
  tooLarge: "it is larger than 10 MB or 40 megapixels",
  type: "it is not a still JPEG, PNG or WebP image",
  damaged: "the image is damaged or takes too long to read",
  busy: (seconds: number | null) =>
    `another upload is still running; try again ${seconds === null ? "in a moment" : `in ${seconds} seconds`}`,
  unavailable: "the server could not be reached or could not store it",
} as const;

export type UploadResult =
  | { readonly kind: "uploaded"; readonly asset: MediaAsset }
  | { readonly kind: "expired" }
  | { readonly kind: "cancelled" }
  | { readonly kind: "failed"; readonly reason: string };

/** What an upload's answer means to the Owner. */
export function uploadResult(result: ApiResult<MediaAsset>): UploadResult {
  const failed = (reason: string): UploadResult => ({ kind: "failed", reason });
  switch (result.kind) {
    case "ok":
      return { kind: "uploaded", asset: result.data };
    case "unauthenticated":
      return { kind: "expired" };
    case "too_large":
      return failed(UPLOAD_REASONS.tooLarge);
    case "invalid":
      return failed(UPLOAD_REASONS.damaged);
    case "rate_limited":
      return failed(UPLOAD_REASONS.busy(result.retryAfter));
    case "rejected":
      return failed(
        result.code === "unsupported_media_type"
          ? UPLOAD_REASONS.type
          : UPLOAD_REASONS.unavailable,
      );
    default:
      return failed(UPLOAD_REASONS.unavailable);
  }
}

export interface Upload {
  readonly done: Promise<UploadResult>;
  /** Stops it; `done` resolves to `cancelled`. */
  cancel(): void;
}

/**
 * `POST /api/media` with the raw file. `onProgress` gets whole percents of the
 * file sent; at 100 the server is still working on it. A file over the size
 * limit is refused here, without a request; everything else the API decides.
 */
export function uploadMedia(
  file: File,
  onProgress: (percent: number) => void,
  createRequest: () => XMLHttpRequest = () => new XMLHttpRequest(),
): Upload {
  if (file.size > MEDIA_LIMITS.maxBytes) {
    const refused: UploadResult = {
      kind: "failed",
      reason: UPLOAD_REASONS.tooLarge,
    };
    return { done: Promise.resolve(refused), cancel: () => undefined };
  }
  const request = createRequest();
  const done = new Promise<UploadResult>((resolve) => {
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.floor((event.loaded / event.total) * 100));
      }
    };
    request.onabort = () => resolve({ kind: "cancelled" });
    request.onerror = () =>
      resolve({ kind: "failed", reason: UPLOAD_REASONS.unavailable });
    request.onload = () => {
      const retry = request.getResponseHeader("retry-after");
      const response = new Response(request.responseText, {
        status: request.status,
        headers: retry === null ? {} : { "retry-after": retry },
      });
      void resultOf(response, mediaAssetSchema).then((result) =>
        resolve(uploadResult(result)),
      );
    };
  });
  request.open("POST", "/api/media");
  for (const [name, value] of Object.entries({
    ...requestHeaders("POST", false),
    "content-type": "application/octet-stream",
    [MEDIA_FILE_NAME_HEADER]: encodeURIComponent(file.name.toWellFormed()),
  })) {
    request.setRequestHeader(name, value);
  }
  request.send(file);
  return { done, cancel: () => request.abort() };
}
