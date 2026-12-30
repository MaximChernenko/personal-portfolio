// The CV upload's own rules (story 20.3): what counts as a whole PDF, and the
// name an attachment is saved under. Storing and serving are in
// cv.integration.test.ts.
import { describe, expect, it } from "vitest";
import { testPdf } from "#api/testing/pdf.js";
import { attachment, checkPdf } from "./cv.js";

describe("checkPdf", () => {
  it("accepts a whole PDF, with a few bytes after its end too", () => {
    expect(() => checkPdf(testPdf())).not.toThrow();
    expect(() =>
      checkPdf(Buffer.concat([testPdf(), Buffer.alloc(200, 0x20)])),
    ).not.toThrow();
  });

  it.each([
    ["nothing", Buffer.alloc(0), "unsupported"],
    ["a renamed image", Buffer.from("\x89PNG\r\n\x1a\n%%EOF"), "unsupported"],
    [
      "a PDF that does not start the file",
      Buffer.concat([Buffer.from(" "), testPdf()]),
      "unsupported",
    ],
    ["a cut-off one", testPdf().subarray(0, -10), "damaged"],
    [
      "one with its end far before the file's",
      Buffer.concat([testPdf(), Buffer.alloc(2_000)]),
      "damaged",
    ],
  ])("refuses %s", (_name, bytes, reason) => {
    expect(() => checkPdf(bytes)).toThrow(expect.objectContaining({ reason }));
  });
});

describe("attachment", () => {
  it("keeps any name out of the header's own syntax", () => {
    expect(attachment("CV 2026.pdf")).toBe(
      "attachment; filename=\"CV 2026.pdf\"; filename*=UTF-8''CV%202026.pdf",
    );
    expect(attachment('Резюме "x" (1).pdf')).toBe(
      "attachment; filename=\"______ _x_ (1).pdf\"; filename*=UTF-8''" +
        "%D0%A0%D0%B5%D0%B7%D1%8E%D0%BC%D0%B5%20%22x%22%20%281%29.pdf",
    );
  });
});
