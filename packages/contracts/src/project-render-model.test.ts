import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LOCALES } from "./locale.js";
import type { ProfileRenderModel } from "./profile-render-model.js";
import { PROJECT_FIELDS, type ProjectFieldName } from "./project.js";
import {
  EXPORT_SCHEMA_VERSION,
  type Export,
  type ProjectAdr,
  type ProjectRenderModel,
  caseStudyDetailSchema,
  exportSchema,
  projectCaseStudySchema,
  projectRenderLocaleSchema,
  projectRenderModelSchema,
} from "./project-render-model.js";
import type { RichText } from "./rich-text.js";

function doc(...paragraphs: string[]): RichText {
  return {
    type: "doc",
    content: paragraphs.map((text) =>
      text === ""
        ? { type: "paragraph" }
        : { type: "paragraph", content: [{ type: "text", text }] },
    ),
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

const english = {
  title: "Portfolio CMS",
  summary: doc("A headless CMS for this portfolio."),
  role: doc("Sole developer."),
  keyOutcomes: doc("Shipped the first accessible release.", "Kept it small."),
};

/** A live Project available in English only: `uk` is an English Fallback. */
function englishOnly(slug = "portfolio-cms"): ProjectRenderModel {
  return {
    kind: "project",
    slug,
    availableLocales: ["en"],
    evidenceLabel: "personal",
    technologies: ["TypeScript", "PostgreSQL"],
    period: { start: { year: 2025, month: 9 }, end: { year: 2026, month: 11 } },
    locales: {
      en: {
        lang: "en",
        fallback: false,
        route: { kind: "project", locale: "en", slug },
        ...english,
        adrs: [],
      },
      uk: {
        lang: "en",
        fallback: true,
        route: { kind: "project", locale: "uk", slug },
        ...english,
        adrs: [],
      },
    },
  };
}

/** A live Project available in both Locales. */
function bilingual(): ProjectRenderModel {
  const model = englishOnly();
  model.availableLocales = ["en", "uk"];
  model.locales.uk = {
    lang: "uk",
    fallback: false,
    route: { kind: "project", locale: "uk", slug: model.slug },
    title: "Портфоліо CMS",
    summary: doc("Headless CMS для портфоліо."),
    role: doc("Єдиний розробник."),
    keyOutcomes: doc("Перший доступний реліз."),
    adrs: [],
  };
  return model;
}

/** A valid live Profile (story 13.1): bilingual, every contact. */
function validProfile(): ProfileRenderModel {
  const page = (lang: "en" | "uk") => ({
    lang,
    fallback: false,
    name: lang === "en" ? "Synthetic Owner" : "Синтетичний Власник",
    professionalTitle: "Synthetic Engineer",
    introduction: ["First paragraph.", "Second paragraph."],
    experience: [],
    skills: [],
    education: [],
  });
  return {
    kind: "profile",
    availableLocales: ["en", "uk"],
    contact: {
      email: { href: "mailto:owner@example.org", text: "owner@example.org" },
      github: {
        href: "https://github.com/synthetic",
        text: "github.com/synthetic",
      },
    },
    locales: { en: page("en"), uk: page("uk") },
  };
}

function validExport(): Export {
  return {
    exportSchemaVersion: 7,
    contentVersion: 42,
    commit: "bc3ce28f7269cf67559f74f4b48cb92cc6b8affb",
    profile: validProfile(),
    projects: [englishOnly(), { ...bilingual(), slug: "other" }].map((model) =>
      withSlug(model, model.slug),
    ),
    featured: ["other", "portfolio-cms"],
  };
}

function withSlug(model: ProjectRenderModel, slug: string): ProjectRenderModel {
  const copy = clone(model);
  copy.slug = slug;
  for (const locale of LOCALES)
    copy.locales[locale].route = { kind: "project", locale, slug };
  return copy;
}

function check(schema: z.ZodType, value: unknown) {
  const input = deepFreeze(clone(value));
  const result = schema.safeParse(input);
  expect(input).toEqual(value);
  if (result.success) expect(result.data).toEqual(value);
  else expect(result.data).toBeUndefined();
  return {
    success: result.success,
    issues: result.error?.issues ?? [],
    paths: (result.error?.issues ?? []).map((issue) => issue.path.join(".")),
  };
}

const fieldNames = Object.keys(PROJECT_FIELDS) as ProjectFieldName[];

/** The public fields from the classification, localized or not, sorted. */
function publicFields(localized: boolean): ProjectFieldName[] {
  return fieldNames
    .filter((name) => PROJECT_FIELDS[name].exposure === "public")
    .filter(
      (name) =>
        (PROJECT_FIELDS[name].localization !== "notLocalized") === localized,
    )
    .sort();
}

const DELETE = Symbol("delete");

/** One change to a JSON value: set `value` at `path`, or delete the key. */
type Edit = readonly [path: ReadonlyArray<string | number>, value: unknown];

function applyEdits<T>(value: T, edits: readonly Edit[]): T {
  const copy = clone(value);
  for (const [path, next] of edits) {
    let target = copy as Record<string | number, unknown>;
    for (const key of path.slice(0, -1)) {
      target = target[key] as Record<string | number, unknown>;
    }
    const last = path[path.length - 1] as string | number;
    if (next === DELETE) delete target[last];
    else target[last] = next;
  }
  return copy;
}

/** Validates a fresh valid model with `edits` applied. */
function variant(edits: readonly Edit[], base = englishOnly) {
  return check(projectRenderModelSchema, applyEdits(base(), edits));
}

describe("valid render models", () => {
  it("accepts an English-only Project with a Ukrainian English Fallback", () => {
    expect(check(projectRenderModelSchema, englishOnly()).success).toBe(true);
  });

  it("accepts a bilingual Project", () => {
    expect(check(projectRenderModelSchema, bilingual()).success).toBe(true);
  });

  it("accepts an ongoing Project (period without an end)", () => {
    const model = applyEdits(englishOnly(), [[["period", "end"], DELETE]]);
    expect(check(projectRenderModelSchema, model).success).toBe(true);
  });

  it("accepts a Project with no period and no technologies", () => {
    const result = variant([
      [["period"], DELETE],
      [["technologies"], []],
    ]);
    expect(result.success).toBe(true);
  });

  it("accepts a Commercial Project label (the 409 block is upstream)", () => {
    expect(variant([[["evidenceLabel"], "commercial"]]).success).toBe(true);
  });
});

describe("I/O matrix: smuggled keys", () => {
  const OWNER_ONLY = {
    ndaSensitive: true,
    firstPublishedAt: "2026-01-01T00:00:00Z",
    body: {},
    governance: { ndaSensitive: true },
    savedAt: "2026-01-01T00:00:00Z",
  };

  it.each(Object.entries(OWNER_ONLY))(
    "rejects %s at the top level",
    (key, value) => {
      const result = variant([[[key], value]]);
      expect(result.issues).toEqual([
        expect.objectContaining({
          code: "unrecognized_keys",
          keys: [key],
          path: [],
        }),
      ]);
    },
  );

  it.each(
    LOCALES.flatMap((locale) =>
      Object.entries(OWNER_ONLY).map(
        ([key, value]) => [locale, key, value] as const,
      ),
    ),
  )("rejects it on the %s page: %s", (locale, key, value) => {
    const result = variant([[["locales", locale, key], value]]);
    expect(result.issues).toEqual([
      expect.objectContaining({
        code: "unrecognized_keys",
        keys: [key],
        path: ["locales", locale],
      }),
    ]);
  });

  it.each<[string, Edit, string]>([
    ["the locales map", [["locales", "ndaSensitive"], true], "locales"],
    [
      "a route",
      [["locales", "en", "route", "ndaSensitive"], true],
      "locales.en.route",
    ],
    ["the period", [["period", "ndaSensitive"], true], "period"],
    [
      "a period month",
      [["period", "start", "ndaSensitive"], true],
      "period.start",
    ],
    [
      "a rich-text doc",
      [["locales", "en", "summary", "ndaSensitive"], true],
      "locales.en.summary",
    ],
    [
      "a paragraph",
      [["locales", "en", "role", "content", 0, "ndaSensitive"], true],
      "locales.en.role.content.0",
    ],
    [
      "a text node",
      [
        [
          "locales",
          "en",
          "keyOutcomes",
          "content",
          0,
          "content",
          0,
          "ndaSensitive",
        ],
        true,
      ],
      "locales.en.keyOutcomes.content.0.content.0",
    ],
    [
      "a third locale",
      [["locales", "de"], englishOnly().locales.en],
      "locales",
    ],
  ])("rejects a key added inside %s", (_name, edit, path) => {
    const result = variant([edit]);
    expect(result.success).toBe(false);
    expect(result.paths).toContain(path);
    expect(
      result.issues.some((issue) => issue.code === "unrecognized_keys"),
    ).toBe(true);
  });

  it("rejects a smuggled key inside an exported Project", () => {
    const value = applyEdits(validExport(), [
      [["projects", 1, "locales", "uk", "ndaSensitive"], true],
    ]);
    expect(check(exportSchema, value).paths).toEqual(["projects.1.locales.uk"]);
  });
});

describe("I/O matrix: fallback and availability", () => {
  it.each<[string, Edit, () => ProjectRenderModel, string[]]>([
    [
      "uk falls back while uk is available",
      [["availableLocales"], ["en", "uk"]],
      englishOnly,
      ["locales.uk.fallback"],
    ],
    [
      "uk is not a fallback while uk is unavailable",
      [["availableLocales"], ["en"]],
      bilingual,
      ["locales.uk.fallback"],
    ],
    [
      "en falls back",
      [["locales", "en", "fallback"], true],
      englishOnly,
      ["locales.en.fallback"],
    ],
    [
      "a fallback page with lang uk",
      [["locales", "uk", "lang"], "uk"],
      englishOnly,
      ["locales.uk.lang"],
    ],
    [
      "an own-content uk page with lang en",
      [["locales", "uk", "lang"], "en"],
      bilingual,
      ["locales.uk.lang"],
    ],
    [
      "an en page with lang uk",
      [["locales", "en", "lang"], "uk"],
      englishOnly,
      ["locales.en.lang"],
    ],
    [
      "a fallback page with Ukrainian content",
      [["locales", "uk", "title"], "Портфоліо CMS"],
      englishOnly,
      ["locales.uk.title"],
    ],
    [
      "a fallback page with partial content",
      [
        ["locales", "uk", "keyOutcomes"],
        doc("Shipped the first accessible release."),
      ],
      englishOnly,
      ["locales.uk.keyOutcomes"],
    ],
    [
      "no English availability",
      [["availableLocales"], ["uk"]],
      bilingual,
      ["availableLocales", "locales.en.fallback"],
    ],
    [
      "duplicate available Locales",
      [["availableLocales"], ["en", "en"]],
      englishOnly,
      ["availableLocales"],
    ],
  ])("rejects %s", (_name, edit, base, paths) => {
    const result = variant([edit], base);
    expect(result.success).toBe(false);
    expect(result.paths).toEqual(paths);
  });

  it.each<[string, Edit, string]>([
    ["no available Locales", [["availableLocales"], []], "availableLocales"],
    [
      "an unknown available Locale",
      [["availableLocales"], ["en", "de"]],
      "availableLocales.1",
    ],
    ["a missing uk page", [["locales", "uk"], DELETE], "locales.uk"],
    [
      "a string fallback flag",
      [["locales", "uk", "fallback"], "true"],
      "locales.uk.fallback",
    ],
  ])("rejects %s", (_name, edit, path) => {
    expect(variant([edit]).paths).toContain(path);
  });
});

describe("whole-item English Fallback", () => {
  it.each(["keyOutcomes", "role", "summary", "title"])(
    "rejects a fallback page whose %s differs from English",
    (field) => {
      const other = field === "title" ? "Another title" : doc("Інше.");
      const result = variant([[["locales", "uk", field], other]]);
      expect(result.paths).toEqual([`locales.uk.${field}`]);
    },
  );
});

describe("I/O matrix: routes", () => {
  it.each<[string, unknown, string]>([
    ["an internal link as a URL string", "/en/work/x/", "locales.en.route"],
    [
      "an absolute URL",
      "https://example.com/en/work/portfolio-cms/",
      "locales.en.route",
    ],
    [
      "a route of another kind",
      { kind: "work_index", locale: "en" },
      "locales.en.route",
    ],
    [
      "a route for another Locale",
      { kind: "project", locale: "uk", slug: "portfolio-cms" },
      "locales.en.route",
    ],
    [
      "a route for another slug",
      { kind: "project", locale: "en", slug: "other" },
      "locales.en.route",
    ],
    [
      "a route with an invalid slug",
      { kind: "project", locale: "en", slug: "Bad Slug" },
      "locales.en.route.slug",
    ],
  ])("rejects %s", (_name, route, path) => {
    const result = variant([[["locales", "en", "route"], route]]);
    expect(result.success).toBe(false);
    expect(result.paths).toContain(path);
  });

  it("rejects a model slug that is not a slug", () => {
    expect(variant([[["slug"], "/en/work/x/"]]).paths).toContain("slug");
  });
});

describe("published content", () => {
  it.each<[string, Edit[], string[]]>([
    [
      "a whitespace-only title",
      [
        [["locales", "en", "title"], "  "],
        [["locales", "uk", "title"], "  "],
      ],
      ["locales.en.title", "locales.uk.title"],
    ],
    [
      "an empty summary",
      [
        [["locales", "en", "summary"], doc("")],
        [["locales", "uk", "summary"], doc("")],
      ],
      ["locales.en.summary", "locales.uk.summary"],
    ],
    [
      "a period ending before it starts",
      [[["period", "end"], { year: 2020, month: 1 }]],
      ["period"],
    ],
    [
      "a non-canonical doc",
      [[["locales", "en", "role"], { type: "doc", content: [] }]],
      ["locales.en.role.content"],
    ],
    [
      "an unknown Evidence Label",
      [[["evidenceLabel"], "client"]],
      ["evidenceLabel"],
    ],
    [
      "a duplicate technology",
      [[["technologies"], ["Go", "Go"]]],
      ["technologies.1"],
    ],
    [
      "a duplicate technology in another case",
      [[["technologies"], ["React", "react"]]],
      ["technologies.1"],
    ],
    ["a padded technology", [[["technologies"], [" Go"]]], ["technologies.0"]],
    [
      "a whitespace-only technology",
      [[["technologies"], [" "]]],
      ["technologies.0"],
    ],
    [
      "an invisible-only title",
      [
        [["locales", "en", "title"], "\u200b"],
        [["locales", "uk", "title"], "\u200b"],
      ],
      ["locales.en.title", "locales.uk.title"],
    ],
    [
      "an invisible-only summary",
      [
        [["locales", "en", "summary"], doc("\u200d\u0301")],
        [["locales", "uk", "summary"], doc("\u200d\u0301")],
      ],
      ["locales.en.summary", "locales.uk.summary"],
    ],
    [
      "a missing title",
      [[["locales", "en", "title"], DELETE]],
      ["locales.en.title"],
    ],
    [
      "a missing Evidence Label",
      [[["evidenceLabel"], DELETE]],
      ["evidenceLabel"],
    ],
    ["missing technologies", [[["technologies"], DELETE]], ["technologies"]],
  ])("rejects %s", (_name, edits, paths) => {
    const result = variant(edits);
    expect(result.success).toBe(false);
    expect(result.paths).toEqual(expect.arrayContaining(paths));
  });
});

describe("I/O matrix: export", () => {
  it("accepts a valid export", () => {
    expect(check(exportSchema, validExport()).success).toBe(true);
  });

  it("accepts an export with no live Projects", () => {
    expect(
      check(exportSchema, { ...validExport(), projects: [], featured: [] })
        .success,
    ).toBe(true);
  });

  it("has export schema version 7 (story 20.3: the CV)", () => {
    expect(EXPORT_SCHEMA_VERSION).toBe(7);
  });

  it("keeps the featured order, which is not the Projects' order", () => {
    const parsed = exportSchema.parse(validExport());
    expect(parsed.projects.map(({ slug }) => slug)).toEqual([
      "portfolio-cms",
      "other",
    ]);
    expect(parsed.featured).toEqual(["other", "portfolio-cms"]);
    expect(
      check(exportSchema, { ...validExport(), featured: [] }).success,
    ).toBe(true);
  });

  it("features at most three Projects", () => {
    const slugs = ["a", "b", "c", "d"];
    const data = {
      ...validExport(),
      projects: slugs.map((slug) => withSlug(englishOnly(), slug)),
    };
    expect(
      check(exportSchema, { ...data, featured: slugs.slice(0, 3) }).success,
    ).toBe(true);
    expect(check(exportSchema, { ...data, featured: slugs })).toMatchObject({
      success: false,
      paths: ["featured"],
    });
  });

  it.each<[string, Edit, string]>([
    [
      "export schema version 1",
      [["exportSchemaVersion"], 1],
      "exportSchemaVersion",
    ],
    [
      "export schema version 2",
      [["exportSchemaVersion"], 2],
      "exportSchemaVersion",
    ],
    [
      "export schema version 3",
      [["exportSchemaVersion"], 3],
      "exportSchemaVersion",
    ],
    [
      "export schema version 4",
      [["exportSchemaVersion"], 4],
      "exportSchemaVersion",
    ],
    [
      "export schema version 5",
      [["exportSchemaVersion"], 5],
      "exportSchemaVersion",
    ],
    [
      "export schema version 6",
      [["exportSchemaVersion"], 6],
      "exportSchemaVersion",
    ],
    [
      "a string export schema version",
      [["exportSchemaVersion"], "7"],
      "exportSchemaVersion",
    ],
    [
      "a missing export schema version",
      [["exportSchemaVersion"], DELETE],
      "exportSchemaVersion",
    ],
    [
      "a missing contentVersion",
      [["contentVersion"], DELETE],
      "contentVersion",
    ],
    ["a negative contentVersion", [["contentVersion"], -1], "contentVersion"],
    [
      "a fractional contentVersion",
      [["contentVersion"], 1.5],
      "contentVersion",
    ],
    ["a missing commit", [["commit"], DELETE], "commit"],
    ["an abbreviated commit", [["commit"], "bc3ce28"], "commit"],
    [
      "an uppercase commit",
      [["commit"], "BC3CE28F7269CF67559F74F4B48CB92CC6B8AFFB"],
      "commit",
    ],
    ["missing projects", [["projects"], DELETE], "projects"],
    ["a missing profile", [["profile"], DELETE], "profile"],
    ["an invalid profile", [["profile", "kind"], "project"], "profile.kind"],
    ["an extra top-level key", [["drafts"], []], ""],
    ["a missing featured list", [["featured"], DELETE], "featured"],
    [
      "a featured Project outside the export",
      [["featured", 1], "missing"],
      "featured.1",
    ],
    ["a Project featured twice", [["featured", 1], "other"], "featured.1"],
    ["a featured item id", [["featured", 0], 7], "featured.0"],
    [
      "a duplicate slug",
      [["projects", 2], withSlug(bilingual(), "portfolio-cms")],
      "projects.2.slug",
    ],
    [
      "an invalid render model",
      [["projects", 0, "kind"], "case_study"],
      "projects.0.kind",
    ],
  ])("rejects %s, naming it", (_name, edit, path) => {
    const result = check(exportSchema, applyEdits(validExport(), [edit]));
    expect(result.success).toBe(false);
    expect(result.paths).toEqual([path]);
  });
});

describe("case study and ADRs (story 14.2)", () => {
  const adr = (
    number: number,
    locale: "en" | "uk",
    lang: "en" | "uk" = "en",
  ): ProjectAdr => ({
    number,
    lang,
    route: { kind: "adr", locale, slug: "portfolio-cms", number },
    title: lang === "en" ? `Decision ${number}` : `Рішення ${number}`,
    date: "2026-12-21",
    context: doc("Context."),
    decision: doc("Decision."),
    alternatives: doc("Alternatives."),
    consequences: doc("Consequences."),
  });
  const detail = {
    lang: "en" as const,
    constraints: doc("Two weeks."),
    keyDecisions: [{ title: "Static export", rationale: "Simple.", adr: 1 }],
    evidence: [
      {
        type: "repository" as const,
        label: "Source",
        url: "https://example.org/repo",
      },
    ],
  };

  /** Bilingual: the Ukrainian page has its own problem, an English detail. */
  function caseStudy(): ProjectRenderModel {
    const model = bilingual();
    model.locales.en.caseStudy = { problem: doc("Problem."), detail };
    model.locales.uk.caseStudy = { problem: doc("Проблема."), detail };
    model.locales.en.adrs = [adr(1, "en"), adr(4, "en")];
    model.locales.uk.adrs = [adr(1, "uk"), adr(4, "uk", "uk")];
    return model;
  }
  const paths = (edits: Edit[]) =>
    check(projectRenderModelSchema, applyEdits(caseStudy(), edits)).paths;

  it("accepts an English detail and mixed ADR languages on a Ukrainian page", () => {
    expect(paths([])).toEqual([]);
  });

  it.each<[string, Edit, string]>([
    [
      "a statement on a Personal Project",
      [["locales", "en", "caseStudy", "statement"], "A statement."],
      "locales.en.caseStudy.statement",
    ],
    [
      "a detail in only one Locale",
      [["locales", "uk", "caseStudy", "detail"], DELETE],
      "locales.uk.caseStudy",
    ],
    [
      "a case study in only one Locale",
      [["locales", "uk", "caseStudy"], DELETE],
      "locales.uk.caseStudy",
    ],
    [
      "an empty detail",
      [
        ["locales", "en", "caseStudy", "detail"],
        { lang: "en", keyDecisions: [], evidence: [] },
      ],
      "locales.en.caseStudy.detail",
    ],
    [
      "an English detail that is not the English one",
      [["locales", "uk", "caseStudy", "detail", "constraints"], doc("Other.")],
      "locales.uk.caseStudy.detail",
    ],
    [
      "a Ukrainian detail on the English page",
      [["locales", "en", "caseStudy", "detail", "lang"], "uk"],
      "locales.en.caseStudy.detail.lang",
    ],
    [
      "a decision naming no ADR of the Project",
      [["locales", "en", "caseStudy", "detail", "keyDecisions", 0, "adr"], 2],
      "locales.en.caseStudy.detail.keyDecisions.0.adr",
    ],
    [
      "an evidence link that is not https",
      [
        ["locales", "en", "caseStudy", "detail", "evidence", 0, "url"],
        "http://example.org/",
      ],
      "locales.en.caseStudy.detail.evidence.0.url",
    ],
    [
      "an entry id",
      [["locales", "en", "adrs", 0, "id"], "x"],
      "locales.en.adrs.0",
    ],
    [
      "a duplicate ADR number",
      [["locales", "en", "adrs", 1, "number"], 1],
      "locales.en.adrs.1.number",
    ],
    [
      "an ADR route of another number",
      [["locales", "en", "adrs", 0, "route", "number"], 2],
      "locales.en.adrs.0.route",
    ],
    [
      "different ADRs per Locale",
      [["locales", "uk", "adrs", 1], DELETE],
      "locales.uk.adrs",
    ],
    [
      "an English ADR with other content",
      [["locales", "uk", "adrs", 0, "title"], "Other"],
      "locales.uk.adrs.0",
    ],
  ])("rejects %s", (_name, edit, path) => {
    const [at, value] = edit;
    // A deleted array item is a removed one, never a hole.
    const model = applyEdits(caseStudy(), value === DELETE ? [] : [edit]);
    if (value === DELETE) {
      let target = model as unknown as Record<string | number, unknown>;
      for (const key of at.slice(0, -1)) {
        target = target[key] as Record<string | number, unknown>;
      }
      const last = at[at.length - 1];
      if (Array.isArray(target)) target.splice(last as number, 1);
      else delete target[last];
    }
    const result = projectRenderModelSchema.safeParse(model);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toContain(
      path,
    );
  });

  it("accepts a statement on a Commercial case study", () => {
    expect(
      paths([
        [["evidenceLabel"], "commercial"],
        [["locales", "en", "caseStudy", "statement"], "A statement."],
        [["locales", "uk", "caseStudy", "statement"], "Твердження."],
      ]),
    ).toEqual([]);
  });

  it("keeps the case study of an English Fallback page English", () => {
    const model = englishOnly();
    for (const page of [model.locales.en, model.locales.uk]) {
      page.caseStudy = { problem: doc("Problem."), detail };
      page.adrs = [adr(1, page.route.locale, page.route.locale)];
    }
    // The ADR keeps its own Ukrainian, independently of the item.
    expect(check(projectRenderModelSchema, model).paths).toEqual([]);
    model.locales.uk.caseStudy = { problem: doc("Проблема."), detail };
    expect(check(projectRenderModelSchema, model).paths).toEqual([
      "locales.uk.caseStudy",
    ]);
  });
});

describe("public allowlist contract", () => {
  it("localized page keys are exactly the public localized fields", () => {
    const keys = Object.keys(projectRenderLocaleSchema.shape)
      .filter((key) => !["lang", "fallback", "route"].includes(key))
      // The case study's own fields, grouped under one key (story 14.2).
      .flatMap((key) =>
        key === "caseStudy"
          ? [
              ...Object.keys(projectCaseStudySchema.shape),
              ...Object.keys(caseStudyDetailSchema.shape),
            ]
          : [key],
      )
      .filter((key) => key !== "detail" && key !== "lang")
      .map((key) => (key === "statement" ? "commercialStatement" : key));
    expect(keys.sort()).toEqual(publicFields(true));
  });

  it("top-level content keys are exactly the public non-localized fields", () => {
    const keys = Object.keys(projectRenderModelSchema.shape).filter(
      (key) =>
        // `media` is no field: it describes the assets the rich text places.
        !["kind", "slug", "availableLocales", "locales", "media"].includes(key),
    );
    expect(keys.sort()).toEqual(publicFields(false));
  });

  it("the locale map has exactly the LOCALES", () => {
    expect(Object.keys(projectRenderModelSchema.shape.locales.shape)).toEqual([
      ...LOCALES,
    ]);
  });

  /**
   * Every object key reachable in a schema, walked through Zod's classes.
   * Throws on a non-strict object, which could carry keys outside the walk.
   */
  function keysOf(
    schema: z.ZodType,
    found = new Set<string>(),
    path = "(root)",
  ): Set<string> {
    if (schema instanceof z.ZodObject) {
      if (!(schema.def.catchall instanceof z.ZodNever)) {
        throw new Error(
          `Object at ${path} (keys ${Object.keys(schema.shape).join(", ")}) is not strict.`,
        );
      }
      for (const [key, value] of Object.entries(schema.shape)) {
        found.add(key);
        keysOf(value as z.ZodType, found, `${path}.${key}`);
      }
    } else if (schema instanceof z.ZodArray) {
      keysOf(schema.element as z.ZodType, found, `${path}[]`);
    } else if (schema instanceof z.ZodOptional) {
      keysOf(schema.unwrap() as z.ZodType, found, path);
    } else if (schema instanceof z.ZodUnion) {
      for (const option of schema.options) {
        keysOf(option as z.ZodType, found, path);
      }
    } else if (schema instanceof z.ZodTuple) {
      schema.def.items.forEach((item, index) =>
        keysOf(item as z.ZodType, found, `${path}[${index}]`),
      );
      if (schema.def.rest !== null) {
        keysOf(schema.def.rest as z.ZodType, found, `${path}[...]`);
      }
    } else if (!(
      schema instanceof z.ZodString ||
      schema instanceof z.ZodISODate ||
      schema instanceof z.ZodNumber ||
      schema instanceof z.ZodBoolean ||
      schema instanceof z.ZodLiteral ||
      schema instanceof z.ZodEnum
    )) {
      throw new Error(
        `Unhandled schema type "${schema.def.type}": extend the walk.`,
      );
    }
    return found;
  }

  const ownerOnly = fieldNames.filter(
    (name) => PROJECT_FIELDS[name].exposure === "ownerOnly",
  );
  const internals = [
    "body",
    "governance",
    "firstPublishedAt",
    "first_published_at",
    "savedAt",
    "savedFrom",
    "ndaConfirmation",
    // Entry ids (story 14.2): a decision names its ADR by number.
    "id",
    "adrId",
    "adrNumbers",
  ];

  it.each([
    ["the render model", projectRenderModelSchema],
    ["the export", exportSchema],
  ])("no Owner-only field name is reachable in %s", (_name, schema) => {
    const keys = keysOf(schema);
    // The walk reaches deep keys, so an empty result cannot pass vacuously.
    expect(keys).toContain("keyOutcomes");
    expect(keys).toContain("text");
    expect(ownerOnly).toEqual(["ndaSensitive"]);
    for (const name of [...ownerOnly, ...internals]) {
      expect(keys).not.toContain(name);
    }
  });

  it("the export carries only the six allowlisted top-level keys", () => {
    expect(Object.keys(exportSchema.shape).sort()).toEqual([
      "commit",
      "contentVersion",
      "exportSchemaVersion",
      "featured",
      "profile",
      "projects",
    ]);
  });
});
