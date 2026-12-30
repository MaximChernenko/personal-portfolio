import { CV_LIMITS, type CvDocument } from "@portfolio/contracts";
import { describe, expect, it, vi } from "vitest";
import { knownCvName, loadCv, uploadCv } from "./cv";

const document = (letter: string, fileName: string): CvDocument => ({
  sha256: letter.repeat(64),
  bytes: 245_760,
  fileName,
  uploadedAt: "2026-12-29T10:00:00.000Z",
});
const answering = (status: number, body: unknown) =>
  vi.fn(async () => Response.json(body, { status }));

describe("a stored CV's name", () => {
  it("is read once per file", async () => {
    const file = document("a", "CV 2026.pdf");
    const fetchImpl = answering(200, file);
    expect(knownCvName(file.sha256)).toBe("A PDF");
    await Promise.all([
      loadCv(file.sha256, fetchImpl),
      loadCv(file.sha256, fetchImpl),
    ]);
    await loadCv(file.sha256, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(knownCvName(file.sha256)).toBe("CV 2026.pdf (PDF, 240\u00a0KB)");
  });

  it("says when the file is gone, and is read again after a failure", async () => {
    const gone = "b".repeat(64);
    await loadCv(
      gone,
      answering(404, { title: "Not Found", status: 404, code: "not_found" }),
    );
    expect(knownCvName(gone)).toBe("A file that is no longer stored");

    const file = document("c", "Later.pdf");
    await loadCv(file.sha256, vi.fn().mockRejectedValue(new TypeError()));
    expect(knownCvName(file.sha256)).toBe("A PDF");
    await loadCv(file.sha256, answering(200, file));
    expect(knownCvName(file.sha256)).toContain("Later.pdf");
  });
});

describe("an upload of a CV", () => {
  it("over 5 MB is refused before it is sent", async () => {
    const create = vi.fn();
    const large = new File([new Uint8Array(CV_LIMITS.maxBytes + 1)], "a.pdf");
    expect(await uploadCv(large, vi.fn(), create).done).toEqual({
      kind: "failed",
      reason: "it is larger than 5 MB",
    });
    expect(create).not.toHaveBeenCalled();
  });
});
