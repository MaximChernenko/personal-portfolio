// The Project render-model builder (story 8.7): criteria 1–5 and 8–13, every
// row of the plan's I/O matrix, and the checks beyond them (allowlist-only
// keys, a marker sweep over models and refusals, no shared references,
// determinism, fixture parity, path sanitizing and a seeded randomized
// property test). Criteria 7 and 10's real-PostgreSQL half live in
// `application/project-render-model.integration.test.ts`.
import { readFileSync } from "node:fs";
import {
  LOCALES,
  type Locale,
  PROJECT_FIELDS,
  type ProjectBody,
  type ProjectGovernance,
  type ProjectRenderModel,
  type ProjectSave,
  exportSchema,
  projectAvailableLocales,
  projectRenderModelSchema,
  projectSaveSchema,
  type RichText,
} from "@portfolio/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildProjectRenderModelFromRevision,
  buildProjectRenderModelFromWorkingCopy,
  type ProjectRenderModelResult,
  type ProjectRevisionSource,
  type ProjectWorkingCopySource,
} from "./project-render-model.js";

afterEach(() => {
  vi.restoreAllMocks();
});

const SLUG = "portfolio-cms";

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

/** Publish-ready, English only, Personal, with technologies and a period. */
function english(): ProjectSave {
  return {
    body: {
      title: { en: "Portfolio CMS" },
      summary: { en: doc("A headless CMS.", "", "For this portfolio.") },
      role: { en: doc("Sole developer.") },
      keyOutcomes: { en: doc("Shipped the first release.") },
      technologies: ["TypeScript", "PostgreSQL"],
      period: { start: { year: 2025, month: 4 } },
    },
    governance: { evidenceLabel: "personal" },
  };
}

/** `english()` with every required Tier-1 field in Ukrainian too. */
function bilingual(): ProjectSave {
  const save = english();
  return {
    body: {
      ...save.body,
      title: { en: "Portfolio CMS", uk: "CMS портфоліо" },
      summary: { en: doc("A headless CMS."), uk: doc("Безголова CMS.") },
      role: { en: doc("Sole developer."), uk: doc("Єдиний розробник.") },
      keyOutcomes: { en: doc("Shipped."), uk: doc("Випущено.") },
    },
    governance: save.governance,
  };
}

function wc(
  save: { body: unknown; governance: unknown },
  slug: unknown = SLUG,
): ProjectWorkingCopySource {
  return {
    schemaVersion: 1,
    body: save.body,
    governance: save.governance,
    slug,
    adrNumbers: {},
  };
}

function revision(
  save: { body: unknown; governance: unknown },
  availableLocales: unknown,
  slug: unknown = SLUG,
): ProjectRevisionSource {
  return { ...wc(save, slug), availableLocales };
}

function expectModel(result: ProjectRenderModelResult): ProjectRenderModel {
  if (!result.ok) {
    throw new Error(
      `expected a model, got ${result.reason} ${JSON.stringify(result.issues)}`,
    );
  }
  return result.model;
}

function expectRefusal(
  result: ProjectRenderModelResult,
  reason: string,
): readonly { path: readonly (string | number)[]; code: string }[] {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("unreachable");
  expect(result.reason).toBe(reason);
  // A refusal holds a reason and issues, nothing else.
  expect(Object.keys(result).sort()).toEqual(["issues", "ok", "reason"]);
  for (const issue of result.issues) {
    expect(Object.keys(issue).sort()).toEqual(["code", "path"]);
  }
  return result.issues;
}

/** The only strings a refusal path may hold: fixed field names and `?`. */
const EXPECTED_SEGMENTS = new Set<string>([
  "?",
  "schemaVersion",
  "body",
  "governance",
  "slug",
  "availableLocales",
  "ndaSensitive",
  "kind",
  "evidenceLabel",
  "technologies",
  "period",
  "locales",
  "en",
  "uk",
  "lang",
  "fallback",
  "route",
  "locale",
  "title",
  "summary",
  "role",
  "keyOutcomes",
  "type",
  "content",
  "text",
  "start",
  "end",
  "year",
  "month",
  // Story 14.2.
  "adrNumbers",
  "adrs",
  "problem",
]);

/** Every segment of every real refusal issue is an index or a fixed name. */
function expectSafePaths(result: ProjectRenderModelResult): void {
  if (result.ok) return;
  for (const { path } of result.issues) {
    for (const segment of path) {
      if (typeof segment === "number") {
        expect(Number.isSafeInteger(segment) && segment >= 0).toBe(true);
      } else {
        expect(EXPECTED_SEGMENTS).toContain(segment);
      }
    }
  }
}

/** Every key the model may hold at any depth (array indexes aside). */
const ALLOWED_KEYS = new Set<string>([
  "kind",
  "slug",
  "availableLocales",
  "evidenceLabel",
  "technologies",
  "period",
  "locales",
  ...LOCALES,
  "lang",
  "fallback",
  "route",
  "locale",
  "title",
  "summary",
  "role",
  "keyOutcomes",
  "type",
  "content",
  "text",
  "start",
  "end",
  "year",
  "month",
  "adrs",
]);

function keysOf(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) keysOf(item, into);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      into.add(key);
      keysOf(item, into);
    }
  }
  return into;
}

function objectsOf(value: unknown, into = new Set<object>()): Set<object> {
  if (typeof value === "object" && value !== null && !into.has(value)) {
    into.add(value);
    for (const item of Object.values(value)) objectsOf(item, into);
  }
  return into;
}

function expectAllowlistOnly(model: ProjectRenderModel): void {
  for (const key of keysOf(model)) expect(ALLOWED_KEYS).toContain(key);
}

function expectExactKeys(model: ProjectRenderModel): void {
  const top = [
    "kind",
    "slug",
    "availableLocales",
    "evidenceLabel",
    "technologies",
    ...(model.period === undefined ? [] : ["period"]),
    "locales",
  ];
  expect(Object.keys(model).sort()).toEqual(top.sort());
  expect(Object.keys(model.locales).sort()).toEqual([...LOCALES].sort());
  for (const locale of LOCALES) {
    expect(Object.keys(model.locales[locale]).sort()).toEqual(
      [
        "lang",
        "fallback",
        "route",
        "title",
        "summary",
        "role",
        "keyOutcomes",
        "adrs",
      ].sort(),
    );
  }
}

describe("I/O matrix", () => {
  it("English only: uk is a whole-item English Fallback", () => {
    const save = english();
    const model = expectModel(buildProjectRenderModelFromWorkingCopy(wc(save)));
    expect(model.availableLocales).toEqual(["en"]);
    expect(model.locales.en).toMatchObject({ lang: "en", fallback: false });
    expect(model.locales.uk).toEqual({
      lang: "en",
      fallback: true,
      route: { kind: "project", locale: "uk", slug: SLUG },
      title: save.body.title?.en,
      summary: save.body.summary?.en,
      role: save.body.role?.en,
      keyOutcomes: save.body.keyOutcomes?.en,
      adrs: [],
    });
  });

  it("bilingual: both pages are their own Locale", () => {
    const save = bilingual();
    const model = expectModel(buildProjectRenderModelFromWorkingCopy(wc(save)));
    expect(model.availableLocales).toEqual(["en", "uk"]);
    for (const locale of LOCALES) {
      expect(model.locales[locale]).toEqual({
        lang: locale,
        fallback: false,
        route: { kind: "project", locale, slug: SLUG },
        title: save.body.title?.[locale],
        summary: save.body.summary?.[locale],
        role: save.body.role?.[locale],
        keyOutcomes: save.body.keyOutcomes?.[locale],
        adrs: [],
      });
    }
  });

  it.each(["title", "summary", "role", "keyOutcomes"] as const)(
    "partial uk (%s missing): whole-item fallback, no mixing",
    (missing) => {
      const save = bilingual();
      const field = save.body[missing] as Record<string, unknown>;
      delete field.uk;
      const model = expectModel(
        buildProjectRenderModelFromWorkingCopy(wc(save)),
      );
      expect(model.availableLocales).toEqual(["en"]);
      expect(model.locales.uk).toEqual({
        ...model.locales.en,
        route: { kind: "project", locale: "uk", slug: SLUG },
        fallback: true,
      });
      expect(JSON.stringify(model)).not.toMatch(/[А-Яа-яЄєІіЇїҐґ]/u);
    },
  );

  it("partial uk: a uk field with no visible text is not available", () => {
    const save = bilingual();
    save.body.role = { en: doc("Sole developer."), uk: doc("​", "") };
    const model = expectModel(buildProjectRenderModelFromWorkingCopy(wc(save)));
    expect(model.availableLocales).toEqual(["en"]);
    expect(model.locales.uk.lang).toBe("en");
  });

  it.each([
    [["en"], english()],
    [["en", "uk"], bilingual()],
  ] as const)(
    "revision agrees (%j): the persisted value is used",
    (available, save) => {
      const model = expectModel(
        buildProjectRenderModelFromRevision(revision(save, [...available])),
      );
      expect(model.availableLocales).toEqual(available);
      expect(model).toEqual(
        expectModel(buildProjectRenderModelFromWorkingCopy(wc(save))),
      );
    },
  );

  it.each([
    ["uk missing", english(), ["en", "uk"]],
    ["uk complete", bilingual(), ["en"]],
  ] as const)(
    "revision disagrees (%s): inconsistent_availability",
    (_name, save, available) => {
      expect(
        expectRefusal(
          buildProjectRenderModelFromRevision(revision(save, [...available])),
          "inconsistent_availability",
        ),
      ).toEqual([{ path: ["availableLocales"], code: "custom" }]);
    },
  );

  it.each([
    ["uk only", ["uk"]],
    ["duplicate", ["en", "en"]],
    ["duplicate pair", ["en", "uk", "uk"]],
    ["unknown Locale", ["fr"]],
    ["unknown Locale with en", ["en", "fr"]],
    ["non-canonical order", ["uk", "en"]],
    ["empty", []],
    ["not an array", "en"],
    ["a PostgreSQL literal", "{en}"],
    ["null", null],
    ["absent", undefined],
    ["an object", { 0: "en", length: 1 }],
    ["a wrong case", ["EN"]],
    ["a sparse array", Object.assign(new Array<string>(2), { 1: "en" })],
  ])("malformed availability (%s): invalid_source", (_name, available) => {
    expect(
      expectRefusal(
        buildProjectRenderModelFromRevision(revision(english(), available)),
        "invalid_source",
      ),
    ).toEqual([{ path: ["availableLocales"], code: "invalid_value" }]);
  });

  it.each([2, 0, "1", 1.5, null, undefined, 1n, [1]])(
    "unknown version %s: unsupported_schema_version from both sources",
    (schemaVersion) => {
      const save = english();
      for (const result of [
        buildProjectRenderModelFromWorkingCopy({ ...wc(save), schemaVersion }),
        buildProjectRenderModelFromRevision({
          ...revision(save, ["en"]),
          schemaVersion,
        }),
      ]) {
        expect(expectRefusal(result, "unsupported_schema_version")).toEqual([
          { path: ["schemaVersion"], code: "invalid_value" },
        ]);
      }
    },
  );

  const UNKNOWN_FIELD = "unknownFieldMarker";
  const unknownKeyCases: [string, () => ProjectSave, (string | number)[]][] = [
    [
      "body",
      () => {
        const save = english();
        (save.body as Record<string, unknown>)[UNKNOWN_FIELD] = "v";
        return save;
      },
      ["body"],
    ],
    [
      "governance",
      () => {
        const save = english();
        (save.governance as Record<string, unknown>)[UNKNOWN_FIELD] = "v";
        return save;
      },
      ["governance"],
    ],
    [
      "a localized map",
      () => {
        const save = english();
        (save.body.title as Record<string, unknown>)[UNKNOWN_FIELD] = "v";
        return save;
      },
      ["body", "title"],
    ],
    [
      "a rich-text node",
      () => {
        const save = english();
        const summary = save.body.summary?.en as unknown as {
          content: Record<string, unknown>[];
        };
        summary.content[0][UNKNOWN_FIELD] = "v";
        return save;
      },
      ["body", "summary", "en", "content", 0],
    ],
    [
      "the period",
      () => {
        const save = english();
        (save.body.period?.start as Record<string, unknown>)[UNKNOWN_FIELD] = 1;
        return save;
      },
      ["body", "period", "start"],
    ],
    [
      "a body __proto__ from JSON.parse",
      () => ({
        ...english(),
        body: JSON.parse(
          JSON.stringify(english().body).replace(
            /^\{/,
            '{"__proto__":{"polluted":"v"},',
          ),
        ) as ProjectBody,
      }),
      ["body"],
    ],
    [
      "a governance __proto__ from JSON.parse",
      () => ({
        ...english(),
        governance: JSON.parse(
          '{"evidenceLabel":"personal","__proto__":{"ndaSensitive":false}}',
        ) as ProjectGovernance,
      }),
      ["governance"],
    ],
  ];

  it.each(unknownKeyCases)(
    "unknown key in %s: invalid_source, refused not stripped, name nowhere",
    (_name, make, path) => {
      const save = make();
      for (const result of [
        buildProjectRenderModelFromWorkingCopy(wc(save)),
        buildProjectRenderModelFromRevision(revision(save, ["en"])),
      ]) {
        const issues = expectRefusal(result, "invalid_source");
        expect(issues).toContainEqual({ path, code: "unrecognized_keys" });
        expectSafePaths(result);
        const serialized = JSON.stringify(result);
        expect(serialized).not.toContain(UNKNOWN_FIELD);
        expect(serialized).not.toContain("__proto__");
        expect(serialized).not.toContain("polluted");
      }
    },
  );

  const saveTierCases: [string, (save: ProjectSave) => void][] = [
    [
      "a wrong title type",
      (save) => {
        (save.body.title as Record<string, unknown>).en = 5;
      },
    ],
    [
      "a body that is not an object",
      (save) => {
        (save as { body: unknown }).body = "body";
      },
    ],
    [
      "governance that is null",
      (save) => {
        (save as { governance: unknown }).governance = null;
      },
    ],
    [
      "a forbidden code point (NUL)",
      (save) => {
        save.body.title = { en: "Port\u0000folio" };
      },
    ],
    [
      "a forbidden code point (bidi override)",
      (save) => {
        save.body.role = { en: doc("Sole ‮developer.") };
      },
    ],
    [
      "a lone surrogate",
      (save) => {
        save.body.title = { en: "Portfolio \ud800" };
      },
    ],
    [
      "an oversize title",
      (save) => {
        save.body.title = { en: "x".repeat(201) };
      },
    ],
    [
      "a duplicate technology",
      (save) => {
        save.body.technologies = ["React", "react"];
      },
    ],
    [
      "a padded technology",
      (save) => {
        save.body.technologies = [" React"];
      },
    ],
    [
      "an empty paragraph with content",
      (save) => {
        save.body.summary = {
          en: { type: "doc", content: [{ type: "paragraph", content: [] }] },
        };
      },
    ],
    [
      "a rich-text mark",
      (save) => {
        (save.body.summary as Record<string, unknown>).en = {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Hi", marks: [] }],
            },
          ],
        };
      },
    ],
    [
      "a period month out of range",
      (save) => {
        save.body.period = { start: { year: 2025, month: 13 } };
      },
    ],
    [
      "an unknown Evidence Label",
      (save) => {
        (save.governance as Record<string, unknown>).evidenceLabel = "client";
      },
    ],
    [
      "Commercial without the NDA flag",
      (save) => {
        save.governance = { evidenceLabel: "commercial" };
      },
    ],
    [
      "a non-boolean NDA flag",
      (save) => {
        (save.governance as Record<string, unknown>).ndaSensitive = "yes";
      },
    ],
  ];

  it.each(saveTierCases)(
    "save-tier violation (%s): invalid_source",
    (_name, mutate) => {
      const save = english();
      mutate(save);
      expect(projectSaveSchema.safeParse(save).success).toBe(false);
      expectRefusal(
        buildProjectRenderModelFromWorkingCopy(wc(save)),
        "invalid_source",
      );
      expectRefusal(
        buildProjectRenderModelFromRevision(revision(save, ["en"])),
        "invalid_source",
      );
    },
  );

  it.each([
    ["uppercase", "Portfolio-CMS"],
    ["a space", "portfolio cms"],
    ["empty", ""],
    ["too long", "a".repeat(101)],
    ["a trailing hyphen", "portfolio-"],
    ["not a string", 7],
    ["absent", undefined],
  ])("bad slug (%s): invalid_source at slug", (_name, slug) => {
    const issues = expectRefusal(
      buildProjectRenderModelFromWorkingCopy({ ...wc(english()), slug }),
      "invalid_source",
    );
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) expect(issue.path).toEqual(["slug"]);
    expectRefusal(
      buildProjectRenderModelFromRevision({
        ...revision(english(), ["en"]),
        slug,
      }),
      "invalid_source",
    );
  });

  it.each(["title", "summary", "role", "keyOutcomes"] as const)(
    "not ready (English %s missing): not_publishable with its path",
    (field) => {
      const save = english();
      delete (save.body[field] as Record<string, unknown>).en;
      for (const result of [
        buildProjectRenderModelFromWorkingCopy(wc(save)),
        buildProjectRenderModelFromRevision(revision(save, ["en"])),
      ]) {
        expect(expectRefusal(result, "not_publishable")).toEqual([
          { path: ["body", field, "en"], code: "custom" },
        ]);
      }
    },
  );

  it("not ready: no Evidence Label", () => {
    const save = english();
    save.governance = {};
    expect(
      expectRefusal(
        buildProjectRenderModelFromWorkingCopy(wc(save)),
        "not_publishable",
      ),
    ).toEqual([{ path: ["governance", "evidenceLabel"], code: "custom" }]);
  });

  it("not ready: an empty Draft lists every failing path", () => {
    expect(
      expectRefusal(
        buildProjectRenderModelFromWorkingCopy(
          wc({ body: {}, governance: {} }),
        ),
        "not_publishable",
      ),
    ).toEqual([
      { path: ["body", "title", "en"], code: "custom" },
      { path: ["body", "summary", "en"], code: "custom" },
      { path: ["body", "role", "en"], code: "custom" },
      { path: ["body", "keyOutcomes", "en"], code: "custom" },
      { path: ["governance", "evidenceLabel"], code: "custom" },
    ]);
  });

  it("not ready: Ukrainian-only content and an invisible English title", () => {
    const ukOnly = bilingual();
    ukOnly.body.title = { uk: "CMS портфоліо" };
    expectRefusal(
      buildProjectRenderModelFromWorkingCopy(wc(ukOnly)),
      "not_publishable",
    );
    const invisible = english();
    invisible.body.title = { en: "​ \t" };
    expectRefusal(
      buildProjectRenderModelFromWorkingCopy(wc(invisible)),
      "not_publishable",
    );
  });

  it("not ready: a period that ends before it starts", () => {
    const save = english();
    save.body.period = {
      start: { year: 2025, month: 4 },
      end: { year: 2025, month: 3 },
    };
    expect(
      expectRefusal(
        buildProjectRenderModelFromWorkingCopy(wc(save)),
        "not_publishable",
      ),
    ).toEqual([{ path: ["body", "period"], code: "custom" }]);
  });

  it("output fails the render-model schema: invalid_model, no partial model", () => {
    const original = projectRenderModelSchema.safeParse;
    vi.spyOn(projectRenderModelSchema, "safeParse").mockImplementation(
      (candidate) => {
        const model = candidate as ProjectRenderModel;
        // A mapping bug: the Ukrainian page claims to be its own Locale.
        return original({
          ...model,
          locales: {
            ...model.locales,
            uk: { ...model.locales.uk, fallback: false, lang: "uk" },
          },
        });
      },
    );
    const result = buildProjectRenderModelFromWorkingCopy(wc(english()));
    expect(expectRefusal(result, "invalid_model")).toEqual([
      { path: ["locales", "uk", "fallback"], code: "custom" },
    ]);
    expect(JSON.stringify(result)).not.toContain("Portfolio");
  });

  it("no technologies: an absent list becomes []", () => {
    const save = english();
    delete save.body.technologies;
    const model = expectModel(buildProjectRenderModelFromWorkingCopy(wc(save)));
    expect(model.technologies).toEqual([]);
  });

  it.each<[string, ProjectGovernance]>([
    ["Commercial", { evidenceLabel: "commercial", ndaSensitive: true }],
    [
      "Personal and NDA-sensitive",
      { evidenceLabel: "personal", ndaSensitive: true },
    ],
    [
      "Personal, flag false",
      { evidenceLabel: "personal", ndaSensitive: false },
    ],
  ])("sensitive (%s): builds with no NDA key (criterion 13)", (_n, gov) => {
    const save = { ...english(), governance: gov };
    for (const result of [
      buildProjectRenderModelFromWorkingCopy(wc(save)),
      buildProjectRenderModelFromRevision(revision(save, ["en"])),
    ]) {
      const model = expectModel(result);
      expectExactKeys(model);
      expect(model.evidenceLabel).toBe(gov.evidenceLabel);
      expect(JSON.stringify(result)).not.toMatch(/nda|sensitive|publishable/i);
    }
  });
});

describe("criterion 1: one builder serves both sources", () => {
  it.each([
    ["English only", english()],
    ["bilingual", bilingual()],
  ])("%s: both entry points give the same schema-valid model", (_n, save) => {
    const fromWorkingCopy = expectModel(
      buildProjectRenderModelFromWorkingCopy(wc(save)),
    );
    const fromRevision = expectModel(
      buildProjectRenderModelFromRevision(
        revision(save, projectAvailableLocales(save.body)),
      ),
    );
    expect(fromRevision).toEqual(fromWorkingCopy);
    expect(projectRenderModelSchema.safeParse(fromWorkingCopy).success).toBe(
      true,
    );
  });

  it("takes no consumer, audience or caller argument", () => {
    expect(buildProjectRenderModelFromWorkingCopy.length).toBe(1);
    expect(buildProjectRenderModelFromRevision.length).toBe(1);
  });
});

describe("criterion 2: allowlisted fields only, fresh output", () => {
  it("holds exactly the allowlisted keys, with and without a period", () => {
    const withPeriod = expectModel(
      buildProjectRenderModelFromWorkingCopy(wc(bilingual())),
    );
    expectExactKeys(withPeriod);
    expectAllowlistOnly(withPeriod);
    expect(withPeriod.period).toEqual({ start: { year: 2025, month: 4 } });

    const save = bilingual();
    delete save.body.period;
    const withoutPeriod = expectModel(
      buildProjectRenderModelFromWorkingCopy(wc(save)),
    );
    expectExactKeys(withoutPeriod);
    expect("period" in withoutPeriod).toBe(false);
  });

  it("shares no object or array with the input, and input changes after the build leave it unchanged", () => {
    const save = bilingual();
    save.body.period = {
      start: { year: 2024, month: 1 },
      end: { year: 2025, month: 2 },
    };
    const source = revision(save, ["en", "uk"]);
    const inputObjects = objectsOf(source);
    const model = expectModel(buildProjectRenderModelFromRevision(source));
    for (const object of objectsOf(model)) {
      expect(inputObjects.has(object)).toBe(false);
    }
    const snapshot = structuredClone(model);

    // Mutate every level of the input.
    const body = save.body;
    (body.title as Record<string, string>).en = "Changed";
    const summary = body.summary?.en as unknown as {
      content: { content?: { text: string }[] }[];
    };
    (summary.content[0].content as { text: string }[])[0].text = "Changed";
    summary.content.push({});
    body.technologies?.push("Changed");
    (body.period?.start as { year: number }).year = 1999;
    (source.availableLocales as string[]).push("fr");
    save.governance.evidenceLabel = "commercial";

    expect(model).toEqual(snapshot);
  });
});

describe("criterion 4: nothing non-public leaks through a model or a refusal", () => {
  const MARK = "LEAKMARK";
  let n = 0;
  const marker = () => `${MARK}${(n += 1)}x`;

  const failing: [string, () => ProjectRevisionSource][] = [
    [
      "ndaSensitive holding a marker",
      () =>
        revision(
          {
            ...english(),
            governance: { evidenceLabel: "personal", ndaSensitive: marker() },
          },
          ["en"],
        ),
    ],
    [
      "an unknown body key and value",
      () => {
        const save = english();
        (save.body as Record<string, unknown>)[marker()] = marker();
        return revision(save, ["en"]);
      },
    ],
    [
      "an unknown governance key and value",
      () => {
        const save = english();
        (save.governance as Record<string, unknown>)[marker()] = {
          [marker()]: marker(),
        };
        return revision(save, ["en"]);
      },
    ],
    [
      "an unknown key inside rich text",
      () => {
        const save = english();
        (save.body.role as Record<string, unknown>).en = {
          type: "doc",
          content: [{ type: "paragraph", [marker()]: marker() }],
          attrs: { [marker()]: marker() },
        };
        return revision(save, ["en"]);
      },
    ],
    [
      "a title with a forbidden code point",
      () => {
        const save = english();
        save.body.title = { en: `${marker()}\u0007` };
        return revision(save, ["en"]);
      },
    ],
    [
      "an oversize title",
      () => {
        const save = english();
        save.body.title = { en: marker().repeat(30) };
        return revision(save, ["en"]);
      },
    ],
    [
      "a duplicate technology (its message names it)",
      () => {
        const save = english();
        const name = marker();
        save.body.technologies = [name, name.toLowerCase()];
        return revision(save, ["en"]);
      },
    ],
    [
      "a wrong rich-text node type",
      () => {
        const save = english();
        (save.body.keyOutcomes as Record<string, unknown>).en = {
          type: marker(),
          content: [
            { type: "paragraph", content: [{ type: "text", text: marker() }] },
          ],
        };
        return revision(save, ["en"]);
      },
    ],
    [
      "an unknown Evidence Label",
      () =>
        revision({ ...english(), governance: { evidenceLabel: marker() } }, [
          "en",
        ]),
    ],
    ["an invalid slug", () => revision(english(), ["en"], marker())],
    [
      "a marker schema version",
      () => ({ ...revision(english(), ["en"]), schemaVersion: marker() }),
    ],
    [
      "rich text over the character limit (its issue carries the doc)",
      () => {
        const save = english();
        const text = marker().repeat(Math.ceil(8_000 / marker().length));
        save.body.summary = { en: doc(text, text, text) };
        return revision(save, ["en"]);
      },
    ],
    [
      "Commercial without the NDA flag, with marker content",
      () => {
        const save = english();
        save.body.title = { en: marker() };
        save.body.role = { en: doc(marker()) };
        save.governance = { evidenceLabel: "commercial" };
        return revision(save, ["en"]);
      },
    ],
    [
      "Commercial with the NDA flag false, with marker content",
      () => {
        const save = english();
        save.body.technologies = [marker()];
        save.governance = { evidenceLabel: "commercial", ndaSensitive: false };
        return revision(save, ["en"]);
      },
    ],
    [
      "a not-publishable Draft with marker content",
      () => {
        const save = english();
        save.body.title = { uk: marker() };
        save.governance = { ndaSensitive: true };
        return revision(save, ["en"]);
      },
    ],
  ];

  // The revision-only checks: the Working Copy of the same content builds.
  const revisionOnly: [string, () => ProjectRevisionSource][] = [
    ["a marker availability", () => revision(english(), [marker()])],
    [
      "an inconsistent availability with marker content",
      () => {
        const save = english();
        save.body.title = { en: marker() };
        return revision(save, ["en", "uk"]);
      },
    ],
  ];

  it.each(revisionOnly)(
    "revision refusal for %s carries no marker",
    (_n, make) => {
      const result = buildProjectRenderModelFromRevision(make());
      expect(result.ok).toBe(false);
      expectSafePaths(result);
      expect(JSON.stringify(result)).not.toContain(MARK);
    },
  );

  it.each(failing)("refusal for %s carries no marker", (_name, make) => {
    const source = make();
    for (const result of [
      buildProjectRenderModelFromRevision(source),
      buildProjectRenderModelFromWorkingCopy(source),
    ]) {
      expect(result.ok).toBe(false);
      expectSafePaths(result);
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain(MARK);
      expect(serialized.toLowerCase()).not.toContain(MARK.toLowerCase());
      // Only paths and codes: no message text.
      expect(serialized).not.toMatch(/"(message|input|keys|values|errors)"/);
    }
  });

  it("a successful model carries no governance flag marker", () => {
    // `ndaSensitive` is a boolean; its presence is the non-public value.
    const save = english();
    save.governance = { evidenceLabel: "commercial", ndaSensitive: true };
    const result = buildProjectRenderModelFromWorkingCopy(wc(save));
    expectExactKeys(expectModel(result));
    expect(JSON.stringify(result)).not.toMatch(/nda/i);
  });
});

describe("issue sanitizing (unusual validation paths)", () => {
  const MARK = "SANMARK";
  const crafted = [
    {
      code: `${MARK}_code`,
      path: [
        Symbol(MARK),
        `${MARK}name`,
        -1,
        1.5,
        Number.MAX_SAFE_INTEGER + 1,
        Number.NaN,
        "body",
        0,
        "0",
        { toString: () => MARK },
      ],
      message: MARK,
      input: MARK,
      keys: [MARK],
      values: [MARK],
      errors: [[{ code: "custom", path: [MARK], message: MARK }]],
    },
    { code: "unrecognized_keys", path: ["governance"], keys: [MARK] },
    {
      code: "invalid_union",
      path: "not-an-array",
      errors: [[{ message: MARK }]],
    },
    { code: undefined, path: undefined, message: MARK },
    { code: "__proto__", path: ["__proto__", "constructor", "toString"] },
  ];
  const expected = [
    {
      path: ["?", "?", "?", "?", "?", "?", "body", 0, "?", "?"],
      code: "invalid",
    },
    { path: ["governance"], code: "unrecognized_keys" },
    { path: [], code: "invalid_union" },
    { path: [], code: "invalid" },
    { path: ["?", "?", "?"], code: "invalid" },
  ];

  it.each([
    ["the save tier", projectSaveSchema, "invalid_source"],
    ["the render-model schema", projectRenderModelSchema, "invalid_model"],
  ] as const)(
    "%s: unknown segments become ?, unknown codes become invalid",
    (_name, schema, reason) => {
      vi.spyOn(schema, "safeParse").mockReturnValue({
        success: false,
        error: { issues: crafted },
      } as never);
      const result = buildProjectRenderModelFromWorkingCopy(wc(english()));
      expect(expectRefusal(result, reason)).toEqual(expected);
      expect(JSON.stringify(result)).not.toContain(MARK);
    },
  );

  it("real Zod union and unknown-key issues on the output are reduced to path and code", () => {
    const original = projectRenderModelSchema.safeParse;
    vi.spyOn(projectRenderModelSchema, "safeParse").mockImplementation(
      (candidate) => {
        const model = candidate as ProjectRenderModel;
        return original({
          ...model,
          [`${MARK}key`]: MARK,
          locales: {
            ...model.locales,
            en: {
              ...model.locales.en,
              route: { kind: MARK, locale: MARK, slug: MARK },
            },
          },
        });
      },
    );
    const result = buildProjectRenderModelFromWorkingCopy(wc(english()));
    const issues = expectRefusal(result, "invalid_model");
    expect(issues).toContainEqual({ path: [], code: "unrecognized_keys" });
    expect(issues).toContainEqual({
      path: ["locales", "en", "route", "kind"],
      code: "invalid_union",
    });
    expect(JSON.stringify(result)).not.toContain(MARK);
  });
});

describe("criterion 8: stored content passes through unchanged", () => {
  it("keeps titles, rich text, technologies and the period exactly", () => {
    const save = english();
    save.body.title = { en: "  Padded\ttitle <b>not HTML</b>  " };
    save.body.summary = {
      en: doc("", " Leading space", "", "", "Trailing space ", ""),
    };
    save.body.technologies = ["zeta", "Alpha", "beta", "C++"];
    save.body.period = {
      start: { year: 1900, month: 1 },
      end: { year: 2100, month: 12 },
    };
    const before = structuredClone(save);
    const model = expectModel(buildProjectRenderModelFromWorkingCopy(wc(save)));
    expect(model.locales.en.title).toBe(before.body.title?.en);
    expect(model.locales.en.summary).toEqual(before.body.summary?.en);
    expect(model.locales.uk.summary).toEqual(before.body.summary?.en);
    expect(model.technologies).toEqual(before.body.technologies);
    expect(model.period).toEqual(before.body.period);
    expect(model.evidenceLabel).toBe("personal");
  });
});

describe("criterion 11: deterministic and pure", () => {
  it.each([
    ["a model", () => revision(bilingual(), ["en", "uk"])],
    ["a refusal", () => revision(english(), ["en", "uk"])],
    [
      "an invalid source",
      () => revision({ body: { x: 1 }, governance: {} }, ["en"]),
    ],
  ])("%s: two builds are deep-equal and the input is unchanged", (_n, make) => {
    const source = make();
    const before = structuredClone(source);
    const first = buildProjectRenderModelFromRevision(source);
    const second = buildProjectRenderModelFromRevision(source);
    expect(second).toEqual(first);
    expect(buildProjectRenderModelFromWorkingCopy(source)).toEqual(
      buildProjectRenderModelFromWorkingCopy(source),
    );
    expect(source).toEqual(before);
  });

  it("never throws on hostile values", () => {
    const hostile: unknown[] = [
      null,
      undefined,
      0,
      Number.NaN,
      -1,
      "",
      "x",
      [],
      [null],
      {},
      { title: null },
      { title: { en: { type: "doc" } } },
      {
        summary: {
          en: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: 5 }] },
            ],
          },
        },
      },
      { technologies: [null, 1, {}] },
      { period: { start: "2025-01" } },
      1n,
      Symbol("s"),
      () => 0,
      new Date(0),
      new Map([["en", "x"]]),
      Object.create(null),
      [["en"]],
    ];
    for (const value of hostile) {
      const sources: ProjectRevisionSource[] = [
        { ...revision(english(), ["en"]), schemaVersion: value },
        { ...revision(english(), ["en"]), body: value },
        { ...revision(english(), ["en"]), governance: value },
        { ...revision(english(), ["en"]), slug: value },
        { ...revision(english(), ["en"]), availableLocales: value },
      ];
      for (const source of sources) {
        expect(() => buildProjectRenderModelFromRevision(source)).not.toThrow();
        expect(() =>
          buildProjectRenderModelFromWorkingCopy(source),
        ).not.toThrow();
      }
    }
  });
});

describe("criterion 12: models match the public site's fixture export", () => {
  const fixture = exportSchema.parse(
    JSON.parse(
      readFileSync(
        new URL("../../../site/fixtures/site-export.json", import.meta.url),
        "utf8",
      ),
    ),
  );

  /** The stored content equivalent to one fixture Project. */
  function sourceOf(project: ProjectRenderModel): ProjectSave {
    const body: ProjectBody = {
      title: {},
      summary: {},
      role: {},
      keyOutcomes: {},
      technologies: [...project.technologies],
    };
    if (project.period !== undefined) body.period = project.period;
    for (const locale of LOCALES) {
      const page = project.locales[locale];
      if (page.fallback) continue;
      for (const field of [
        "title",
        "summary",
        "role",
        "keyOutcomes",
      ] as const) {
        (body[field] as Record<Locale, unknown>)[locale] = page[field];
      }
    }
    const governance: ProjectGovernance =
      project.evidenceLabel === "commercial"
        ? { evidenceLabel: "commercial", ndaSensitive: true }
        : { evidenceLabel: project.evidenceLabel };
    return structuredClone({ body, governance });
  }

  it("holds the four Projects, in the Work order (story 13.2)", () => {
    expect(fixture.projects.map((project) => project.slug)).toEqual([
      "fixture-tracer-project",
      "fixture-bilingual-project",
      "fixture-complete-project",
      "fixture-case-study",
    ]);
  });

  // The case study is built from a stored body with ids, which no model
  // holds: its rules are tested below ("case study and ADRs").
  const plain = fixture.projects.filter(
    (project) => project.locales.en.caseStudy === undefined,
  );

  it.each(plain.map((project) => [project.slug, project] as const))(
    "%s: both sources rebuild the fixture model exactly",
    (slug, project) => {
      const save = sourceOf(project);
      expect(
        expectModel(buildProjectRenderModelFromWorkingCopy(wc(save, slug))),
      ).toEqual(project);
      expect(
        expectModel(
          buildProjectRenderModelFromRevision(
            revision(save, [...project.availableLocales], slug),
          ),
        ),
      ).toEqual(project);
    },
  );
});

const CASE_STUDY_FIELDS = new Set([
  "problem",
  "commercialStatement",
  "constraints",
  "architecture",
  "keyDecisions",
  "evidence",
]);

describe("case study and ADRs (story 14.2)", () => {
  const ID = {
    decision: "aaaaaaaa-0000-4000-8000-000000000001",
    evidence: "aaaaaaaa-0000-4000-8000-000000000002",
    first: "aaaaaaaa-0000-4000-8000-00000000000a",
    second: "aaaaaaaa-0000-4000-8000-00000000000b",
  };
  const adr = (id: string, title: string, uk?: string) => {
    const text = (en: string) =>
      uk === undefined ? { en: doc(en) } : { en: doc(en), uk: doc(uk) };
    return {
      id,
      title: uk === undefined ? { en: title } : { en: title, uk },
      date: "2026-12-21",
      context: text("Context."),
      decision: text("Decision."),
      alternatives: text("Alternatives."),
      consequences: text("Consequences."),
    };
  };
  /** Bilingual, one ADR of two in Ukrainian; numbered against its order. */
  function caseStudy(): ProjectSave {
    const save = bilingual();
    return {
      ...save,
      body: {
        ...save.body,
        problem: { en: doc("Problem."), uk: doc("Проблема.") },
        constraints: { en: doc("Two weeks."), uk: doc("Два тижні.") },
        // Saved without text: no section, never an empty one (LR-3).
        architecture: { en: doc("") },
        keyDecisions: [
          {
            id: ID.decision,
            title: { en: "Static", uk: "Статика" },
            rationale: { en: "Simple.", uk: "Просто." },
            adrId: ID.second,
          },
        ],
        evidence: [
          {
            id: ID.evidence,
            type: "ci",
            label: { en: "Pipeline", uk: "Конвеєр" },
            url: "https://example.org/ci",
          },
        ],
        adrs: [adr(ID.first, "First", "Перший"), adr(ID.second, "Second")],
      },
    };
  }
  const NUMBERS = { [ID.first]: 3, [ID.second]: 1 };
  const build = (save: ProjectSave, adrNumbers: unknown = NUMBERS) =>
    buildProjectRenderModelFromWorkingCopy({ ...wc(save), adrNumbers });

  it("resolves decisions to numbers, orders ADRs by number and holds no id", () => {
    const model = expectModel(build(caseStudy()));
    expect(model.locales.uk.caseStudy).toEqual({
      problem: doc("Проблема."),
      detail: {
        lang: "uk",
        constraints: doc("Два тижні."),
        keyDecisions: [{ title: "Статика", rationale: "Просто.", adr: 1 }],
        evidence: [
          { type: "ci", label: "Конвеєр", url: "https://example.org/ci" },
        ],
      },
    });
    expect(
      model.locales.uk.adrs.map(({ number, lang, title, route }) => ({
        number,
        lang,
        title,
        route,
      })),
    ).toEqual([
      {
        number: 1,
        lang: "en",
        title: "Second",
        route: { kind: "adr", locale: "uk", slug: SLUG, number: 1 },
      },
      {
        number: 3,
        lang: "uk",
        title: "Перший",
        route: { kind: "adr", locale: "uk", slug: SLUG, number: 3 },
      },
    ]);
    const json = JSON.stringify(model);
    for (const id of Object.values(ID)) expect(json).not.toContain(id);
  });

  it("shows the whole detail in English when one part lacks Ukrainian", () => {
    const save = caseStudy();
    save.body.evidence![0].label = { en: "Pipeline" };
    const model = expectModel(build(save));
    expect(model.locales.uk).toMatchObject({ lang: "uk", fallback: false });
    expect(model.locales.uk.caseStudy?.problem).toEqual(doc("Проблема."));
    expect(model.locales.uk.caseStudy?.detail).toEqual(
      model.locales.en.caseStudy?.detail,
    );
  });

  it("falls back whole without a Ukrainian problem; an ADR keeps its own", () => {
    const save = caseStudy();
    save.body.problem = { en: doc("Problem.") };
    const model = expectModel(build(save));
    expect(model.availableLocales).toEqual(["en"]);
    expect(model.locales.uk.caseStudy).toEqual(model.locales.en.caseStudy);
    expect(model.locales.uk.adrs.map(({ lang }) => lang)).toEqual(["en", "uk"]);
  });

  it("carries a statement for a Commercial case study only", () => {
    const save = caseStudy();
    save.body.commercialStatement = { en: "Cleared.", uk: "Дозволено." };
    expect(
      expectModel(build(save)).locales.en.caseStudy?.statement,
    ).toBeUndefined();
    const commercial: ProjectSave = {
      ...save,
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    };
    expect(expectModel(build(commercial)).locales.uk.caseStudy?.statement).toBe(
      "Дозволено.",
    );
  });

  it("builds ADRs without a case study, and a case study without detail", () => {
    const { adrs, problem } = caseStudy().body;
    const save = bilingual();
    const only = expectModel(build({ ...save, body: { ...save.body, adrs } }));
    expect(only.locales.en.caseStudy).toBeUndefined();
    expect(only.locales.en.adrs).toHaveLength(2);
    const bare = expectModel(
      build({ ...save, body: { ...save.body, problem } }),
    );
    expect(bare.locales.en.caseStudy).toEqual({ problem: doc("Problem.") });
  });

  it.each([
    ["no numbers", undefined],
    ["an ADR without a number", { [ID.first]: 1 }],
    ["a number that is no positive integer", { ...NUMBERS, [ID.first]: 0 }],
    ["an array", [1, 2]],
  ])("refuses %s", (_name, numbers) => {
    const result = buildProjectRenderModelFromWorkingCopy({
      ...wc(caseStudy()),
      adrNumbers: numbers,
    });
    expect(expectRefusal(result, "invalid_source")).toEqual([
      { path: ["adrNumbers"], code: "invalid_value" },
    ]);
  });

  it("refuses two ADRs with one number", () => {
    const result = build(caseStudy(), { [ID.first]: 1, [ID.second]: 1 });
    expectRefusal(result, "invalid_model");
  });
});

describe("seeded randomized property test", () => {
  /** mulberry32: a small deterministic PRNG, so a failure reproduces. */
  function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const SEED = 0x8_7_2026;
  const CASES = 500;
  const WORDS = [
    "alpha",
    "Beta",
    "гамма",
    "Дельта",
    "ґанок",
    "<script>",
    "x&y",
    '"quoted"',
    "😀",
    "é",
    "ZWJ‍word",
    "Ω",
    "1 500 ₴",
  ];

  function generate(random: () => number, index: number) {
    const int = (min: number, max: number) =>
      min + Math.floor(random() * (max - min + 1));
    const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)];
    const text = () =>
      Array.from({ length: int(1, 4) }, () => pick(WORDS)).join(
        pick([" ", "\t", "  "]),
      );
    const richText = (): RichText => {
      const paragraphs: string[] = Array.from({ length: int(1, 4) }, () =>
        random() < 0.3 ? "" : text(),
      );
      if (!paragraphs.some((paragraph) => paragraph !== "")) {
        paragraphs[int(0, paragraphs.length - 1)] = text();
      }
      return doc(...paragraphs);
    };
    const localized = <T>(make: () => T, uk: boolean) =>
      uk ? { en: make(), uk: make() } : { en: make() };

    const ukMode = pick(["none", "all", "partial"] as const);
    const fields = ["title", "summary", "role", "keyOutcomes"] as const;
    const withUk = new Set<string>(
      ukMode === "all"
        ? fields
        : ukMode === "none"
          ? []
          : fields.filter(() => random() < 0.5).slice(0, 3),
    );
    const body: ProjectBody = {
      title: localized(text, withUk.has("title")),
      summary: localized(richText, withUk.has("summary")),
      role: localized(richText, withUk.has("role")),
      keyOutcomes: localized(richText, withUk.has("keyOutcomes")),
    };
    if (random() < 0.7) {
      const names = new Map<string, string>();
      for (let i = int(0, 6); i > 0; i -= 1) {
        const name = `${pick(WORDS)} ${int(0, 99)}`;
        names.set(name.toLowerCase(), name);
      }
      body.technologies = [...names.values()];
    }
    if (random() < 0.6) {
      const start = { year: int(1900, 2099), month: int(1, 12) };
      body.period =
        random() < 0.5
          ? { start }
          : {
              start,
              end: { year: int(start.year + 1, 2100), month: int(1, 12) },
            };
    }
    const governance: ProjectGovernance =
      random() < 0.4
        ? { evidenceLabel: "commercial", ndaSensitive: true }
        : pick<ProjectGovernance>([
            { evidenceLabel: "personal" },
            { evidenceLabel: "personal", ndaSensitive: false },
            { evidenceLabel: "personal", ndaSensitive: true },
          ]);
    const slug = pick(["p", `project-${index}`, "a1-b2-c3"]);
    return { save: { body, governance }, slug };
  }

  it(`${CASES} cases: Working Copy model equals revision model, allowlist-only keys`, () => {
    const random = mulberry32(SEED);
    for (let index = 0; index < CASES; index += 1) {
      const { save, slug } = generate(random, index);
      const available = projectAvailableLocales(save.body);
      const fromWorkingCopy = expectModel(
        buildProjectRenderModelFromWorkingCopy(wc(save, slug)),
      );
      const fromRevision = expectModel(
        buildProjectRenderModelFromRevision(
          revision(save, [...available], slug),
        ),
      );
      expect(fromRevision).toEqual(fromWorkingCopy);
      expectAllowlistOnly(fromWorkingCopy);
      expectExactKeys(fromWorkingCopy);
      expect(fromWorkingCopy.availableLocales).toEqual(available);
      expect(fromWorkingCopy.technologies).toEqual(
        save.body.technologies ?? [],
      );
      for (const locale of LOCALES) {
        const page = fromWorkingCopy.locales[locale];
        const from = available.includes(locale) ? locale : "en";
        expect(page.lang).toBe(from);
        expect(page.fallback).toBe(from !== locale);
        expect(page.title).toBe(save.body.title?.[from]);
        expect(page.summary).toEqual(save.body.summary?.[from]);
      }
    }
  });

  it("covers every availability and governance shape", () => {
    const random = mulberry32(SEED);
    const shapes = new Set<string>();
    for (let index = 0; index < CASES; index += 1) {
      const { save } = generate(random, index);
      shapes.add(
        `${projectAvailableLocales(save.body).join("+")}|${save.governance.evidenceLabel}`,
      );
    }
    expect(shapes).toEqual(
      new Set([
        "en|personal",
        "en|commercial",
        "en+uk|personal",
        "en+uk|commercial",
      ]),
    );
  });
});

// Keep the field classification honest: every public field the builder maps
// is `public` in the contracts, and the one Owner-only field is not mapped.
describe("field classification", () => {
  it("maps only public Project fields", () => {
    const publicFields = Object.entries(PROJECT_FIELDS)
      .filter(([, field]) => field.exposure === "public")
      .map(([name]) => name)
      // The case-study fields live under `caseStudy` (story 14.2).
      .filter((name) => name === "adrs" || !CASE_STUDY_FIELDS.has(name))
      .sort();
    expect(publicFields).toEqual([
      "adrs",
      "evidenceLabel",
      "keyOutcomes",
      "period",
      "role",
      "summary",
      "technologies",
      "title",
    ]);
    for (const name of publicFields) expect(ALLOWED_KEYS).toContain(name);
    expect(ALLOWED_KEYS).not.toContain("ndaSensitive");
  });
});
