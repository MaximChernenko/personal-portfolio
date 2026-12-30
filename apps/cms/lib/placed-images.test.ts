import type { RichText } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { placedInForm } from "./placed-images";

const A = "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00";
const B = "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a01";
const withImage = (assetId: string) =>
  ({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "x" }] },
      {
        type: "image",
        attrs: { assetId, alt: "", decorative: true, illustrative: false },
      },
    ],
  }) as RichText;

describe("placedInForm (story 20.3)", () => {
  it("finds the images of every field, in both languages, and nothing else", () => {
    expect(
      placedInForm({
        "title-en": A,
        "summary-en": withImage(B),
        "experience.x.summary-uk": withImage(A),
        periodStart: { year: 2024, month: 1 },
        technologies: ["a"],
        periodEnd: null,
      }),
    ).toEqual(new Set([B, A]));
    expect(placedInForm({ "title-en": A })).toEqual(new Set());
  });
});
