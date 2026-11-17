import { describe, expect, expectTypeOf, it } from "vitest";
import {
  CONTENT_ITEM_ID_MAX,
  CONTENT_STATES,
  type ContentState,
  type ProjectItem,
  contentItemIdSchema,
  contentStateSchema,
  projectItemSchema,
} from "./content-item.js";
import type { ProjectBody, ProjectGovernance } from "./project.js";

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

describe("projectItemSchema", () => {
  const item = {
    id: "7",
    contentState: "draft",
    body: { title: { en: "Portfolio CMS", uk: "Портфоліо 🚀" } },
    governance: { evidenceLabel: "commercial", ndaSensitive: true },
  } as const;

  it("accepts an item and returns it unchanged", () => {
    expect(projectItemSchema.parse(item)).toEqual(item);
    expectTypeOf<ProjectItem["body"]>().toEqualTypeOf<ProjectBody>();
    expectTypeOf<
      ProjectItem["governance"]
    >().toEqualTypeOf<ProjectGovernance>();
    expectTypeOf<ProjectItem["id"]>().toEqualTypeOf<string>();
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
  ])("rejects %s", (_name, value) => {
    expect(projectItemSchema.safeParse(value).success).toBe(false);
  });
});
