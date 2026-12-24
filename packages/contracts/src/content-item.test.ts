import { describe, expect, expectTypeOf, it } from "vitest";
import { CONTENT_ITEM_ID_MAX, contentItemIdSchema } from "./content-item-id.js";
import {
  CONTENT_STATES,
  type ContentState,
  type ProjectItem,
  type ProjectListItem,
  contentStateSchema,
  projectItemSchema,
  projectListItemSchema,
  projectListSchema,
  savedAtSchema,
} from "./content-item.js";
import type {
  ProjectBody,
  ProjectGovernance,
  ProjectTier1Field,
} from "./project.js";

describe("contentStateSchema", () => {
  it("lists the four Content States, each once", () => {
    expect(CONTENT_STATES).toEqual([
      "draft",
      "published",
      "published_with_pending_changes",
      "unpublished",
    ]);
    expectTypeOf<ContentState>().toEqualTypeOf<
      "draft" | "published" | "published_with_pending_changes" | "unpublished"
    >();
  });

  it.each(CONTENT_STATES)("accepts %s", (state) => {
    expect(contentStateSchema.parse(state)).toBe(state);
  });

  it.each(["Draft", "pending", "", null, 0])("rejects %s", (state) => {
    expect(contentStateSchema.safeParse(state).success).toBe(false);
  });
});

describe("contentItemIdSchema", () => {
  it.each(["1", "42", "1000000000000", CONTENT_ITEM_ID_MAX])(
    "accepts %s",
    (id) => {
      expect(contentItemIdSchema.parse(id)).toBe(id);
    },
  );

  it.each([
    ["zero", "0"],
    ["a negative id", "-1"],
    ["a leading zero", "01"],
    ["a non-number", "abc"],
    ["a decimal", "1.5"],
    ["an exponent", "1e3"],
    ["whitespace", " 1"],
    ["the empty string", ""],
    [
      "one over the bigint maximum",
      (BigInt(CONTENT_ITEM_ID_MAX) + 1n).toString(),
    ],
    ["twenty digits", "1".repeat(20)],
    ["nineteen digits over the maximum", "9999999999999999999"],
    ["a number", 1],
  ])("rejects %s", (_name, id) => {
    expect(contentItemIdSchema.safeParse(id).success).toBe(false);
  });
});

describe("savedAtSchema", () => {
  it.each(["2026-11-19T10:15:30.123Z", "2026-01-01T00:00:00.000Z"])(
    "accepts %s",
    (value) => {
      expect(savedAtSchema.parse(value)).toBe(value);
    },
  );

  it.each([
    ["no fraction", "2026-11-19T10:15:30Z"],
    ["microseconds", "2026-11-19T10:15:30.123456Z"],
    ["one fractional digit", "2026-11-19T10:15:30.1Z"],
    ["an offset", "2026-11-19T12:15:30.123+02:00"],
    ["no zone", "2026-11-19T10:15:30.123"],
    ["a date only", "2026-11-19"],
    ["a space separator", "2026-11-19 10:15:30.123Z"],
    ["a number", 1_763_547_330_123],
    ["the empty string", ""],
  ])("rejects %s", (_name, value) => {
    expect(savedAtSchema.safeParse(value).success).toBe(false);
  });
});

describe("projectItemSchema", () => {
  const item = {
    id: "7",
    contentState: "draft",
    body: { title: { en: "Portfolio CMS", uk: "Портфоліо 🚀" } },
    governance: { evidenceLabel: "commercial", ndaSensitive: true },
    savedAt: "2026-11-19T10:15:30.123Z",
    nda: { review: "content", confirmedAt: null },
    adrNumbers: { "11111111-1111-4111-8111-111111111111": 3 },
  } as const;

  it("accepts an item and returns it unchanged", () => {
    expect(projectItemSchema.parse(item)).toEqual(item);
    expectTypeOf<ProjectItem["body"]>().toEqualTypeOf<ProjectBody>();
    expectTypeOf<
      ProjectItem["governance"]
    >().toEqualTypeOf<ProjectGovernance>();
    expectTypeOf<ProjectItem["id"]>().toEqualTypeOf<string>();
    expectTypeOf<ProjectItem["savedAt"]>().toEqualTypeOf<string | null>();
  });

  it("accepts a null savedAt (an item without a Working Copy)", () => {
    const published = { ...item, savedAt: null };
    expect(projectItemSchema.parse(published)).toEqual(published);
  });

  it("accepts an empty Working Copy", () => {
    const empty = { ...item, body: {}, governance: {} };
    expect(projectItemSchema.parse(empty)).toEqual(empty);
  });

  it.each([
    ["a numeric id", { ...item, id: 7 }],
    ["an unknown state", { ...item, contentState: "pending" }],
    ["a missing body", { ...item, body: undefined }],
    ["a missing governance", { ...item, governance: undefined }],
    ["an unknown member", { ...item, etag: '"x"' }],
    ["an unknown body field", { ...item, body: { slug: "x" } }],
    ["a missing savedAt", { ...item, savedAt: undefined }],
    ["a missing NDA standing", { ...item, nda: undefined }],
    [
      "an unknown NDA review",
      { ...item, nda: { review: "maybe", confirmedAt: null } },
    ],
    [
      "an NDA standing with more in it",
      { ...item, nda: { ...item.nda, checklistVersion: 1 } },
    ],
    ["missing ADR numbers", { ...item, adrNumbers: undefined }],
    ["an ADR number under no id", { ...item, adrNumbers: { x: 1 } }],
    [
      "ADR number 0",
      {
        ...item,
        adrNumbers: { "11111111-1111-4111-8111-111111111111": 0 },
      },
    ],
    [
      "a savedAt with an offset",
      { ...item, savedAt: "2026-11-19T12:15:30.123+02:00" },
    ],
  ])("rejects %s", (_name, value) => {
    expect(projectItemSchema.safeParse(value).success).toBe(false);
  });
});

describe("projectListItemSchema", () => {
  const row = {
    id: "7",
    contentState: "published_with_pending_changes",
    title: { en: "Portfolio CMS", uk: "Портфоліо 🚀" },
    savedAt: "2026-11-19T10:15:30.123Z",
    missingUkrainian: ["summary", "problem"],
  } as const;

  it("accepts a row and returns it unchanged", () => {
    expect(projectListItemSchema.parse(row)).toEqual(row);
    expectTypeOf<ProjectListItem["title"]>().toEqualTypeOf<
      ProjectBody["title"]
    >();
    expectTypeOf<ProjectListItem["savedAt"]>().toEqualTypeOf<string | null>();
    expectTypeOf<ProjectListItem["missingUkrainian"]>().toEqualTypeOf<
      ProjectTier1Field[]
    >();
  });

  it("accepts a null savedAt (an item without a Working Copy)", () => {
    const published = { ...row, contentState: "published", savedAt: null };
    expect(projectListItemSchema.parse(published)).toEqual(published);
  });

  it("accepts a row without a title (an incomplete Draft)", () => {
    const untitled = {
      id: row.id,
      contentState: "draft",
      savedAt: row.savedAt,
      missingUkrainian: [],
    } as const;
    expect(projectListItemSchema.parse(untitled)).toEqual(untitled);
  });

  it.each([
    ["a numeric id", { ...row, id: 7 }],
    ["an unknown state", { ...row, contentState: "pending" }],
    ["an unknown member", { ...row, etag: '"x"' }],
    ["a body", { ...row, body: { title: { en: "x" } } }],
    ["an unknown locale", { ...row, title: { de: "x" } }],
    ["an empty title", { ...row, title: { en: "" } }],
    ["a missing savedAt", { ...row, savedAt: undefined }],
    [
      "a savedAt with an offset",
      { ...row, savedAt: "2026-11-19T12:15:30.123+02:00" },
    ],
    ["no missing-Ukrainian list", { ...row, missingUkrainian: undefined }],
    ["a Tier-2 field as missing", { ...row, missingUkrainian: ["adrs"] }],
  ])("rejects %s", (_name, value) => {
    expect(projectListItemSchema.safeParse(value).success).toBe(false);
  });
});

describe("projectListSchema", () => {
  it("accepts an empty list", () => {
    expect(projectListSchema.parse({ items: [] })).toEqual({ items: [] });
  });

  it.each([
    ["a missing items", {}],
    ["an unknown member", { items: [], next: null }],
    ["an invalid row", { items: [{ id: "1" }] }],
  ])("rejects %s", (_name, value) => {
    expect(projectListSchema.safeParse(value).success).toBe(false);
  });
});
