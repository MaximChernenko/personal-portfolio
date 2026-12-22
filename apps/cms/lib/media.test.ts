import type { MediaAsset } from "@portfolio/contracts";
import { MEDIA_LIMITS } from "@portfolio/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  mediaUrl,
  UPLOAD_REASONS,
  uploadMedia,
  uploadResult,
  type UploadResult,
} from "./media";

const ASSET: MediaAsset = {
  assetId: "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00",
  sha256: "a".repeat(64),
  width: 700,
  height: 350,
  variantWidths: [320, 640, 700],
  fileName: "Photo.png",
  uploadedAt: "2026-12-22T10:00:00.000Z",
};

/** An XMLHttpRequest the test answers. */
function fakeRequest() {
  const headers: Record<string, string> = {};
  const answerHeaders: Record<string, string> = {};
  const request = {
    upload: {} as { onprogress?: (event: object) => void },
    status: 0,
    responseText: "",
    onload: () => undefined as void,
    onerror: () => undefined as void,
    onabort: () => undefined as void,
    open: vi.fn(),
    send: vi.fn(),
    abort: () => request.onabort(),
    setRequestHeader: (name: string, value: string) => {
      headers[name] = value;
    },
    getResponseHeader: (name: string) => answerHeaders[name] ?? null,
  };
  return {
    request,
    headers,
    answer(status: number, body: unknown, extra: Record<string, string> = {}) {
      Object.assign(answerHeaders, extra);
      request.status = status;
      request.responseText = JSON.stringify(body);
      request.onload();
    },
  };
}

const start = (file: File, onProgress = vi.fn()) => {
  const fake = fakeRequest();
  const upload = uploadMedia(
    file,
    onProgress,
    () => fake.request as unknown as XMLHttpRequest,
  );
  return { ...fake, upload, onProgress };
};

const file = (name = "Photo.png") => new File(["bytes"], name);
const problem = (status: number, code: string) => ({
  title: "Refused",
  status,
  code,
});

describe("an upload", () => {
  it("sends the raw file with the CSRF header and its name, once", async () => {
    const photo = file("Київ 1.png");
    const { request, headers, answer, upload, onProgress } = start(photo);
    expect(request.open).toHaveBeenCalledWith("POST", "/api/media");
    expect(request.send).toHaveBeenCalledExactlyOnceWith(photo);
    expect(headers).toEqual({
      "x-portfolio-csrf": "1",
      "content-type": "application/octet-stream",
      "x-file-name": encodeURIComponent("Київ 1.png"),
    });
    request.upload.onprogress!({ lengthComputable: true, loaded: 1, total: 3 });
    request.upload.onprogress!({
      lengthComputable: false,
      loaded: 2,
      total: 0,
    });
    request.upload.onprogress!({ lengthComputable: true, loaded: 3, total: 3 });
    expect(onProgress.mock.calls).toEqual([[33], [100]]);
    answer(201, ASSET);
    expect(await upload.done).toEqual({ kind: "uploaded", asset: ASSET });
  });

  it.each<[number, unknown, Record<string, string>, UploadResult]>([
    [401, problem(401, "unauthenticated"), {}, { kind: "expired" }],
    [
      413,
      problem(413, "payload_too_large"),
      {},
      { kind: "failed", reason: UPLOAD_REASONS.tooLarge },
    ],
    [
      415,
      problem(415, "unsupported_media_type"),
      {},
      { kind: "failed", reason: UPLOAD_REASONS.type },
    ],
    [
      422,
      problem(422, "validation_failed"),
      {},
      { kind: "failed", reason: UPLOAD_REASONS.damaged },
    ],
    [
      429,
      problem(429, "rate_limited"),
      { "retry-after": "10" },
      { kind: "failed", reason: UPLOAD_REASONS.busy(10) },
    ],
    [
      502,
      problem(502, "upstream_unavailable"),
      {},
      { kind: "failed", reason: UPLOAD_REASONS.unavailable },
    ],
    [
      201,
      { ...ASSET, sha256: "no" },
      {},
      { kind: "failed", reason: UPLOAD_REASONS.unavailable },
    ],
  ])("a %i says what it means", async (status, body, headers, expected) => {
    const { answer, upload } = start(file());
    answer(status, body, headers);
    expect(await upload.done).toEqual(expected);
  });

  it("ends when the connection does, or when it is cancelled", async () => {
    const lost = start(file());
    lost.request.onerror();
    expect(await lost.upload.done).toEqual({
      kind: "failed",
      reason: UPLOAD_REASONS.unavailable,
    });
    const cancelled = start(file());
    cancelled.upload.cancel();
    expect(await cancelled.upload.done).toEqual({ kind: "cancelled" });
  });

  it("is not sent over the size limit", async () => {
    const large = new File(
      [new Uint8Array(MEDIA_LIMITS.maxBytes + 1)],
      "a.jpg",
    );
    const { request, upload } = start(large);
    expect(await upload.done).toEqual({
      kind: "failed",
      reason: UPLOAD_REASONS.tooLarge,
    });
    expect(request.send).not.toHaveBeenCalled();
  });
});

it("a 429 without a retry time says so", () => {
  expect(uploadResult({ kind: "rate_limited", retryAfter: null })).toEqual({
    kind: "failed",
    reason: UPLOAD_REASONS.busy(null),
  });
});

it("asks for the smallest variant that is large enough", () => {
  const url = (width: number) => mediaUrl(ASSET, width).split("/").at(-1);
  expect([100, 320, 321, 640, 5000].map(url)).toEqual([
    "320",
    "320",
    "640",
    "640",
    "700",
  ]);
});
