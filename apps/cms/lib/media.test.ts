import type { LibraryAsset, MediaAsset } from "@portfolio/contracts";
import { MEDIA_LIMITS } from "@portfolio/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  addMedia,
  currentMedia,
  deleteMedia,
  loadMedia,
  mediaUrl,
  UPLOAD_REASONS,
  uploadMedia,
} from "./media";
import { resultOfUpload, type UploadResult } from "./upload";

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

  it.each<[number, unknown, Record<string, string>, UploadResult<MediaAsset>]>([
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
  expect(
    resultOfUpload({ kind: "rate_limited", retryAfter: null }, UPLOAD_REASONS),
  ).toEqual({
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

describe("the library (story 20.3)", () => {
  const list = (...items: LibraryAsset[]) => answering(200, { items });
  const answering = (status: number, body: unknown) =>
    vi.fn(async (path: string, init?: RequestInit) => {
      void [path, init];
      return status === 204
        ? new Response(null, { status })
        : Response.json(body, { status });
    });
  const as = (impl: unknown) => impl as typeof fetch;
  const unused: LibraryAsset = { ...ASSET, inUse: false };

  it("drops a deleted image at once, and one that was gone already", async () => {
    for (const answer of [
      answering(204, null),
      answering(404, problem(404, "not_found")),
    ]) {
      await loadMedia(as(list(unused)));
      expect(currentMedia().items).toEqual([unused]);
      expect(await deleteMedia(ASSET.assetId, as(answer))).toBe("deleted");
      expect(answer.mock.calls[0]?.[0]).toBe(`/api/media/${ASSET.assetId}`);
      expect(answer.mock.calls[0]?.[1]).toMatchObject({ method: "DELETE" });
      expect(currentMedia().items).toEqual([]);
    }
  });

  it("keeps a deleted image out when an older read answers after the deletion", async () => {
    let answer: (response: Response) => void = () => undefined;
    const late = loadMedia(
      vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))),
    );
    expect(
      await deleteMedia(
        unused.assetId,
        vi.fn(async () => new Response(null, { status: 204 })),
      ),
    ).toBe("deleted");
    answer(Response.json({ items: [unused] }));
    await late;
    expect(currentMedia()).toMatchObject({ status: "ready", items: [] });
  });

  it("reads the library again when the image is in use after all", async () => {
    await loadMedia(as(list(unused)));
    const answer = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(problem(409, "media_in_use"), { status: 409 }),
      )
      .mockResolvedValueOnce(
        Response.json({ items: [{ ...unused, inUse: true }] }),
      );
    expect(await deleteMedia(ASSET.assetId, as(answer))).toBe("in_use");
    expect(currentMedia().items).toEqual([{ ...ASSET, inUse: true }]);
  });

  it("keeps the image when the answer is no answer", async () => {
    await loadMedia(as(list(unused)));
    for (const [answer, expected] of [
      [answering(401, problem(401, "unauthenticated")), "expired"],
      [answering(503, problem(503, "lock_timeout")), "failed"],
      [vi.fn().mockRejectedValue(new TypeError()), "failed"],
    ] as const) {
      expect(await deleteMedia(ASSET.assetId, as(answer))).toBe(expected);
      expect(currentMedia().items).toEqual([unused]);
    }
  });

  it("knows after a repeated upload that the image is in use", async () => {
    await loadMedia(as(list({ ...unused, inUse: true })));
    addMedia(ASSET);
    expect(currentMedia().items).toEqual([{ ...ASSET, inUse: true }]);
  });
});
