import { describe, expect, it } from "vitest";
import {
  confirmsNdaChecklist,
  isKnownNdaChecklistVersion,
  NDA_CHECKLIST,
  NDA_CHECKLIST_VERSION,
  NDA_CHECKLISTS,
  publishRequestSchema,
} from "./nda-checklist.js";

const ALL = NDA_CHECKLIST.map(({ id }) => id);

describe("the checklist's versions (FR-36)", () => {
  // An approval stores only its version. Never edit a pinned version: add the
  // next one, with its own pinned text.
  it("version 1 is these eight items, word for word", () => {
    expect(NDA_CHECKLISTS[1]).toEqual([
      {
        id: "no_confidential_material",
        text: "No proprietary code, private repository links, internal documents, credentials or confidential business information.",
      },
      {
        id: "names_permitted",
        text: "Client and employer names appear only where disclosure is permitted. Otherwise they are anonymized.",
      },
      {
        id: "images_safe",
        text: "Images and diagrams disclose no restricted screenshots or internal architecture artefacts.",
      },
      {
        id: "metrics_approved",
        text: "Precise metrics appear only when they are public or explicitly approved.",
      },
      {
        id: "examples_labelled",
        text: "Every example is classified with the correct Evidence Label: Commercial, Personal or Illustrative.",
      },
      {
        id: "nothing_fabricated",
        text: "No fabricated outcomes, and no reconstructed details presented as verified.",
      },
      {
        id: "links_public",
        text: "Evidence Links point only to permitted public resources.",
      },
      {
        id: "external_approval",
        text: "All required approvals for public disclosure have been obtained from the authorized parties.",
      },
    ]);
  });

  it("the current version is the newest one", () => {
    expect(Object.keys(NDA_CHECKLISTS).map(Number).sort()).toEqual([1]);
    expect(NDA_CHECKLIST_VERSION).toBe(1);
  });

  it.each([
    [1, true],
    [0, false],
    [2, false],
    ["1", false],
    [null, false],
    [undefined, false],
  ])("knows version %j: %s", (version, known) => {
    expect(isKnownNdaChecklistVersion(version)).toBe(known);
  });
});

describe("confirmsNdaChecklist", () => {
  const confirm = (confirmedItems: string[], checklistVersion = 1) =>
    confirmsNdaChecklist({ checklistVersion, confirmedItems });

  it("needs every item of the current version, in any order", () => {
    expect(confirm(ALL)).toBe(true);
    expect(confirm([...ALL].reverse())).toBe(true);
  });

  it.each([
    ["nothing", undefined],
    ["no items", { checklistVersion: 1, confirmedItems: [] }],
    [
      "seven of eight",
      { checklistVersion: 1, confirmedItems: ALL.slice(0, 7) },
    ],
    [
      "one twice in place of another",
      { checklistVersion: 1, confirmedItems: [...ALL.slice(0, 7), ALL[0]!] },
    ],
    [
      "all and one twice",
      { checklistVersion: 1, confirmedItems: [...ALL, ALL[0]!] },
    ],
    [
      "an unknown item in place of one",
      { checklistVersion: 1, confirmedItems: [...ALL.slice(0, 7), "other"] },
    ],
    [
      "all and an unknown item",
      { checklistVersion: 1, confirmedItems: [...ALL, "other"] },
    ],
    ["another version", { checklistVersion: 2, confirmedItems: ALL }],
  ])("is not satisfied by %s", (_name, confirmation) => {
    expect(confirmsNdaChecklist(confirmation)).toBe(false);
  });
});

describe("publishRequestSchema", () => {
  it("takes a confirmation or none; completeness is not its question", () => {
    expect(publishRequestSchema.safeParse({}).success).toBe(true);
    expect(
      publishRequestSchema.safeParse({
        ndaConfirmation: { checklistVersion: 9, confirmedItems: ["other"] },
      }).success,
    ).toBe(true);
  });

  it.each([
    ["null", null],
    ["an array", []],
    ["another key", { force: true }],
    ["a flag in place of the items", { ndaConfirmation: true }],
    ["no version", { ndaConfirmation: { confirmedItems: ALL } }],
    [
      "a version as text",
      { ndaConfirmation: { checklistVersion: "1", confirmedItems: ALL } },
    ],
    ["no items", { ndaConfirmation: { checklistVersion: 1 } }],
    [
      "items that are no ids",
      { ndaConfirmation: { checklistVersion: 1, confirmedItems: [1] } },
    ],
    [
      "a time of its own",
      {
        ndaConfirmation: {
          checklistVersion: 1,
          confirmedItems: ALL,
          confirmedAt: "2026-12-23T10:00:00.000Z",
        },
      },
    ],
    [
      "more items than any version has",
      {
        ndaConfirmation: {
          checklistVersion: 1,
          confirmedItems: Array.from({ length: 65 }, () => "x"),
        },
      },
    ],
  ])("refuses %s", (_name, body) => {
    expect(publishRequestSchema.safeParse(body).success).toBe(false);
  });
});
