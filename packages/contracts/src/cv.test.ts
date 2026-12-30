import { describe, expect, it } from "vitest";
import {
  cvDocumentSchema,
  cvFileName,
  ownerCvPath,
  ownerCvPreviewPath,
} from "./cv.js";
import { CV_LIMITS, cvRefSchema, cvSchema } from "./cv-ref.js";
import { profileBodySchema } from "./profile.js";

const HASH = "a".repeat(64);

describe("the CV contract (story 20.3)", () => {
  it("names the file by its hash only in the Profile's body", () => {
    expect(profileBodySchema.safeParse({}).success).toBe(true);
    expect(profileBodySchema.safeParse({ cv: { sha256: HASH } }).success).toBe(
      true,
    );
    for (const cv of [
      { sha256: "A".repeat(64) },
      { sha256: HASH.slice(1) },
      { sha256: HASH, fileName: "cv.pdf" },
      {},
      null,
    ]) {
      expect(cvSchema.safeParse(cv).success).toBe(false);
      expect(profileBodySchema.safeParse({ cv }).success).toBe(false);
    }
  });

  it("carries the hash and the size into the render model, never the name", () => {
    const parse = (value: unknown) => cvRefSchema.safeParse(value).success;
    expect(parse({ sha256: HASH, bytes: CV_LIMITS.maxBytes })).toBe(true);
    expect(parse({ sha256: HASH, bytes: CV_LIMITS.maxBytes + 1 })).toBe(false);
    expect(parse({ sha256: HASH, bytes: 0 })).toBe(false);
    expect(parse({ sha256: HASH, bytes: 1, fileName: "x.pdf" })).toBe(false);
    expect(
      cvDocumentSchema.safeParse({
        sha256: HASH,
        bytes: 1,
        fileName: "x.pdf",
        uploadedAt: "2026-12-29T10:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("has one Owner-only address per file", () => {
    expect(ownerCvPath(HASH)).toBe(`/api/profile/cv/${HASH}/file`);
    expect(ownerCvPreviewPath(HASH)).toBe(`/api/profile/cv/${HASH}/preview`);
  });

  it.each([
    ["Maksym Chernenko", "Maksym-Chernenko-CV.pdf"],
    ["  Zoë  O'Neil ", "Zoe-O-Neil-CV.pdf"],
    ['a"; filename=evil\r\nX: y', "a-filename-evil-X-y-CV.pdf"],
    ["Максим", "CV.pdf"],
  ])("saves the file of %j as %s", (name, file) => {
    expect(cvFileName(name)).toBe(file);
  });
});
