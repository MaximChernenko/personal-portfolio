"use client";

// The Profile's CV in the CMS (story 20.3; EXPERIENCE.md "CV field"): its
// upload, and what a file is called. The form holds only a file's hash; its
// name and size come from the API, once per file, because a file with a hash
// never changes.
import {
  CV_LIMITS,
  cvDocumentSchema,
  type CvDocument,
} from "@portfolio/contracts";
import { pdfSize } from "@portfolio/public-ui/site";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { apiRequest } from "./api";
import {
  SHARED_UPLOAD_REASONS,
  uploadFile,
  type CreateRequest,
  type Upload,
  type UploadTarget,
} from "./upload";

/** Draft copy; the upload's progress and failure are the Media field's. */
export const CV_COPY = {
  label: "CV",
  hint: "One PDF for both languages, up to 5 MB. The Homepage and the Profile page offer it as a download.",
  /** Publish Review's section, which repeats `check` and `caches`. */
  reviewTitle: "This version has a CV",
  check:
    "Anyone can download and copy it once it is published. Check it first for your phone number, your home address, client names and the file’s own properties, such as its author and title. The CMS does not check the PDF for personal or confidential information.",
  caches:
    "Old copies may remain accessible in caches for some time after replacement or removal.",
  none: "No CV.",
  loading: "Reading the file’s name…",
  failed: "Could not read the file’s name. The file is kept.",
  missing: "This file is no longer stored. Choose it again or remove it.",
  choose: "Choose a PDF",
  download: "Download",
  replace: "Replace",
  remove: "Remove",
  previewTitle: "First page of the CV",
  noPreview: "No preview in this browser. Download it to read it.",
  /** The end of each icon button's name. */
  of: "CV",
  started: (name: string) => `Uploading ${name}.`,
  uploaded: (name: string) => `${name} is uploaded. Save to keep it.`,
  removed: "The CV is removed. Save to keep the change.",
  cancelUpload: "Cancel upload",
  cancelled: "Upload cancelled.",
  uploadFailed: (reason: string) =>
    `Upload failed: ${reason}. The CV did not change.`,
  tryAgain: "Try again",
  chooseFile: "Choose another file",
} as const;

const TARGET: UploadTarget<CvDocument> = {
  path: "/api/profile/cv",
  schema: cvDocumentSchema,
  maxBytes: CV_LIMITS.maxBytes,
  reasons: {
    ...SHARED_UPLOAD_REASONS,
    tooLarge: "it is larger than 5 MB",
    type: "it is not a PDF",
    damaged: "the PDF is cut off",
  },
};

/** What is known of a stored file. */
export type CvLoad =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly document: CvDocument }
  /** The API does not hold it: a Save of it is refused. */
  | { readonly kind: "missing" }
  | { readonly kind: "failed" };

const LOADING: CvLoad = { kind: "loading" };
let known: ReadonlyMap<string, CvLoad> = new Map();
const listeners = new Set<() => void>();

function remember(hash: string, load: CvLoad): void {
  known = new Map(known).set(hash, load);
  for (const listener of listeners) listener();
}

/** `GET /api/profile/cv/:sha256`, unless the answer is known. */
export async function loadCv(
  hash: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const load = known.get(hash);
  if (load !== undefined && load.kind !== "failed") return;
  remember(hash, LOADING);
  const result = await apiRequest(
    {
      method: "GET",
      path: `/api/profile/cv/${hash}`,
      schema: cvDocumentSchema,
    },
    fetchImpl,
  );
  remember(
    hash,
    result.kind === "ok"
      ? { kind: "ready", document: result.data }
      : { kind: result.kind === "not_found" ? "missing" : "failed" },
  );
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The file with this hash, read when it is not known; `null` for none. */
export function useCv(hash: string | null): CvLoad | null {
  useEffect(() => {
    if (hash !== null) void loadCv(hash);
  }, [hash]);
  const snapshot = useCallback(
    () => (hash === null ? null : (known.get(hash) ?? LOADING)),
    [hash],
  );
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** "CV 2026.pdf, PDF, 240 KB", or what can be said without it. */
export function cvName(load: CvLoad | undefined): string {
  switch (load?.kind) {
    case "ready":
      return `${load.document.fileName} (${pdfSize(load.document.bytes, "en")})`;
    case "missing":
      return "A file that is no longer stored";
    default:
      return "A PDF";
  }
}

/** The name of the file with this hash, as far as it is known. */
export const knownCvName = (hash: string) => cvName(known.get(hash));

/** Uploads a CV; the file is known from then on. It is not saved by this. */
export function uploadCv(
  file: File,
  onProgress: (percent: number) => void,
  createRequest?: CreateRequest,
): Upload<CvDocument> {
  const upload = uploadFile(TARGET, file, onProgress, createRequest);
  return {
    cancel: upload.cancel,
    done: upload.done.then((result) => {
      if (result.kind === "uploaded") {
        remember(result.asset.sha256, {
          kind: "ready",
          document: result.asset,
        });
      }
      return result;
    }),
  };
}
