"use client";

// One raw file sent to the API (story 15.1; the CV, story 20.3), with its
// progress and a way to stop it. XMLHttpRequest is the one browser API that
// reports how much of a request's body was sent. Its answer goes through
// `resultOf`, like every other API answer. Nothing is retried on its own;
// sending the same file again is always safe (the API keeps it once).
import { MEDIA_FILE_NAME_HEADER } from "@portfolio/contracts";
import {
  requestHeaders,
  resultOf,
  type ApiResult,
  type ResponseSchema,
} from "./api";

export type UploadResult<T> =
  | { readonly kind: "uploaded"; readonly asset: T }
  | { readonly kind: "expired" }
  | { readonly kind: "cancelled" }
  | { readonly kind: "failed"; readonly reason: string };

/** Draft copy (EXPERIENCE.md): the reasons in "Upload failed: ‹reason›." */
export interface UploadReasons {
  readonly tooLarge: string;
  readonly type: string;
  readonly damaged: string;
  readonly busy: (seconds: number | null) => string;
  readonly unavailable: string;
}

/** The same for every file. */
export const SHARED_UPLOAD_REASONS = {
  busy: (seconds: number | null) =>
    `another upload is still running; try again ${seconds === null ? "in a moment" : `in ${seconds} seconds`}`,
  unavailable: "the server could not be reached or could not store it",
} as const;

/** Draft copy: its progress, the same for every file. */
export const UPLOAD_COPY = {
  uploading: (name: string) => `Uploading ${name}`,
  processing: (name: string) => `Processing ${name}…`,
  /** In place of the percents once the whole file is sent. */
  sent: "Uploaded",
  sentProcessing: "Uploaded, processing",
} as const;

/** What an upload's answer means to the Owner. */
export function resultOfUpload<T>(
  result: ApiResult<T>,
  reasons: UploadReasons,
): UploadResult<T> {
  const failed = (reason: string): UploadResult<T> => ({
    kind: "failed",
    reason,
  });
  switch (result.kind) {
    case "ok":
      return { kind: "uploaded", asset: result.data };
    case "unauthenticated":
      return { kind: "expired" };
    case "too_large":
      return failed(reasons.tooLarge);
    case "invalid":
      return failed(reasons.damaged);
    case "rate_limited":
      return failed(reasons.busy(result.retryAfter));
    case "rejected":
      return failed(
        result.code === "unsupported_media_type"
          ? reasons.type
          : reasons.unavailable,
      );
    default:
      return failed(reasons.unavailable);
  }
}

export interface Upload<T> {
  readonly done: Promise<UploadResult<T>>;
  /** Stops it; `done` resolves to `cancelled`. */
  cancel(): void;
}

export interface UploadTarget<T> {
  readonly path: string;
  readonly schema: ResponseSchema<T>;
  readonly maxBytes: number;
  readonly reasons: UploadReasons;
}

export type CreateRequest = () => XMLHttpRequest;

/**
 * `POST` with the raw file. `onProgress` gets whole percents of the file sent;
 * at 100 the server is still working on it. A file over the size limit is
 * refused here, without a request; everything else the API decides.
 */
export function uploadFile<T>(
  { path, schema, maxBytes, reasons }: UploadTarget<T>,
  file: File,
  onProgress: (percent: number) => void,
  createRequest: CreateRequest = () => new XMLHttpRequest(),
): Upload<T> {
  if (file.size > maxBytes) {
    return {
      done: Promise.resolve({ kind: "failed", reason: reasons.tooLarge }),
      cancel: () => undefined,
    };
  }
  const request = createRequest();
  const done = new Promise<UploadResult<T>>((resolve) => {
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.floor((event.loaded / event.total) * 100));
      }
    };
    request.onabort = () => resolve({ kind: "cancelled" });
    request.onerror = () =>
      resolve({ kind: "failed", reason: reasons.unavailable });
    request.onload = () => {
      const retry = request.getResponseHeader("retry-after");
      const response = new Response(request.responseText, {
        status: request.status,
        headers: retry === null ? {} : { "retry-after": retry },
      });
      void resultOf(response, schema).then((result) =>
        resolve(resultOfUpload(result, reasons)),
      );
    };
  });
  request.open("POST", path);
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
