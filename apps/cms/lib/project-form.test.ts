import {
  IMAGE_ALT_MESSAGE,
  IMAGE_TEXT_MESSAGE,
  jsonBodyBytes,
  MEDIA_UNKNOWN_MESSAGE,
  PROJECT_LIMITS,
  REQUEST_BODY_LIMIT_BYTES,
  RICH_TEXT_LIMITS,
  projectSaveSchema,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  ADR_DATE_MESSAGE,
  changedFieldsText,
  contentEqual,
  COPY_EMPTY,
  EMPTY_CONTENT,
  EMPTY_DOC,
  addEntry,
  adrNumberText,
  entryKey,
  entrySummary,
  fieldName,
  fieldOfPath,
  formHasCaseStudy,
  moveEntry,
  projectDependentFields,
  publishMessage,
  removeEntry,
  formsEqual,
  groupIssues,
  LINK_MESSAGE,
  localeOf,
  mergeAfterSave,
  messageFromText,
  PERIOD_END_MESSAGE,
  PERIOD_START_MESSAGE,
  richTextIsBlank,
  richTextPlain,
  serverIssues,
  technologyChip,
  toForm,
  toPayload,
  validateForm,
  type ProjectForm,
} from "./project-form";
import { profilePublishMessage } from "./profile-form";

const doc = (...lines: string[]): RichText => ({
  type: "doc",
  content: lines.map((line) =>
    line === ""
      ? { type: "paragraph" }
      : { type: "paragraph", content: [{ type: "text", text: line }] },
  ),
});

const chips = (...names: string[]) => names.map(technologyChip);

/** Loads `content` into the form and Saves it untouched. */
const saveUnchanged = (content: ProjectSave) => {
  const form = toForm(content);
  return toPayload(form, { content, form });
};

/** Loads `content`, changes the inputs, and builds the Save body. */
const saveWith = (content: ProjectSave, changes: Partial<ProjectForm>) => {
  const form = toForm(content);
  return toPayload(changedForm(form, changes), { content, form });
};

/** `form` with some inputs changed. */
const changedForm = (form: ProjectForm, changes: Partial<ProjectForm>) =>
  ({ ...form, ...changes }) as ProjectForm;

/** A field that holds one image, its alt text still missing. */
const IMAGE_ONLY: RichText = {
  type: "doc",
  content: [
    {
      type: "image",
      attrs: {
        assetId: "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00",
        alt: "",
        decorative: false,
        illustrative: false,
      },
    },
  ],
};

/** Every D17 node type and mark, canonical. */
const FORMATTED = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Context" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Plain, " },
        { type: "text", text: "bold", marks: [{ type: "bold" }] },
        {
          type: "text",
          text: " a link",
          marks: [
            { type: "link", attrs: { href: "https://example.com" } },
            { type: "italic" },
          ],
        },
        { type: "text", text: " code()", marks: [{ type: "code" }] },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "One" }] },
            {
              type: "orderedList",
              content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
            },
          ],
        },
      ],
    },
    { type: "codeBlock", content: [{ type: "text", text: "a\n\tb\n" }] },
    { type: "paragraph" },
  ],
} as RichText;

const ROUND_TRIPS: Record<string, RichText> = {
  "leading, trailing and consecutive empty paragraphs": doc(
    "",
    "First",
    "",
    "",
    "Last",
    "",
  ),
  "a doc that is one empty paragraph": doc(""),
  "only empty paragraphs": doc("", "", ""),
  "non-BMP text": doc("Emoji 😀 and 𝔘𝔫𝔦𝔠𝔬𝔡𝔢"),
  "RTL text and bidi isolates": doc("مرحبا بالعالم", "⁧isolated⁩ עברית"),
  "tabs and spaces kept as typed": doc("\tindented  twice ", " "),
  "the block limit": doc(
    ...Array.from({ length: RICH_TEXT_LIMITS.maxBlocks }, (_, index) =>
      index % 3 === 0 ? "" : `Line ${index}`,
    ),
  ),
  "the character limit": doc("a".repeat(RICH_TEXT_LIMITS.maxCharacters)),
  "every D17 node and mark": FORMATTED,
};

describe("lossless round trips (D13)", () => {
  for (const [name, value] of Object.entries(ROUND_TRIPS)) {
    it(`keeps ${name}, untouched and in the form`, () => {
      expect(
        projectSaveSchema.safeParse({
          body: { summary: { en: value } },
          governance: {},
        }).success,
      ).toBe(true);
      const content: ProjectSave = {
        body: { summary: { en: value, uk: value }, role: { uk: value } },
        governance: {},
      };
      expect(saveUnchanged(content)).toEqual(content);
      // The form holds the stored doc itself: no conversion.
      expect(toForm(content)["summary-en"]).toEqual(value);
      // Changing another field leaves it exactly as stored.
      expect(saveWith(content, { "title-en": "New" })).toEqual({
        body: { ...content.body, title: { en: "New" } },
        governance: {},
      });
    });
  }

  it("keeps `uk` without `en`, and every other kind of field", () => {
    const content: ProjectSave = {
      body: {
        title: { uk: "Лише українською" },
        technologies: ["TypeScript", "PostgreSQL"],
        period: {
          start: { year: 2020, month: 2 },
          end: { year: 2021, month: 1 },
        },
      },
      governance: { evidenceLabel: "personal", ndaSensitive: false },
    };
    expect(saveUnchanged(content)).toEqual(content);
    expect(saveUnchanged(EMPTY_CONTENT)).toEqual(EMPTY_CONTENT);
    const empties: ProjectSave = {
      body: { title: {}, technologies: [] },
      governance: {},
    };
    expect(saveUnchanged(empties)).toEqual(empties);
  });

  it("shows an absent rich-text value as the empty editor doc", () => {
    expect(toForm(EMPTY_CONTENT)["role-uk"]).toEqual(EMPTY_DOC);
    expect(toForm(EMPTY_CONTENT)["title-en"]).toBe("");
  });

  it("gives every technology chip its own identity", () => {
    const form = toForm({
      body: { technologies: ["A", "B"] },
      governance: {},
    });
    expect(form.technologies.map((chip) => chip.name)).toEqual(["A", "B"]);
    expect(new Set(form.technologies.map((chip) => chip.id)).size).toBe(2);
  });
});

describe("edited values", () => {
  it("omits the locale key of a field edited to blank", () => {
    const content: ProjectSave = {
      body: { title: { en: "Title", uk: "Назва" }, summary: { en: doc("x") } },
      governance: {},
    };
    expect(
      saveWith(content, { "title-en": "  ", "summary-en": doc("", " ", "") }),
    ).toEqual({
      body: { title: { uk: "Назва" }, summary: {} },
      governance: {},
    });
    expect(saveWith(EMPTY_CONTENT, { "role-uk": doc("Роль") })).toEqual({
      body: { role: { uk: doc("Роль") } },
      governance: {},
    });
  });

  it("treats a doc as blank only when no text is more than whitespace", () => {
    expect(richTextIsBlank(EMPTY_DOC)).toBe(true);
    expect(
      richTextIsBlank({
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 } },
          {
            type: "bulletList",
            content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
          },
          { type: "codeBlock", content: [{ type: "text", text: "\n \t" }] },
        ],
      }),
    ).toBe(true);
    expect(richTextIsBlank(FORMATTED)).toBe(false);
    // An image is content, with or without alt text (story 15.1).
    expect(richTextIsBlank(IMAGE_ONLY)).toBe(false);
    // Invisible characters are content the Owner typed: kept.
    expect(richTextIsBlank(doc("​"))).toBe(false);
  });

  it("sends an edited formatted doc as the editor holds it", () => {
    expect(
      saveWith(EMPTY_CONTENT, { "keyOutcomes-en": FORMATTED }).body,
    ).toEqual({ keyOutcomes: { en: FORMATTED } });
  });

  it("sends the chips' names in order; none is no value", () => {
    expect(
      saveWith(EMPTY_CONTENT, { technologies: chips("React", "Vue") }).body
        .technologies,
    ).toEqual(["React", "Vue"]);
    const stored: ProjectSave = {
      body: { technologies: ["React", "Vue"] },
      governance: {},
    };
    const form = toForm(stored);
    expect(
      saveWith(stored, {
        technologies: [form.technologies[1]!, form.technologies[0]!],
      }).body.technologies,
    ).toEqual(["Vue", "React"]);
    expect(saveWith(stored, { technologies: [] }).body).toEqual({});
  });

  it("builds the period: Ongoing has no end; a cleared period is omitted", () => {
    const ongoing = saveWith(EMPTY_CONTENT, {
      periodStart: { year: 2024, month: 3 },
      periodOngoing: true,
      periodEnd: { year: 2025, month: 4 },
    });
    expect(ongoing.body.period).toEqual({ start: { year: 2024, month: 3 } });
    const ended = saveWith(EMPTY_CONTENT, {
      periodStart: { year: 2024, month: 3 },
      periodEnd: { year: 2025, month: 4 },
    });
    expect(ended.body.period).toEqual({
      start: { year: 2024, month: 3 },
      end: { year: 2025, month: 4 },
    });
    const stored: ProjectSave = {
      body: { period: { start: { year: 2020, month: 1 } } },
      governance: {},
    };
    expect(toForm(stored).periodOngoing).toBe(true);
    expect(
      saveWith(stored, { periodStart: null, periodOngoing: false }).body,
    ).toEqual({});
  });

  it("keeps an end entered before Ongoing in the form, and sends it once Ongoing is off", () => {
    const content: ProjectSave = {
      body: {
        period: {
          start: { year: 2020, month: 1 },
          end: { year: 2021, month: 6 },
        },
      },
      governance: {},
    };
    const form = toForm(content);
    const ongoing = { ...form, periodOngoing: true };
    expect(ongoing.periodEnd).toEqual({ year: 2021, month: 6 });
    expect(toPayload(ongoing, { content, form }).body.period).toEqual({
      start: { year: 2020, month: 1 },
    });
    expect(
      toPayload({ ...ongoing, periodOngoing: false }, { content, form }).body
        .period,
    ).toEqual(content.body.period);
  });

  it("sets the Evidence Label, and Commercial always sends NDA-sensitive", () => {
    expect(
      saveWith(EMPTY_CONTENT, { evidenceLabel: "personal" }).governance,
    ).toEqual({ evidenceLabel: "personal" });
    expect(
      saveWith(EMPTY_CONTENT, { evidenceLabel: "commercial" }).governance,
    ).toEqual({ evidenceLabel: "commercial", ndaSensitive: true });
    const commercial: ProjectSave = {
      body: {},
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    };
    // Back to Personal: the flag stays as it was until the Owner changes it.
    expect(
      saveWith(commercial, { evidenceLabel: "personal" }).governance,
    ).toEqual({ evidenceLabel: "personal", ndaSensitive: true });
    expect(saveWith(commercial, { evidenceLabel: "" }).governance).toEqual({
      ndaSensitive: true,
    });
  });

  it("sends the NDA flag only once the Owner changed it", () => {
    expect(saveWith(EMPTY_CONTENT, { ndaSensitive: true }).governance).toEqual({
      ndaSensitive: true,
    });
    const flagged: ProjectSave = {
      body: {},
      governance: { ndaSensitive: true },
    };
    expect(saveWith(flagged, { ndaSensitive: false }).governance).toEqual({
      ndaSensitive: false,
    });
  });
});

describe("validateForm (the contracts save schema, browser-side)", () => {
  const issuesOf = (changes: Partial<ProjectForm>) => {
    const form = changedForm(toForm(EMPTY_CONTENT), changes);
    return validateForm(
      form,
      toPayload(form, { content: EMPTY_CONTENT, form: toForm(EMPTY_CONTENT) }),
    );
  };

  it("accepts an incomplete Draft", () => {
    expect(issuesOf({})).toEqual([]);
    expect(issuesOf({ "title-uk": "Тільки назва" })).toEqual([]);
    expect(issuesOf({ "summary-en": FORMATTED })).toEqual([]);
  });

  it("names the field and says what to fix, by issue kind", () => {
    expect(issuesOf({ "title-en": "x".repeat(201) })).toEqual([
      { field: "title-en", message: "Use at most 200 characters." },
    ]);
    expect(
      issuesOf({
        "summary-en": doc(
          ...Array<string>(RICH_TEXT_LIMITS.maxBlocks).fill(""),
          "x",
        ),
      }),
    ).toEqual([
      {
        field: "summary-en",
        message:
          "Use at most 200 paragraphs, subheadings, code blocks and images.",
      },
    ]);
    // The text node and the doc both report it: one message on the field.
    const tooLong = issuesOf({
      "role-uk": doc("a".repeat(RICH_TEXT_LIMITS.maxCharacters + 1)),
    });
    expect([...groupIssues(tooLong, toForm(EMPTY_CONTENT)).byField]).toEqual([
      ["role-uk", "Use at most 20,000 characters."],
    ]);
    expect(issuesOf({ "title-en": "bell \u0007" })).toEqual([
      {
        field: "title-en",
        message: "Remove the character U+0007: it cannot be saved.",
      },
    ]);
    expect(issuesOf({ technologies: chips("React", "react") })).toEqual([
      {
        field: "technologies",
        message: '"react" is listed twice. Names are compared ignoring case.',
      },
    ]);
    expect(issuesOf({ technologies: chips("y".repeat(61)) })).toEqual([
      {
        field: "technologies",
        message: "Each technology has at most 60 characters.",
      },
    ]);
    expect(
      issuesOf({
        technologies: chips(
          ...Array.from({ length: 31 }, (_, index) => `T${index}`),
        ),
      }),
    ).toEqual([
      { field: "technologies", message: "List at most 30 technologies." },
    ]);
  });

  it("refuses a link outside R9 with a link message", () => {
    const hostile = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "x",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
          ],
        },
      ],
    } as RichText;
    expect(issuesOf({ "summary-uk": hostile })).toEqual([
      { field: "summary-uk", message: LINK_MESSAGE },
    ]);
  });

  it("asks for a start, and for an end or Ongoing", () => {
    expect(
      issuesOf({ periodStart: null, periodEnd: { year: 2024, month: 1 } }),
    ).toEqual([{ field: "periodStart", message: PERIOD_START_MESSAGE }]);
    expect(issuesOf({ periodStart: null, periodOngoing: true })).toEqual([
      { field: "periodStart", message: PERIOD_START_MESSAGE },
    ]);
    expect(issuesOf({ periodStart: { year: 2024, month: 1 } })).toEqual([
      { field: "periodEnd", message: PERIOD_END_MESSAGE },
    ]);
    expect(
      issuesOf({ periodStart: { year: 2024, month: 1 }, periodOngoing: true }),
    ).toEqual([]);
    expect(
      issuesOf({
        periodStart: { year: 2024, month: 1 },
        periodEnd: { year: 2024, month: 2 },
      }),
    ).toEqual([]);
  });
});

describe("issues and field ids", () => {
  it("maps request-body paths to field ids", () => {
    expect(fieldOfPath(["body", "title", "uk"])).toBe("title-uk");
    expect(
      fieldOfPath([
        "body",
        "summary",
        "en",
        "content",
        2,
        "content",
        0,
        "text",
      ]),
    ).toBe("summary-en");
    expect(fieldOfPath(["body", "role"])).toBe("role-en");
    expect(fieldOfPath(["body", "technologies", 3])).toBe("technologies");
    expect(fieldOfPath(["body", "period"])).toBe("periodStart");
    expect(fieldOfPath(["body", "period", "start", "year"])).toBe(
      "periodStart",
    );
    expect(fieldOfPath(["body", "period", "end"])).toBe("periodEnd");
    expect(fieldOfPath(["body", "period", "end", "year"])).toBe("periodEnd");
    expect(fieldOfPath(["governance", "ndaSensitive"])).toBe("evidenceLabel");
    expect(fieldOfPath(["governance", "evidenceLabel"])).toBe("evidenceLabel");
    expect(fieldOfPath([])).toBeNull();
    expect(fieldOfPath(["body", "slug"])).toBeNull();
  });

  it("names the locale of a localized field id", () => {
    expect(localeOf("summary-uk")).toBe("uk");
    expect(localeOf("title-en")).toBe("en");
    expect(localeOf("technologies")).toBeNull();
    expect(localeOf("periodEnd")).toBeNull();
  });

  it("maps a 422's errors with CMS messages, falling back to a generic one", () => {
    expect(
      serverIssues([
        {
          path: ["body", "title", "en"],
          message: "Text must be at most 200 characters.",
        },
        { path: ["body", "x"], message: "Unrecognized key" },
        {
          path: [
            "body",
            "role",
            "en",
            "content",
            0,
            "content",
            0,
            "marks",
            0,
            "attrs",
            "href",
          ],
          message: "R9: a link is an https:// URL or a mailto: address.",
        },
        {
          path: ["body", "role", "uk", "content"],
          message:
            "A doc has at most 200 paragraphs, subheadings, code blocks and images.",
        },
      ]),
    ).toEqual([
      { field: "title-en", message: "Use at most 200 characters." },
      {
        field: null,
        message: "This value cannot be saved. Check it and try again.",
      },
      { field: "role-en", message: LINK_MESSAGE },
      {
        field: "role-uk",
        message:
          "Use at most 200 paragraphs, subheadings, code blocks and images.",
      },
    ]);
    expect(serverIssues([])).toHaveLength(1);
  });

  it("keeps the first message per field, in form order", () => {
    const grouped = groupIssues(
      [
        { field: "technologies", message: "b" },
        { field: "title-en", message: "a" },
        { field: "technologies", message: "c" },
        { field: null, message: "d" },
        { field: null, message: "d" },
      ],
      toForm(EMPTY_CONTENT),
    );
    expect([...grouped.byField]).toEqual([
      ["title-en", "a"],
      ["technologies", "b"],
    ]);
    expect(grouped.general).toEqual(["d"]);
  });
});

describe("dirty comparison", () => {
  it("is clean for the loaded form, dirty after a change, clean when undone", () => {
    const content: ProjectSave = {
      body: { summary: { en: doc("a", "") }, technologies: ["A", "B"] },
      governance: {},
    };
    const loaded = toForm(content);
    // A second load gives new chip ids: still the same form.
    expect(formsEqual(loaded, toForm(content))).toBe(true);
    const changed = { ...loaded, "summary-en": doc("a", "b") };
    expect(formsEqual(changed, loaded)).toBe(false);
    expect(formsEqual({ ...changed, "summary-en": doc("a", "") }, loaded)).toBe(
      true,
    );
    const reordered = {
      ...loaded,
      technologies: [loaded.technologies[1]!, loaded.technologies[0]!],
    };
    expect(formsEqual(reordered, loaded)).toBe(false);
    expect(
      formsEqual({ ...loaded, periodStart: { year: 2020, month: 1 } }, loaded),
    ).toBe(false);
  });

  it("after a Save, shows the stored values and keeps edits made meanwhile", () => {
    const before = toForm(EMPTY_CONTENT);
    const sent = {
      ...before,
      technologies: chips("React"),
      "title-en": "Sent",
    };
    const current = { ...sent, "title-en": "Typed meanwhile" };
    const stored = toForm({
      body: { technologies: ["React"], title: { en: "Sent" } },
      governance: {},
    });
    const merged = mergeAfterSave(current, sent, stored);
    // Equal to what was stored: the chips keep their identity.
    expect(merged.technologies).toBe(current.technologies);
    expect(merged["title-en"]).toBe("Typed meanwhile");
    expect(formsEqual(merged, stored)).toBe(false);
    expect(formsEqual(mergeAfterSave(sent, sent, stored), stored)).toBe(true);
  });

  it("keeps an end entered under Ongoing after a Save that did not send it", () => {
    const before = toForm(EMPTY_CONTENT);
    const sent = {
      ...before,
      periodStart: { year: 2020, month: 1 },
      periodOngoing: true,
      periodEnd: { year: 2021, month: 6 },
    };
    const stored = toForm({
      body: { period: { start: { year: 2020, month: 1 } } },
      governance: {},
    });
    const merged = mergeAfterSave(sent, sent, stored);
    expect(merged.periodEnd).toEqual({ year: 2021, month: 6 });
    // Ongoing is what the stored form says: still clean.
    expect(formsEqual(merged, { ...stored, periodEnd: merged.periodEnd })).toBe(
      true,
    );
  });

  it("compares stored content ignoring key order", () => {
    expect(
      contentEqual({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }),
    ).toBe(true);
    expect(contentEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(contentEqual({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(contentEqual({ a: null }, { a: {} })).toBe(false);
  });
});

describe("changedFieldsText ([Copy my changes])", () => {
  const base = toForm({
    body: {
      title: { en: "Loaded", uk: "Завантажено" },
      summary: { en: doc("Same") },
      technologies: ["React"],
      period: {
        start: { year: 2024, month: 3 },
        end: { year: 2024, month: 12 },
      },
    },
    governance: { evidenceLabel: "personal" },
  });

  it("is empty when nothing differs", () => {
    expect(changedFieldsText(base, base)).toBe("");
  });

  it("labels every changed unit by its input's name, in form order", () => {
    const form: ProjectForm = {
      ...base,
      "title-uk": "Моє",
      "title-en": "Mine",
      "role-en": doc("One", "", "Two"),
      technologies: chips("React", "TypeScript"),
      periodOngoing: true,
      evidenceLabel: "commercial",
      ndaSensitive: true,
    };
    expect(changedFieldsText(form, base)).toBe(
      [
        "Title EN: Mine",
        "Title УКР: Моє",
        "Role EN:\nOne\n\nTwo",
        "Technologies: React, TypeScript",
        "Period: March 2024 – Ongoing",
        "Evidence label: Commercial",
        "NDA-sensitive content: Yes",
      ].join("\n\n"),
    );
  });

  it("shows emptied values, an end date and the unset label in words", () => {
    const form: ProjectForm = {
      ...base,
      "title-en": "  ",
      "summary-en": doc(),
      technologies: [],
      periodEnd: { year: 2025, month: 6 },
      evidenceLabel: "",
    };
    expect(changedFieldsText(form, base)).toBe(
      [
        `Title EN: ${COPY_EMPTY}`,
        `Summary EN: ${COPY_EMPTY}`,
        `Technologies: ${COPY_EMPTY}`,
        "Period: March 2024 – June 2025",
        "Evidence label: Not chosen yet",
      ].join("\n\n"),
    );
  });

  it("ignores an end kept but not sent while both are Ongoing", () => {
    const ongoing = { ...base, periodOngoing: true };
    expect(
      changedFieldsText(
        { ...ongoing, periodEnd: { year: 2025, month: 1 } },
        ongoing,
      ),
    ).toBe("");
  });
});

describe("richTextPlain", () => {
  it("puts blocks on lines, lists as - and 1., code as is, links with their address", () => {
    const value = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Head" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "See " },
            {
              type: "text",
              text: "the docs",
              marks: [{ type: "link", attrs: { href: "https://example.org" } }],
            },
            { type: "text", text: " now", marks: [{ type: "bold" }] },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "A" }] },
                {
                  type: "orderedList",
                  content: [
                    {
                      type: "listItem",
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "A1" }],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "B" }] },
              ],
            },
          ],
        },
        {
          type: "orderedList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "First" }],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Second" }],
                },
              ],
            },
          ],
        },
        {
          type: "codeBlock",
          content: [{ type: "text", text: "const a = 1;\n  return a;" }],
        },
      ],
    } as unknown as RichText;
    expect(richTextPlain(value)).toBe(
      [
        "Head",
        "See the docs (https://example.org) now",
        "- A",
        "  1. A1",
        "- B",
        "1. First",
        "2. Second",
        "const a = 1;",
        "  return a;",
      ].join("\n"),
    );
  });
});

describe("the case study and ADR sections (story 14.2)", () => {
  const D = "aaaaaaaa-0000-4000-8000-00000000000d";
  const E = "aaaaaaaa-0000-4000-8000-00000000000e";
  const A1 = "aaaaaaaa-0000-4000-8000-0000000000a1";
  const A2 = "aaaaaaaa-0000-4000-8000-0000000000a2";
  const adr = (id: string, title: string) => ({
    id,
    title: { en: title },
    date: "2026-12-21",
    context: { en: FORMATTED as RichText },
    decision: { en: doc("Decision.") },
    alternatives: { en: doc("Alternatives.") },
    consequences: { en: doc("Consequences."), uk: doc("Наслідки.") },
  });
  const STORED: ProjectSave = {
    body: {
      title: { en: "Case" },
      problem: { en: doc("Problem.") },
      commercialStatement: {},
      keyDecisions: [
        {
          id: D,
          title: { en: "Static" },
          rationale: { en: "Simple." },
          adrId: A2,
        },
      ],
      evidence: [
        { id: E, type: "ci", label: {}, url: "https://example.org/ci" },
      ],
      adrs: [adr(A1, "First"), adr(A2, "Second")],
    },
    governance: { evidenceLabel: "personal" },
  };
  const loaded = { content: STORED, form: toForm(STORED) };

  it("sends an untouched body exactly as stored, and nothing for no entry", () => {
    expect(saveUnchanged(STORED)).toEqual(STORED);
    expect(saveUnchanged(EMPTY_CONTENT)).toEqual(EMPTY_CONTENT);
    const empty: ProjectSave = { body: { adrs: [] }, governance: {} };
    expect(saveUnchanged(empty)).toEqual(empty);
  });

  it("changes only the edited unit, on its entry, through a reorder", () => {
    const key = entryKey("adrs", A2, "title-uk");
    const form = moveEntry(
      changedForm(loaded.form, { [key]: "  Другий \n запис " }),
      "adrs",
      1,
      0,
    );
    expect(formsEqual(form, loaded.form)).toBe(false);
    const { body } = toPayload(form, loaded);
    expect(body.adrs).toEqual([
      { ...adr(A2, "Second"), title: { en: "Second", uk: "Другий запис" } },
      adr(A1, "First"),
    ]);
    expect(body.keyDecisions).toEqual(STORED.body.keyDecisions);
  });

  it("adds an entry with only its id, and drops cleared values", () => {
    const form = addEntry(loaded.form, "evidence", A1);
    expect(toPayload(form, loaded).body.evidence).toEqual([
      ...STORED.body.evidence!,
      { id: A1 },
    ]);
    const cleared = changedForm(loaded.form, {
      [entryKey("evidence", E, "url")]: " ",
      [entryKey("evidence", E, "type")]: "",
    });
    expect(toPayload(cleared, loaded).body.evidence).toEqual([
      { id: E, label: {} },
    ]);
  });

  it("removes an ADR with its inputs and clears the decision that named it", () => {
    const form = removeEntry(loaded.form, "adrs", A2);
    expect(Object.keys(form).some((key) => key.includes(A2))).toBe(false);
    const { body } = toPayload(form, loaded);
    expect(body.adrs).toEqual([adr(A1, "First")]);
    expect(body.keyDecisions![0]).not.toHaveProperty("adrId");
    // Another ADR's removal leaves the link.
    const other = toPayload(removeEntry(loaded.form, "adrs", A1), loaded);
    expect(other.body.keyDecisions![0].adrId).toBe(A2);
  });

  it("puts a server or browser issue on its entry's input, by position", () => {
    const issues = serverIssues([
      { path: ["body", "adrs", 1, "date"], message: "x" },
      { path: ["body", "keyDecisions", 0, "title", "uk"], message: "x" },
      { path: ["body", "evidence", 0, "label"], message: "x" },
      {
        path: ["body", "adrs", 1, "context", "uk", "content", 0],
        message: "x",
      },
      { path: ["body", "adrs", 7, "date"], message: "gone" },
      { path: ["body", "adrs"], message: "x" },
    ]);
    const grouped = groupIssues(issues, loaded.form);
    expect([...grouped.byField.keys()]).toEqual([
      `keyDecisions.${D}.title-uk`,
      `evidence.${E}.label-en`,
      "adrs",
      `adrs.${A2}.date`,
      `adrs.${A2}.context-uk`,
    ]);
    // An entry the form no longer has: shown for the whole form.
    expect(grouped.general).toHaveLength(1);
    expect(fieldName(`adrs.${A2}.context-uk`, loaded.form)).toBe(
      "ADR entry 2 (Second): Context, Ukrainian",
    );
    expect(fieldName(`evidence.${E}.url`, loaded.form)).toBe(
      "Evidence 1: Link",
    );
    expect(fieldName("problem-en", loaded.form)).toBe("Problem, English");
  });

  it("explains a refused link, date and count", () => {
    const issuesOf = (form: ProjectForm) =>
      groupIssues(validateForm(form, toPayload(form, loaded)), form).byField;
    const form = changedForm(loaded.form, {
      [entryKey("evidence", E, "url")]: "http://example.org",
      [entryKey("adrs", A1, "date")]: "21.12.2026",
    });
    expect(issuesOf(form).get(`evidence.${E}.url`)).toMatch(/https:\/\//);
    expect(issuesOf(form).get(`adrs.${A1}.date`)).toBe(ADR_DATE_MESSAGE);
    let many = loaded.form;
    for (let n = 10; n < 30; n += 1) {
      many = addEntry(many, "adrs", `bbbbbbbb-0000-4000-8000-0000000000${n}`);
    }
    expect(issuesOf(many).get("adrs")).toBe(
      "Add at most 20. Remove one to save.",
    );
  });

  it("has Publish copy for every new rule", () => {
    for (const text of [
      "An evidence type is required for Publish.",
      "A link is required for Publish.",
      "A date is required for Publish.",
      "The decision names an ADR that is not here.",
    ]) {
      expect(publishMessage(text)).not.toMatch(/cannot be saved/);
    }
  });

  it("re-checks the English problem when any case-study input changes", () => {
    expect(formHasCaseStudy(toForm(EMPTY_CONTENT))).toBe(false);
    expect(formHasCaseStudy(loaded.form)).toBe(true);
    expect(formHasCaseStudy(addEntry(toForm(EMPTY_CONTENT), "adrs", A1))).toBe(
      false,
    );
    expect(projectDependentFields("constraints-uk")).toEqual([
      "problem-en",
      "constraints-en",
    ]);
    expect(projectDependentFields("evidence")).toEqual(["problem-en"]);
    expect(projectDependentFields(`adrs.${A1}.date`)).toEqual([]);
  });

  it("summarizes a card, with the ADR's number once it has one", () => {
    const numbers = { [A2]: 3 };
    expect(adrNumberText(A2, numbers)).toBe("ADR-003");
    expect(entrySummary(loaded.form, "adrs", A1, numbers)).toBe(
      "Numbered when published · 2026-12-21",
    );
    expect(entrySummary(loaded.form, "keyDecisions", D, numbers)).toBe(
      "ADR-003",
    );
    expect(entrySummary(loaded.form, "keyDecisions", D, {})).toBe(
      "ADR: Second",
    );
    expect(entrySummary(loaded.form, "evidence", E, {})).toBe(
      "CI · https://example.org/ci",
    );
  });

  it("copies a changed section in full, labelled, and keeps in-flight edits", () => {
    const key = entryKey("keyDecisions", D, "rationale-uk");
    const form = changedForm(loaded.form, { [key]: "Просто." });
    expect(changedFieldsText(form, loaded.form)).toBe(
      [
        "Decision 1 (Static)",
        "Title EN: Static",
        "Title УКР: (empty)",
        "Rationale EN: Simple.",
        "Rationale УКР: Просто.",
        "ADR: ADR entry 2 (Second)",
      ].join("\n"),
    );
    // A Save of `form` confirmed while another entry was added.
    const current = addEntry(form, "evidence", A1);
    const stored = toForm(toPayload(form, loaded));
    const merged = mergeAfterSave(current, form, stored);
    expect(merged.evidence).toEqual([E, A1]);
    expect(formsEqual(merged, stored)).toBe(false);
    expect(formsEqual(mergeAfterSave(form, form, stored), stored)).toBe(true);
  });

  it("fits the request limit with every section full of ordinary texts", () => {
    // Eight rich texts of 2,000 Ukrainian characters per ADR.
    const long = doc("т".repeat(2_000));
    const both = { en: long, uk: long };
    const body = {
      adrs: Array.from({ length: PROJECT_LIMITS.adrsMaxItems }, (_, n) => ({
        id: `cccccccc-0000-4000-8000-0000000000${n + 10}`,
        context: both,
        decision: both,
        alternatives: both,
        consequences: both,
      })),
    };
    expect(jsonBodyBytes({ body, governance: {} })).toBeLessThan(
      REQUEST_BODY_LIMIT_BYTES,
    );
  });
});

describe("images (story 15.1)", () => {
  it("keeps a field that holds only an image on Save", () => {
    const payload = saveWith(EMPTY_CONTENT, {
      "summary-en": IMAGE_ONLY,
      "summary-uk": EMPTY_DOC,
    });
    expect(payload.body).toEqual({ summary: { en: IMAGE_ONLY } });
  });

  it("copies an image in words, with its own settings", () => {
    const image = (attrs: object) => ({
      ...IMAGE_ONLY.content[0]!,
      attrs: {
        ...(IMAGE_ONLY.content[0] as { attrs: object }).attrs,
        ...attrs,
      },
    });
    expect(
      richTextPlain({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Before" }] },
          image({ alt: "A diagram", illustrative: true }),
          image({ decorative: true }),
          image({}),
          image({ alt: "Small", width: 45, align: "right" }),
        ],
      } as RichText),
    ).toBe(
      "Before\n[Image: A diagram] (Illustrative)\n[Decorative image]\n[Image: no alt text]\n[Image: Small] (width 45%, right)",
    );
  });

  it("puts an image's error on its field", () => {
    expect(
      fieldOfPath(["body", "summary", "uk", "content", 3, "attrs", "alt"]),
    ).toBe("summary-uk");
  });

  it("says what is wrong in the CMS's words", () => {
    expect(messageFromText(MEDIA_UNKNOWN_MESSAGE)).toMatch(
      /no longer available/,
    );
    expect(publishMessage(IMAGE_ALT_MESSAGE)).toBe(IMAGE_ALT_MESSAGE);
    expect(profilePublishMessage(IMAGE_TEXT_MESSAGE)).toBe(IMAGE_TEXT_MESSAGE);
  });
});
