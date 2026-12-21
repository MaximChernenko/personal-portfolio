// Project Preview (story 8.8): slug selection and the refusal mapping. The
// builder itself is covered by project-render-model.test.ts.
import type { ProfileRenderModel, RichText } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  buildProjectPreview,
  previewSlug,
  type ProjectPreviewSource,
} from "./project-preview.js";

const MARKER = "previewSecretMarker";

function doc(text: string): RichText {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

function source(
  overrides: Partial<ProjectPreviewSource> = {},
): ProjectPreviewSource {
  return {
    schemaVersion: 1,
    body: {
      title: { en: "Portfolio CMS — Ünïcode" },
      summary: { en: doc("A headless CMS.") },
      role: { en: doc("Sole developer.") },
      keyOutcomes: { en: doc("Shipped.") },
    },
    governance: { evidenceLabel: "personal" },
    registrySlug: null,
    registeredAdrNumbers: {},
    ...overrides,
  };
}

describe("previewSlug", () => {
  it("uses the registry slug when the item has one", () => {
    expect(previewSlug(source({ registrySlug: "frozen-slug-2" }))).toBe(
      "frozen-slug-2",
    );
  });

  it("derives a provisional slug from the English title otherwise", () => {
    expect(previewSlug(source())).toBe("portfolio-cms-unicode");
  });

  it.each([
    ["no body", null],
    ["an array body", []],
    ["no title", {}],
    ["a non-object title", { title: "Portfolio CMS" }],
    ["no English title", { title: { uk: "Портфоліо" } }],
    ["a non-string English title", { title: { en: 42 } }],
  ])("falls back to the slug function's default with %s", (_name, body) => {
    expect(previewSlug(source({ body }))).toBe("project");
  });
});

/** The live Profile's model (story 13.1): the header and footer identity. */
const PROFILE: ProfileRenderModel = {
  kind: "profile",
  availableLocales: ["en"],
  contact: {},
  locales: {
    en: {
      lang: "en",
      fallback: false,
      name: "Synthetic Owner",
      professionalTitle: "Synthetic Engineer",
      introduction: ["One."],
      experience: [],
      skills: [],
      education: [],
    },
    uk: {
      lang: "en",
      fallback: true,
      name: "Synthetic Owner",
      professionalTitle: "Synthetic Engineer",
      introduction: ["One."],
      experience: [],
      skills: [],
      education: [],
    },
  },
};

describe("buildProjectPreview", () => {
  it("carries the live Profile with the model, and is unrenderable without it", () => {
    const result = buildProjectPreview(source(), PROFILE);
    expect(result.status === "ready" && result.profile).toEqual(PROFILE);
    expect(buildProjectPreview(source(), null)).toEqual({
      status: "unavailable",
      reason: "unrenderable",
    });
  });

  it("builds the render model with the provisional slug", () => {
    const result = buildProjectPreview(source(), PROFILE);
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.model.slug).toBe("portfolio-cms-unicode");
    expect(result.model.locales.en.route).toEqual({
      kind: "project",
      locale: "en",
      slug: "portfolio-cms-unicode",
    });
    expect(result.model.locales.uk.fallback).toBe(true);
  });

  it("builds with the registry slug, never the provisional one", () => {
    const result = buildProjectPreview(
      source({ registrySlug: "kept-slug" }),
      PROFILE,
    );
    expect(result.status === "ready" && result.model.slug).toBe("kept-slug");
  });

  it("previews Commercial and NDA-sensitive content for the Owner (8.7 D4)", () => {
    const result = buildProjectPreview(
      source({
        governance: { evidenceLabel: "commercial", ndaSensitive: true },
      }),
      PROFILE,
    );
    expect(result.status).toBe("ready");
    expect(JSON.stringify(result)).not.toContain("ndaSensitive");
  });

  it("maps a publish-tier refusal to not_publishable, with nothing else", () => {
    const body = { title: { en: MARKER } };
    expect(buildProjectPreview(source({ body }), PROFILE)).toEqual({
      status: "unavailable",
      reason: "not_publishable",
    });
  });

  it.each([
    ["an unknown schema version", { schemaVersion: 2 }],
    ["a Save-tier violation", { body: { title: { en: 7 } } }],
    ["an unknown key", { body: { title: { en: "T" }, [MARKER]: MARKER } }],
    ["a malformed registry slug", { registrySlug: `Bad ${MARKER}` }],
    ["unknown governance", { governance: { [MARKER]: true } }],
  ])("maps %s to unrenderable, with nothing else", (_name, overrides) => {
    const result = buildProjectPreview(source(overrides), PROFILE);
    expect(result).toEqual({ status: "unavailable", reason: "unrenderable" });
    expect(JSON.stringify(result)).not.toContain(MARKER);
  });
});

describe("ADR numbers in Preview (story 14.2)", () => {
  const A = "aaaaaaaa-0000-4000-8000-00000000000a";
  const B = "aaaaaaaa-0000-4000-8000-00000000000b";
  const adr = (id: string, title: string) => ({
    id,
    title: { en: title },
    date: "2026-12-21",
    context: { en: doc("Context.") },
    decision: { en: doc("Decision.") },
    alternatives: { en: doc("Alternatives.") },
    consequences: { en: doc("Consequences.") },
  });
  const numbers = (registeredAdrNumbers: Record<string, number>) => {
    const base = source();
    const result = buildProjectPreview(
      source({
        body: {
          ...(base.body as object),
          adrs: [adr(A, "First"), adr(B, "Second")],
        },
        registeredAdrNumbers,
      }),
      PROFILE,
    );
    if (result.status !== "ready") throw new Error(result.reason);
    return result.model.locales.en.adrs.map(({ number, title }) => [
      number,
      title,
    ]);
  };

  it("shows provisional numbers for a never-published Project", () => {
    expect(numbers({})).toEqual([
      [1, "First"],
      [2, "Second"],
    ]);
  });

  it("keeps a registered number and continues after the highest ever", () => {
    const removed = "aaaaaaaa-0000-4000-8000-00000000000c";
    expect(numbers({ [B]: 1, [removed]: 2 })).toEqual([
      [1, "Second"],
      [3, "First"],
    ]);
  });
});
