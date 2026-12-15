import {
  RICH_TEXT_LIMITS,
  projectSaveSchema,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  contentEqual,
  EMPTY_CONTENT,
  fieldOfPath,
  formsEqual,
  groupIssues,
  mergeAfterSave,
  PERIOD_END_MESSAGE,
  richTextToText,
  serverIssues,
  textToRichText,
  toForm,
  toPayload,
  validateForm,
  type ProjectForm,
} from "./project-form";

const doc = (...lines: string[]): RichText => ({
  type: "doc",
  content: lines.map((line) =>
    line === ""
      ? { type: "paragraph" }
      : { type: "paragraph", content: [{ type: "text", text: line }] },
  ),
});

/** Loads `content` into the form and Saves it untouched. */
const saveUnchanged = (content: ProjectSave) => {
  const form = toForm(content);
  return toPayload(form, { content, form });
};

/** Loads `content`, changes the inputs, and builds the Save body. */
const saveWith = (content: ProjectSave, changes: Partial<ProjectForm>) => {
  const form = toForm(content);
  return toPayload({ ...form, ...changes }, { content, form });
};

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
  "the paragraph limit": doc(
    ...Array.from({ length: RICH_TEXT_LIMITS.maxParagraphs }, (_, index) =>
      index % 3 === 0 ? "" : `Line ${index}`,
    ),
  ),
  "the character limit": doc("a".repeat(RICH_TEXT_LIMITS.maxCharacters)),
};

describe("lossless round trips (D13)", () => {
  for (const [name, value] of Object.entries(ROUND_TRIPS)) {
    it(`keeps ${name}, untouched and as text`, () => {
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
      // The text form converts back to the same doc.
      expect(textToRichText(richTextToText(value))).toEqual(value);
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
        technologies: ["TypeScript", "  padded  "].slice(0, 1),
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

  it("shows a doc one line per paragraph", () => {
    expect(richTextToText(doc("", "a", "", "b", ""))).toBe("\na\n\nb\n");
    expect(textToRichText("a\n\nb")).toEqual(doc("a", "", "b"));
  });
});

describe("edited values", () => {
  it("omits the locale key of a field edited to blank", () => {
    const content: ProjectSave = {
      body: { title: { en: "Title", uk: "Назва" }, summary: { en: doc("x") } },
      governance: {},
    };
    expect(
      saveWith(content, { "title-en": "  ", "summary-en": "\n\n" }),
    ).toEqual({
      body: { title: { uk: "Назва" }, summary: {} },
      governance: {},
    });
    expect(saveWith(EMPTY_CONTENT, { "role-uk": "Роль" })).toEqual({
      body: { role: { uk: doc("Роль") } },
      governance: {},
    });
  });

  it("trims technologies and drops blank lines; none is no value", () => {
    expect(
      saveWith(EMPTY_CONTENT, { technologies: " React \n\n  Vue\n " }).body
        .technologies,
    ).toEqual(["React", "Vue"]);
    const stored: ProjectSave = {
      body: { technologies: ["React"] },
      governance: {},
    };
    expect(saveWith(stored, { technologies: "\n " }).body).toEqual({});
  });

  it("builds the period: Ongoing has no end; a cleared period is omitted", () => {
    const ongoing = saveWith(EMPTY_CONTENT, {
      periodStartMonth: "3",
      periodStartYear: "2024",
      periodOngoing: true,
      periodEndMonth: "4",
      periodEndYear: "2025",
    });
    expect(ongoing.body.period).toEqual({ start: { year: 2024, month: 3 } });
    const ended = saveWith(EMPTY_CONTENT, {
      periodStartMonth: "3",
      periodStartYear: " 2024 ",
      periodEndMonth: "4",
      periodEndYear: "2025",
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
      saveWith(stored, {
        periodStartMonth: "",
        periodStartYear: "",
        periodOngoing: false,
      }).body,
    ).toEqual({});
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
    const form = { ...toForm(EMPTY_CONTENT), ...changes };
    return validateForm(
      form,
      toPayload(form, { content: EMPTY_CONTENT, form: toForm(EMPTY_CONTENT) }),
    );
  };

  it("accepts an incomplete Draft", () => {
    expect(issuesOf({})).toEqual([]);
    expect(issuesOf({ "title-uk": "Тільки назва" })).toEqual([]);
  });

  it("names the field and says what to fix, by issue kind", () => {
    expect(issuesOf({ "title-en": "x".repeat(201) })).toEqual([
      { field: "title-en", message: "Use at most 200 characters." },
    ]);
    expect(
      issuesOf({
        "summary-en": "\n".repeat(RICH_TEXT_LIMITS.maxParagraphs) + "x",
      }),
    ).toEqual([
      { field: "summary-en", message: "Use at most 200 paragraphs." },
    ]);
    // The text node and the doc both report it: one message on the field.
    const tooLong = issuesOf({
      "role-uk": "a".repeat(RICH_TEXT_LIMITS.maxCharacters + 1),
    });
    expect([...groupIssues(tooLong).byField]).toEqual([
      ["role-uk", "Use at most 20,000 characters."],
    ]);
    expect(issuesOf({ "title-en": "bell \u0007" })).toEqual([
      {
        field: "title-en",
        message: "Remove the character U+0007: it cannot be saved.",
      },
    ]);
    expect(issuesOf({ technologies: "React\nreact" })).toEqual([
      {
        field: "technologies",
        message: '"react" is listed twice. Names are compared ignoring case.',
      },
    ]);
    expect(issuesOf({ technologies: "y".repeat(61) })).toEqual([
      {
        field: "technologies",
        message: "Each technology has at most 60 characters.",
      },
    ]);
    expect(
      issuesOf({
        technologies: Array.from(
          { length: 31 },
          (_, index) => `T${index}`,
        ).join("\n"),
      }),
    ).toEqual([
      { field: "technologies", message: "List at most 30 technologies." },
    ]);
  });

  it("checks the period's parts, and asks for an end or Ongoing", () => {
    expect(
      issuesOf({
        periodStartYear: "20a4",
        periodStartMonth: "",
        periodOngoing: true,
      }),
    ).toEqual([
      {
        field: "periodStartYear",
        message: "Enter a year from 1900 to 2100, as four digits.",
      },
      { field: "periodStartMonth", message: "Choose the month." },
    ]);
    expect(
      issuesOf({
        periodStartYear: "1899",
        periodStartMonth: "1",
        periodOngoing: true,
      }),
    ).toEqual([
      {
        field: "periodStartYear",
        message: "Enter a year from 1900 to 2100, as four digits.",
      },
    ]);
    expect(
      issuesOf({ periodStartYear: "2024", periodStartMonth: "1" }),
    ).toEqual([{ field: "periodEndMonth", message: PERIOD_END_MESSAGE }]);
    expect(
      issuesOf({
        periodStartYear: "2024",
        periodStartMonth: "1",
        periodEndMonth: "2",
      }),
    ).toEqual([{ field: "periodEndYear", message: "Enter the year." }]);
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
    expect(fieldOfPath(["body", "period"])).toBe("periodStartMonth");
    expect(fieldOfPath(["body", "period", "start", "year"])).toBe(
      "periodStartYear",
    );
    expect(fieldOfPath(["body", "period", "end"])).toBe("periodEndMonth");
    expect(fieldOfPath(["body", "period", "end", "year"])).toBe(
      "periodEndYear",
    );
    expect(fieldOfPath(["governance", "ndaSensitive"])).toBe("evidenceLabel");
    expect(fieldOfPath(["governance", "evidenceLabel"])).toBe("evidenceLabel");
    expect(fieldOfPath([])).toBeNull();
    expect(fieldOfPath(["body", "slug"])).toBeNull();
  });

  it("maps a 422's errors with CMS messages, falling back to a generic one", () => {
    expect(
      serverIssues([
        {
          path: ["body", "title", "en"],
          message: "Text must be at most 200 characters.",
        },
        { path: ["body", "x"], message: "Unrecognized key" },
      ]),
    ).toEqual([
      { field: "title-en", message: "Use at most 200 characters." },
      {
        field: null,
        message: "This value cannot be saved. Check it and try again.",
      },
    ]);
    expect(serverIssues([])).toHaveLength(1);
  });

  it("keeps the first message per field, in form order", () => {
    const grouped = groupIssues([
      { field: "technologies", message: "b" },
      { field: "title-en", message: "a" },
      { field: "technologies", message: "c" },
      { field: null, message: "d" },
      { field: null, message: "d" },
    ]);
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
      body: { summary: { en: doc("a", "") } },
      governance: {},
    };
    const loaded = toForm(content);
    expect(formsEqual(loaded, toForm(content))).toBe(true);
    const changed = { ...loaded, "summary-en": "a\nb" };
    expect(formsEqual(changed, loaded)).toBe(false);
    expect(formsEqual({ ...changed, "summary-en": "a\n" }, loaded)).toBe(true);
  });

  it("after a Save, shows the stored values and keeps edits made meanwhile", () => {
    const before = toForm(EMPTY_CONTENT);
    const sent = { ...before, technologies: " React ", "title-en": "Sent" };
    const current = { ...sent, "title-en": "Typed meanwhile" };
    const stored = toForm({
      body: { technologies: ["React"], title: { en: "Sent" } },
      governance: {},
    });
    const merged = mergeAfterSave(current, sent, stored);
    expect(merged.technologies).toBe("React");
    expect(merged["title-en"]).toBe("Typed meanwhile");
    expect(formsEqual(merged, stored)).toBe(false);
    expect(formsEqual(mergeAfterSave(sent, sent, stored), stored)).toBe(true);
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
