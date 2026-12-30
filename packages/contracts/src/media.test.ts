import { describe, expect, it } from "vitest";
import { LOCALES } from "./locale.js";
import {
  MEDIA_VARIANT_WIDTHS,
  mediaAssetSchema,
  mediaVariantWidths,
} from "./media.js";
import {
  ANONYMIZED_NAME_MESSAGE,
  type ProfileBody,
  profilePublishSchema,
  profileRichTexts,
  profileSaveSchema,
} from "./profile.js";
import { profileRenderModelSchema } from "./profile-render-model.js";
import {
  type ProjectBody,
  projectHasCaseStudy,
  projectPublishSchema,
  projectRichTexts,
  projectSaveSchema,
} from "./project.js";
import {
  EXPORT_SCHEMA_VERSION,
  exportMediaFiles,
  exportSchema,
  projectRenderModelSchema,
} from "./project-render-model.js";
import {
  IMAGE_ALT_MESSAGE,
  IMAGE_TEXT_MESSAGE,
  imagePublishProblem,
  placedAssetIds,
  RICH_TEXT_LIMITS,
  type RichText,
  richTextBlockTexts,
  richTextHasText,
  richTextImages,
  richTextSchema,
} from "./rich-text.js";
import type { MediaRef } from "./routes.js";

/* Images in rich text, the publish tier, the render models and the export
 * (stories 15.1 and 15.2). */

const ASSET = "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00";
const OTHER = "1c8e2b41-7d2e-4a6f-8b25-6e3d9f8a2b11";

const attrs = (over: Record<string, unknown> = {}) => ({
  assetId: ASSET,
  alt: "A synthetic diagram",
  decorative: false,
  illustrative: false,
  ...over,
});
const image = (over: Record<string, unknown> = {}) => ({
  type: "image",
  attrs: attrs(over),
});
const paragraph = (text: string) => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const doc = (...content: unknown[]) => ({ type: "doc", content }) as RichText;
const text = (value: string) => doc(paragraph(value));
const paths = (result: { error?: { issues: { path: PropertyKey[] }[] } }) =>
  (result.error?.issues ?? []).map((issue) => issue.path.join("."));

describe("the image node (R10)", () => {
  it.each([
    ["meaningful with alt text", {}],
    ["meaningful, alt text still missing", { alt: "" }],
    ["decorative", { alt: "", decorative: true }],
    ["Illustrative", { illustrative: true }],
    ["with a width and a side", { width: 45, align: "center" }],
    ["at the smallest width", { width: 10, align: "right" }],
    ["at the largest stored width", { width: 95 }],
    [
      "the longest alt text",
      { alt: "a".repeat(RICH_TEXT_LIMITS.maxAltLength) },
    ],
  ])("accepts %s unchanged", (_name, over) => {
    const value = doc(paragraph("a"), image(over));
    const result = richTextSchema.safeParse(value);
    expect(result.success).toBe(true);
    expect(result.data).toEqual(value);
  });

  it.each([
    ["decorative with alt text", { decorative: true }],
    [
      "decorative and Illustrative",
      { alt: "", decorative: true, illustrative: true },
    ],
    ["a URL for an asset", { assetId: "https://example.org/a.png" }],
    ["an uppercase id", { assetId: ASSET.toUpperCase() }],
    ["a src beside the id", { src: "/a.png" }],
    [
      "alt text over the limit",
      { alt: "a".repeat(RICH_TEXT_LIMITS.maxAltLength + 1) },
    ],
    ["blank alt text", { alt: "  " }],
    ["a width under the least", { width: 5 }],
    ["the default width, which is not stored", { width: 100 }],
    ["a width over the column", { width: 105 }],
    ["a width between two steps", { width: 42 }],
    ["a fractional width", { width: 12.5 }],
    ["a width in words", { width: "50" }],
    ["the default side, which is not stored", { align: "left" }],
    ["another side", { align: "float" }],
    ["padded alt text", { alt: " a" }],
    ["a line feed in alt text", { alt: "a\nb" }],
    ["a missing choice", { decorative: undefined }],
  ])("refuses %s", (_name, over) => {
    expect(richTextSchema.safeParse(doc(image(over))).success).toBe(false);
  });

  it("refuses an image inside a list, at either level", () => {
    const item = (...content: unknown[]) => ({ type: "listItem", content });
    const list = (...content: unknown[]) => ({ type: "bulletList", content });
    expect(
      richTextSchema.safeParse(doc(list(item(paragraph("a"), image()))))
        .success,
    ).toBe(false);
    expect(
      richTextSchema.safeParse(
        doc(list(item(paragraph("a"), list(item(paragraph("b"), image()))))),
      ).success,
    ).toBe(false);
  });

  it("counts images as blocks", () => {
    const images = (count: number) =>
      doc(...Array.from({ length: count }, () => image()));
    expect(
      richTextSchema.safeParse(images(RICH_TEXT_LIMITS.maxBlocks)).success,
    ).toBe(true);
    expect(
      paths(richTextSchema.safeParse(images(RICH_TEXT_LIMITS.maxBlocks + 1))),
    ).toEqual(["content"]);
  });

  it("is no text, but its alt text is read with the texts", () => {
    const value = doc(
      image({ alt: "Acme" }),
      image({ alt: "", decorative: true }),
    );
    expect(richTextHasText(value)).toBe(false);
    expect(richTextBlockTexts(value)).toEqual(["Acme", ""]);
    expect(richTextImages(doc(paragraph("a"), image()))).toEqual([image()]);
  });
});

describe("Publish", () => {
  it("names the one problem of a value with images", () => {
    expect(imagePublishProblem(text("a"))).toBeUndefined();
    expect(imagePublishProblem(doc(paragraph("a"), image()))).toBeUndefined();
    expect(
      imagePublishProblem(
        doc(paragraph("a"), image({ alt: "", decorative: true })),
      ),
    ).toBeUndefined();
    expect(imagePublishProblem(doc(paragraph("a"), image({ alt: "" })))).toBe(
      IMAGE_ALT_MESSAGE,
    );
    expect(imagePublishProblem(doc(image({ alt: "" })))).toBe(
      IMAGE_TEXT_MESSAGE,
    );
    expect(imagePublishProblem(doc(image(), { type: "paragraph" }))).toBe(
      IMAGE_TEXT_MESSAGE,
    );
  });

  const ID = "00000000-0000-4000-8000-000000000001";
  const project = (body: Partial<Record<keyof ProjectBody, unknown>> = {}) => ({
    body: {
      title: { en: "A" },
      summary: { en: text("a") },
      role: { en: text("a") },
      keyOutcomes: { en: text("a") },
      ...body,
    },
    governance: { evidenceLabel: "personal" as const },
  });
  const noAlt = doc(paragraph("a"), image({ alt: "" }));
  const adr = (part: Record<string, unknown>) => ({
    id: ID,
    title: { en: "A" },
    date: "2026-12-21",
    context: { en: text("a") },
    decision: { en: text("a") },
    alternatives: { en: text("a") },
    consequences: { en: text("a") },
    ...part,
  });

  it.each([
    ["summary, English", { summary: { en: noAlt } }, "body.summary.en"],
    [
      "summary, Ukrainian",
      { summary: { en: text("a"), uk: noAlt } },
      "body.summary.uk",
    ],
    ["role", { role: { en: noAlt } }, "body.role.en"],
    ["key outcomes", { keyOutcomes: { en: noAlt } }, "body.keyOutcomes.en"],
    ["problem", { problem: { en: noAlt } }, "body.problem.en"],
    [
      "constraints",
      { problem: { en: text("a") }, constraints: { en: noAlt } },
      "body.constraints.en",
    ],
    [
      "architecture",
      { problem: { en: text("a") }, architecture: { en: noAlt } },
      "body.architecture.en",
    ],
    [
      "an ADR part",
      { adrs: [adr({ alternatives: { en: noAlt } })] },
      "body.adrs.0.alternatives.en",
    ],
  ])(
    "a Project saves without alt text, and is not published: %s",
    (_name, body, path) => {
      expect(projectSaveSchema.safeParse(project(body)).success).toBe(true);
      const result = projectPublishSchema.safeParse(project(body));
      expect(paths(result)).toEqual([path]);
      expect(result.error?.issues[0]?.message).toBe(IMAGE_ALT_MESSAGE);
    },
  );

  it("asks for text once in a required field that holds only an image", () => {
    const value = project({ summary: { en: doc(image()) } });
    expect(projectSaveSchema.safeParse(value).success).toBe(true);
    const result = projectPublishSchema.safeParse(value);
    expect(paths(result)).toEqual(["body.summary.en"]);
    expect(result.error?.issues[0]?.message).toBe(IMAGE_TEXT_MESSAGE);
  });

  it("never lets an image vanish with a value that counts as absent", () => {
    // Without the rule these are published and the image silently is not.
    for (const body of [
      { summary: { en: text("a"), uk: doc(image()) } },
      { constraints: { en: doc(image()) } },
    ]) {
      const value = project(body);
      expect(projectHasCaseStudy(value.body as ProjectBody)).toBe(false);
      const result = projectPublishSchema.safeParse(value);
      expect(result.error?.issues.map(({ message }) => message)).toEqual([
        IMAGE_TEXT_MESSAGE,
      ]);
    }
  });

  it("publishes images with alt text in every field", () => {
    const ok = doc(paragraph("a"), image());
    const body = {
      summary: { en: ok, uk: ok },
      role: { en: ok },
      keyOutcomes: { en: ok },
      problem: { en: ok },
      constraints: { en: ok },
      architecture: { en: ok },
      adrs: [
        adr({
          context: { en: ok },
          decision: { en: ok },
          alternatives: { en: ok },
          consequences: { en: ok },
        }),
      ],
    };
    const result = projectPublishSchema.safeParse(project(body));
    expect(result.error?.issues ?? []).toEqual([]);
    // Every rich-text field is walked.
    expect(
      projectRichTexts(project(body).body as unknown as ProjectBody).map(
        ({ path }) => path.join("."),
      ),
    ).toEqual([
      "summary.en",
      "summary.uk",
      "role.en",
      "keyOutcomes.en",
      "problem.en",
      "constraints.en",
      "architecture.en",
      "adrs.0.context.en",
      "adrs.0.decision.en",
      "adrs.0.alternatives.en",
      "adrs.0.consequences.en",
    ]);
  });

  const profile = (summary: unknown, employerName = "Acme") => ({
    body: {
      name: { en: "A" },
      professionalTitle: { en: "A" },
      introduction: { en: ["A"] },
      experience: [
        {
          id: ID,
          roleTitle: { en: "A" },
          period: { start: { year: 2024, month: 1 } },
          summary,
          employerDisclosure: "anonymized",
          employerName,
          employerDescriptor: { en: "A company" },
        },
      ],
    },
    governance: { experience: { [ID]: { ndaSensitive: false } } },
  });

  it("applies to an Experience summary", () => {
    const value = profile({ en: noAlt, uk: doc(image()) });
    expect(profileSaveSchema.safeParse(value).success).toBe(true);
    expect(
      profileRichTexts(value.body as unknown as ProfileBody).map(
        ({ path }) => path,
      ),
    ).toEqual([
      ["experience", 0, "summary", "en"],
      ["experience", 0, "summary", "uk"],
    ]);
    const result = profilePublishSchema.safeParse(value);
    expect(
      result.error?.issues.map(({ path, message }) => [
        path.join("."),
        message,
      ]),
    ).toEqual([
      ["body.experience.0.summary.en", IMAGE_ALT_MESSAGE],
      ["body.experience.0.summary.uk", IMAGE_TEXT_MESSAGE],
    ]);
  });

  it("finds an Anonymized employer's name in alt text", () => {
    const value = profile({
      en: doc(paragraph("a"), image({ alt: "The ACME dashboard" })),
    });
    const result = profilePublishSchema.safeParse(value);
    expect(
      result.error?.issues.map(({ path, message }) => [
        path.join("."),
        message,
      ]),
    ).toEqual([["body.experience.0.summary.en", ANONYMIZED_NAME_MESSAGE]]);
  });
});

describe("placed assets", () => {
  it("lists each asset once, in order", () => {
    expect(
      placedAssetIds([
        { path: [], doc: doc(image({ assetId: OTHER }), image()) },
        { path: [], doc: doc(image({ alt: "Another alt" })) },
      ]),
    ).toEqual([OTHER, ASSET]);
  });
});

describe("variants", () => {
  it.each<[number, number[]]>([
    [2560, [320, 640, 960, 1280, 1920]],
    [1920, [320, 640, 960, 1280, 1920]],
    [1919, [320, 640, 960, 1280, 1919]],
    [1280, [320, 640, 960, 1280]],
    [700, [320, 640, 700]],
    [320, [320]],
    [1, [1]],
  ])("a master %i px wide", (width, expected) => {
    expect(mediaVariantWidths(width)).toEqual(expected);
    expect(MEDIA_VARIANT_WIDTHS).toEqual([320, 640, 960, 1280, 1920]);
  });
});

const ref = (assetId = ASSET): MediaRef => ({
  assetId,
  sha256: "a".repeat(64),
  width: 1000,
  height: 500,
  variantWidths: [320, 640, 960, 1000],
});

it("an asset adds only its file name and time to a media ref", () => {
  const asset = {
    ...ref(),
    fileName: "a.png",
    uploadedAt: "2026-12-22T10:00:00.000Z",
  };
  expect(mediaAssetSchema.safeParse(asset).success).toBe(true);
  expect(
    mediaAssetSchema.safeParse({ ...asset, contentHash: "x" }).success,
  ).toBe(false);
});

describe("render models and the export", () => {
  const projectModel = (
    summary: RichText,
    media?: readonly MediaRef[],
    adrContext?: RichText,
  ) => ({
    kind: "project",
    slug: "a",
    availableLocales: ["en"],
    evidenceLabel: "personal",
    technologies: [],
    locales: Object.fromEntries(
      LOCALES.map((locale) => [
        locale,
        {
          lang: "en",
          fallback: locale !== "en",
          route: { kind: "project", locale, slug: "a" },
          title: "A",
          summary,
          role: text("a"),
          keyOutcomes: text("a"),
          adrs:
            adrContext === undefined
              ? []
              : [
                  {
                    number: 1,
                    lang: "en",
                    route: { kind: "adr", locale, slug: "a", number: 1 },
                    title: "A",
                    date: "2026-12-21",
                    context: adrContext,
                    decision: text("a"),
                    alternatives: text("a"),
                    consequences: text("a"),
                  },
                ],
        },
      ]),
    ),
    ...(media === undefined ? {} : { media }),
  });
  const profileModel = (summary: RichText, media?: readonly MediaRef[]) => ({
    kind: "profile",
    availableLocales: ["en"],
    contact: {},
    locales: Object.fromEntries(
      LOCALES.map((locale) => [
        locale,
        {
          lang: "en",
          fallback: locale !== "en",
          name: "A",
          professionalTitle: "A",
          introduction: ["A"],
          experience: [
            {
              roleTitle: "A",
              employer: "A",
              period: { start: { year: 2024, month: 1 } },
              summary,
            },
          ],
          skills: [],
          education: [],
        },
      ]),
    ),
    ...(media === undefined ? {} : { media }),
  });
  const placed = doc(paragraph("a"), image());

  it.each([
    ["Project", projectRenderModelSchema, projectModel],
    ["Profile", profileRenderModelSchema, profileModel],
  ] as const)(
    "a %s's media is exactly what it places",
    (_name, schema, model) => {
      const ok = (value: unknown) => schema.safeParse(value).success;
      expect(ok(model(text("a")))).toBe(true);
      expect(ok(model(placed, [ref()]))).toBe(true);
      expect(ok(model(placed))).toBe(false);
      expect(ok(model(placed, [ref(OTHER)]))).toBe(false);
      expect(ok(model(placed, [ref(), ref()]))).toBe(false);
      expect(ok(model(placed, [ref(), ref(OTHER)]))).toBe(false);
      expect(ok(model(text("a"), [ref()]))).toBe(false);
      expect(ok(model(text("a"), []))).toBe(false);
    },
  );

  it("an image in an ADR counts", () => {
    const parse = (media?: MediaRef[]) =>
      projectRenderModelSchema.safeParse(
        projectModel(text("a"), media, placed),
      );
    expect(parse().success).toBe(false);
    expect(parse([ref()]).success).toBe(true);
  });

  const envelope = (project: unknown, profile: unknown) => ({
    exportSchemaVersion: EXPORT_SCHEMA_VERSION,
    contentVersion: 1,
    commit: "a".repeat(40),
    profile,
    projects: [project],
    featured: [],
  });

  it("the export carries images, each with its asset (story 15.2)", () => {
    const parse = (project: unknown, profile: unknown) =>
      exportSchema.safeParse(envelope(project, profile));
    const none = projectModel(text("a"));
    const noProfile = profileModel(text("a"));
    expect(parse(none, noProfile).success).toBe(true);
    expect(parse(projectModel(placed, [ref()]), noProfile).success).toBe(true);
    expect(parse(none, profileModel(placed, [ref()])).success).toBe(true);
    // An image whose asset the snapshot did not have fails the whole export.
    expect(paths(parse(projectModel(placed), noProfile))).toEqual([
      "projects.0.media",
    ]);
    expect(paths(parse(none, profileModel(placed)))).toEqual(["profile.media"]);
  });

  it("lists every variant of every placed asset once, and nothing else", () => {
    const shared = { ...ref(), variantWidths: [320, 640] };
    const other = {
      ...ref(OTHER),
      sha256: "b".repeat(64),
      variantWidths: [320],
    };
    const both = doc(paragraph("a"), image(), image({ assetId: OTHER }));
    const files = (project: unknown, profile: unknown) =>
      exportMediaFiles(exportSchema.parse(envelope(project, profile)));
    expect(files(projectModel(text("a")), profileModel(text("a")))).toEqual([]);
    expect(
      files(
        projectModel(both, [shared, other]),
        profileModel(placed, [shared]),
      ),
    ).toEqual([
      {
        assetId: ASSET,
        width: 320,
        path: `/media/${shared.sha256}/320.webp`,
      },
      {
        assetId: ASSET,
        width: 640,
        path: `/media/${shared.sha256}/640.webp`,
      },
      { assetId: OTHER, width: 320, path: `/media/${other.sha256}/320.webp` },
    ]);
  });
});
