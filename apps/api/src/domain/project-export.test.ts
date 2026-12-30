// The export fold (story 9.6, criteria 5 and 7–10): every failure reason,
// both NDA directions, the slug order, the empty live set, the safe-integer
// and version bounds, and that a failure never carries content; the live
// Profile of export v2 (story 13.1); the featured Projects of v5 (story 14.3).
import {
  EXPORT_SCHEMA_VERSION,
  exportSchema,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  buildProjectExport,
  EXPORT_FAILURE_REASONS,
  type ExportFailure,
  type LiveProfileRow,
  type LiveProjectRow,
  type ProjectExportResult,
} from "./project-export.js";
import { buildProjectRenderModelFromRevision } from "./project-render-model.js";

// The real builder, spied on, so one test can make it refuse with
// `invalid_model`, which no stored row can produce.
vi.mock("./project-render-model.js", { spy: true });

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const SENTINEL = "export-fold-sentinel";

function doc(text: string): RichText {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

function content(title: string): ProjectSave {
  return {
    body: {
      title: { en: title },
      summary: { en: doc(`${title} summary`) },
      role: { en: doc(`${title} role`) },
      keyOutcomes: { en: doc(`${title} outcomes`) },
      technologies: ["TypeScript"],
    },
    governance: { evidenceLabel: "personal" },
  };
}

let nextId = 0;

/** A well-formed live row, as pg returns it. */
function row(
  slug: string,
  overrides: Partial<LiveProjectRow> = {},
): LiveProjectRow {
  nextId += 1;
  const { body, governance } = content(`Project ${slug}`);
  return {
    itemId: String(nextId),
    liveContentVersion: "1",
    revisionId: String(100 + nextId),
    schemaVersion: 1,
    body,
    governance,
    slug,
    availableLocales: ["en"],
    ndaEffectiveSensitive: false,
    firstPublishedAt: null,
    adrNumbers: {},
    media: [],
    ...overrides,
  };
}

type Month = { year: number; month: number };

/** A live row whose body carries a period (story 13.2, the Work order). */
function periodRow(
  slug: string,
  start: Month,
  end?: Month,
  overrides: Partial<LiveProjectRow> = {},
): LiveProjectRow {
  const base = row(slug, overrides);
  return {
    ...base,
    body: {
      ...(base.body as object),
      period: end === undefined ? { start } : { start, end },
    },
  };
}

/** The live Profile, well formed, as pg returns it (story 13.1). */
function profileRow(overrides: Partial<LiveProfileRow> = {}): LiveProfileRow {
  return {
    itemId: "900",
    liveContentVersion: "1",
    revisionId: "901",
    schemaVersion: 1,
    body: {
      name: { en: "Synthetic Owner" },
      professionalTitle: { en: "Synthetic Engineer" },
      introduction: { en: ["One paragraph."] },
      email: "owner@example.org",
    },
    governance: {},
    slug: "profile",
    availableLocales: ["en"],
    ndaEffectiveSensitive: false,
    media: [],
    cv: null,
    ...overrides,
  };
}

function fold(
  rows: readonly LiveProjectRow[],
  contentVersion = "5",
  commit = COMMIT,
  profile: LiveProfileRow | null = profileRow(),
): ProjectExportResult {
  return buildProjectExport({ contentVersion, commit, profile, rows });
}

function expectFailure(
  result: ProjectExportResult,
  failure: ExportFailure,
): void {
  expect(result).toEqual({ ok: false, failure });
  // Nothing beyond the reason and the ids, and never content.
  const text = JSON.stringify(result);
  expect(text).not.toContain(SENTINEL);
  expect(Object.keys((result as { failure: object }).failure).sort()).toEqual(
    Object.keys(failure).sort(),
  );
}

describe("a well-formed live set", () => {
  it("builds the envelope with every model equal to the builder's output", () => {
    const rows = [row("beta"), row("alpha", { liveContentVersion: "5" })];
    const result = fold(rows);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(exportSchema.safeParse(result.export).success).toBe(true);
    expect(result.export.exportSchemaVersion).toBe(EXPORT_SCHEMA_VERSION);
    expect(result.export.contentVersion).toBe(5);
    expect(result.export.commit).toBe(COMMIT);
    const expected = [rows[1], rows[0]].map((source) => {
      const built = buildProjectRenderModelFromRevision(source);
      if (!built.ok) throw new Error("fixture refused");
      return built.model;
    });
    expect(result.export.projects).toEqual(expected);
    // No Owner-only field: the model carries no NDA flag or governance.
    expect(JSON.stringify(result.export)).not.toMatch(
      /ndaSensitive|governance|nda_effective/,
    );
  });

  it("orders Projects without a period or a first-publish date by slug in code-point order", () => {
    const slugs = ["b", "a-2", "a", "z9", "a10", "0-start", "a1"];
    const result = fold(slugs.map((slug) => row(slug)));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.export.projects.map((project) => project.slug)).toEqual([
      "0-start",
      "a",
      "a-2",
      "a1",
      "a10",
      "b",
      "z9",
    ]);
  });

  describe("the Work order (story 13.2, 5.4 Owner Decision 3)", () => {
    const slugsOf = (result: ProjectExportResult) =>
      result.ok ? result.export.projects.map((p) => p.slug) : [];
    const at = (iso: string) => new Date(iso);

    it("puts Projects with a period before Projects without one", () => {
      const result = fold([
        row("a-undated", { firstPublishedAt: at("2026-12-01T00:00:00Z") }),
        periodRow(
          "z-dated",
          { year: 2001, month: 1 },
          { year: 2001, month: 2 },
        ),
      ]);
      expect(slugsOf(result)).toEqual(["z-dated", "a-undated"]);
    });

    it("puts ongoing Projects first, newest start first among them", () => {
      const result = fold([
        periodRow(
          "ended-late",
          { year: 2020, month: 1 },
          { year: 2030, month: 1 },
        ),
        periodRow("ongoing-old", { year: 2019, month: 5 }),
        periodRow("ongoing-new", { year: 2024, month: 3 }),
      ]);
      expect(slugsOf(result)).toEqual([
        "ongoing-new",
        "ongoing-old",
        "ended-late",
      ]);
    });

    it("orders ended Projects by the latest end month, then the latest start month", () => {
      const result = fold([
        periodRow(
          "end-2023-03",
          { year: 2021, month: 1 },
          { year: 2023, month: 3 },
        ),
        periodRow(
          "end-2024-01",
          { year: 2018, month: 1 },
          { year: 2024, month: 1 },
        ),
        periodRow(
          "end-2023-11",
          { year: 2022, month: 6 },
          { year: 2023, month: 11 },
        ),
        // The same end month: the later start comes first.
        periodRow(
          "same-end-late-start",
          { year: 2023, month: 2 },
          { year: 2023, month: 3 },
        ),
      ]);
      expect(slugsOf(result)).toEqual([
        "end-2024-01",
        "end-2023-11",
        "same-end-late-start",
        "end-2023-03",
      ]);
    });

    it("orders Projects without a period by first publish, newest first, an unknown date last", () => {
      const result = fold([
        row("old", { firstPublishedAt: at("2025-01-10T08:00:00Z") }),
        row("unknown", { firstPublishedAt: null }),
        row("new", { firstPublishedAt: at("2026-06-01T08:00:00Z") }),
      ]);
      expect(slugsOf(result)).toEqual(["new", "old", "unknown"]);
    });

    it("breaks ties by slug: equal periods, equal first-publish dates", () => {
      const period = [
        { year: 2022, month: 4 },
        { year: 2023, month: 9 },
      ] as const;
      const same = at("2026-01-01T00:00:00Z");
      const result = fold([
        periodRow("b-equal", ...period),
        row("y-undated", { firstPublishedAt: same }),
        periodRow("a-equal", ...period),
        row("x-undated", { firstPublishedAt: same }),
        periodRow("c-ongoing", { year: 2022, month: 4 }),
        periodRow("b-ongoing", { year: 2022, month: 4 }),
      ]);
      expect(slugsOf(result)).toEqual([
        "b-ongoing",
        "c-ongoing",
        "a-equal",
        "b-equal",
        "x-undated",
        "y-undated",
      ]);
    });

    it("never exports the first-publish date", () => {
      const result = fold([
        row("a", { firstPublishedAt: at("2026-03-04T05:06:07.000Z") }),
      ]);
      expect(result.ok).toBe(true);
      const text = JSON.stringify(result);
      expect(text).not.toMatch(/firstPublished|2026-03-04/);
    });
  });

  it("is deterministic: the same rows in any order give byte-identical envelopes", () => {
    const rows = ["c", "a", "b"].map((slug) => row(slug));
    const first = JSON.stringify(fold(rows));
    expect(JSON.stringify(fold([...rows].reverse()))).toBe(first);
    expect(JSON.stringify(fold(rows))).toBe(first);
  });

  it("an empty live set is 200-shaped with the current version", () => {
    expect(fold([], "7")).toEqual({
      ok: true,
      export: {
        exportSchemaVersion: EXPORT_SCHEMA_VERSION,
        contentVersion: 7,
        commit: COMMIT,
        profile: expect.objectContaining({ kind: "profile" }),
        projects: [],
        featured: [],
      },
    });
    // The live Profile is at version 1 or later (story 13.1).
    expect(fold([], "1").ok).toBe(true);
  });

  it("accepts the largest safe contentVersion", () => {
    const max = String(Number.MAX_SAFE_INTEGER);
    const result = fold([row("a", { liveContentVersion: max })], max);
    expect(result.ok && result.export.contentVersion).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });
});

describe("failures (criterion 10)", () => {
  it("a missing site_state row is site_state_missing, never an empty site", () => {
    for (const rows of [[], [row("a")]]) {
      expectFailure(
        buildProjectExport({
          contentVersion: undefined,
          commit: COMMIT,
          profile: profileRow(),
          rows,
        }),
        { reason: "site_state_missing" },
      );
    }
  });

  it.each([
    String(Number.MAX_SAFE_INTEGER + 1),
    "9223372036854775807",
    "-1",
    "1.5",
    "01",
    "",
    "abc",
  ])("contentVersion %j is version_out_of_range", (version) => {
    expectFailure(fold([], version), { reason: "version_out_of_range" });
  });

  it("a live pointer without its revision is live_revision_missing", () => {
    const missing = row("b", {
      revisionId: null,
      schemaVersion: null,
      body: null,
      governance: null,
      slug: null,
      availableLocales: null,
      ndaEffectiveSensitive: null,
    });
    expectFailure(fold([row("a"), missing]), {
      reason: "live_revision_missing",
      itemId: missing.itemId,
    });
  });

  describe("NDA defence in depth (criterion 7)", () => {
    it("the stored snapshot true alone fails, though the governance is Personal", () => {
      const sensitive = row("a", { ndaEffectiveSensitive: true });
      expectFailure(fold([sensitive]), {
        reason: "nda_snapshot_sensitive",
        itemId: sensitive.itemId,
        revisionId: sensitive.revisionId as string,
      });
    });

    it.each([null, undefined, "false", 0, 1, "true"])(
      "a stored snapshot of %j is not strictly false and fails",
      (value) => {
        const odd = row("a", { ndaEffectiveSensitive: value });
        expect(fold([odd])).toMatchObject({
          ok: false,
          failure: { reason: "nda_snapshot_sensitive" },
        });
      },
    );

    it.each([
      ["the NDA flag set", { evidenceLabel: "personal", ndaSensitive: true }],
      ["a Commercial label", { evidenceLabel: "commercial" }],
      ["no label", {}],
      ["a non-boolean flag", { evidenceLabel: "personal", ndaSensitive: "no" }],
      ["JSON null", null],
      ["a string", "personal"],
    ])(
      "the stored snapshot false but governance with %s fails",
      (_name, governance) => {
        const sensitive = row("a", { governance });
        expectFailure(fold([sensitive]), {
          reason: "nda_effective_sensitive",
          itemId: sensitive.itemId,
          revisionId: sensitive.revisionId as string,
        });
      },
    );

    it("an approval of exactly this revision lets it through, and nothing of it is exported (story 16.1)", () => {
      const governance = { evidenceLabel: "commercial", ndaSensitive: true };
      const approved = row("a", {
        governance,
        ndaEffectiveSensitive: true,
        approvedChecklistVersion: 1,
      });
      const result = fold([approved]);
      expect(result.ok).toBe(true);
      expect(JSON.stringify(result)).not.toMatch(/nda|checklist|confirm/i);
    });

    it.each([
      ["none", undefined],
      ["an unknown checklist version", 2],
    ])(
      "a sensitive revision whose approval is %s fails",
      (_name, approvedChecklistVersion) => {
        const refused = row("a", {
          governance: { evidenceLabel: "commercial", ndaSensitive: true },
          ndaEffectiveSensitive: true,
          approvedChecklistVersion,
        });
        expectFailure(fold([refused]), {
          reason: "nda_snapshot_sensitive",
          itemId: refused.itemId,
          revisionId: refused.revisionId as string,
        });
      },
    );

    it("runs before the builder: a sensitive and malformed revision is an NDA failure", () => {
      const both = row("a", {
        governance: { evidenceLabel: "commercial", employer: SENTINEL },
        body: { title: { en: SENTINEL }, unknown: SENTINEL },
      });
      expectFailure(fold([both]), {
        reason: "nda_effective_sensitive",
        itemId: both.itemId,
        revisionId: both.revisionId as string,
      });
    });
  });

  describe("builder refusals carry the builder's reason only (criterion 8)", () => {
    const valid = content("Valid");
    it.each([
      ["unsupported_schema_version", { schemaVersion: 2 }],
      ["unsupported_schema_version", { schemaVersion: "1" }],
      [
        "invalid_source",
        { body: { ...valid.body, [`unknown-${SENTINEL}`]: SENTINEL } },
      ],
      [
        "invalid_source",
        { governance: { evidenceLabel: "personal", employer: SENTINEL } },
      ],
      ["invalid_source", { slug: `Bad Slug ${SENTINEL}` }],
      ["invalid_source", { availableLocales: ["uk", "en"] }],
      ["invalid_source", { availableLocales: "en" }],
      ["not_publishable", { body: { title: { en: SENTINEL } } }],
      ["inconsistent_availability", { availableLocales: ["en", "uk"] }],
    ] as const)("%s", (reason, overrides) => {
      const bad = row("a", overrides as Partial<LiveProjectRow>);
      expectFailure(fold([row("b"), bad]), {
        reason,
        itemId: bad.itemId,
        revisionId: bad.revisionId as string,
      });
    });
  });

  it.each([
    ["zero", "0"],
    ["above contentVersion", "6"],
    ["null", null],
    ["not a decimal", "x"],
    ["negative", "-1"],
  ])("live_content_version %s is version_out_of_range", (_name, live) => {
    const bad = row("a", { liveContentVersion: live });
    expectFailure(fold([bad], "5"), {
      reason: "version_out_of_range",
      itemId: bad.itemId,
      revisionId: bad.revisionId as string,
    });
  });

  it("a builder refusal with invalid_model fails with that reason and the ids only", () => {
    const bad = row("a");
    vi.mocked(buildProjectRenderModelFromRevision).mockReturnValueOnce({
      ok: false,
      reason: "invalid_model",
      issues: [{ path: ["locales", SENTINEL], code: "custom" }],
    });
    expectFailure(fold([bad]), {
      reason: "invalid_model",
      itemId: bad.itemId,
      revisionId: bad.revisionId as string,
    });
  });

  it("compares versions as BigInt: a live version beyond the safe range fails", () => {
    const max = String(Number.MAX_SAFE_INTEGER);
    const bad = row("a", { liveContentVersion: "9007199254740993" });
    expectFailure(fold([bad], max), {
      reason: "version_out_of_range",
      itemId: bad.itemId,
      revisionId: bad.revisionId as string,
    });
  });

  it("a duplicate slug is duplicate_slug, naming the later item", () => {
    const first = row("same");
    const second = row("same");
    expectFailure(fold([first, row("other"), second]), {
      reason: "duplicate_slug",
      itemId: second.itemId,
      revisionId: second.revisionId as string,
    });
  });

  it("an envelope exportSchema refuses is invalid_envelope, with no Zod text", () => {
    expectFailure(fold([row("a")], "5", `not-a-commit-${SENTINEL}`), {
      reason: "invalid_envelope",
    });
    expectFailure(fold([], "5", COMMIT.toUpperCase()), {
      reason: "invalid_envelope",
    });
  });

  it("the first failing row in the given order is reported", () => {
    const a = row("a", { ndaEffectiveSensitive: true });
    const b = row("b", { schemaVersion: 9 });
    expect(fold([a, b])).toMatchObject({
      failure: { reason: "nda_snapshot_sensitive", itemId: a.itemId },
    });
    expect(fold([b, a])).toMatchObject({
      failure: { reason: "unsupported_schema_version", itemId: b.itemId },
    });
  });

  it("every reason is on the closed list", () => {
    expect(EXPORT_FAILURE_REASONS).toEqual([
      "site_state_missing",
      "profile_missing",
      "live_revision_missing",
      "nda_snapshot_sensitive",
      "nda_effective_sensitive",
      "unsupported_schema_version",
      "invalid_source",
      "not_publishable",
      "inconsistent_availability",
      "invalid_model",
      "version_out_of_range",
      "duplicate_slug",
      "featured_project_missing",
      "invalid_envelope",
    ]);
  });
});

/** A synthetic Anonymized entry; its name is a sentinel (story 13.3). */
const SENTINEL_ENTRY = {
  id: "0b5e8a52-7c1d-4f3e-9a1b-2c3d4e5f6a7b",
  roleTitle: { en: "Synthetic Engineer" },
  period: { start: { year: 2020, month: 1 }, end: { year: 2022, month: 3 } },
  summary: {
    en: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Built." }] },
      ],
    },
  },
  employerDisclosure: "anonymized",
  employerName: "Quillfeather Analytics",
  employerDescriptor: { en: "A synthetic analytics company" },
};

describe("the live Profile (story 13.1, export v2; 13.3, v3)", () => {
  it("carries the builder's Profile model, with the contact text derived", () => {
    const result = fold([row("a")]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.export.exportSchemaVersion).toBe(7);
    expect(result.export.profile).toEqual({
      kind: "profile",
      availableLocales: ["en"],
      contact: {
        email: { href: "mailto:owner@example.org", text: "owner@example.org" },
      },
      locales: {
        en: {
          lang: "en",
          fallback: false,
          name: "Synthetic Owner",
          professionalTitle: "Synthetic Engineer",
          introduction: ["One paragraph."],
          experience: [],
          skills: [],
          education: [],
        },
        uk: {
          lang: "en",
          fallback: true,
          name: "Synthetic Owner",
          professionalTitle: "Synthetic Engineer",
          introduction: ["One paragraph."],
          experience: [],
          skills: [],
          education: [],
        },
      },
    });
  });

  it("builds with no live Project", () => {
    expect(fold([]).ok).toBe(true);
  });

  it("a missing Profile fails closed as profile_missing", () => {
    expectFailure(fold([row("a")], "5", COMMIT, null), {
      reason: "profile_missing",
    });
  });

  it.each<[string, Partial<LiveProfileRow>, ExportFailure["reason"]]>([
    [
      "a live pointer without its revision",
      { revisionId: null },
      "live_revision_missing",
    ],
    [
      "an NDA snapshot that is not false",
      { ndaEffectiveSensitive: true },
      "nda_snapshot_sensitive",
    ],
    [
      "a null NDA snapshot",
      { ndaEffectiveSensitive: null },
      "nda_snapshot_sensitive",
    ],
    [
      "governance with any key",
      { governance: { ndaSensitive: false } },
      "nda_effective_sensitive",
    ],
    ["JSON null governance", { governance: null }, "nda_effective_sensitive"],
    [
      "a flagged Experience entry (story 13.3)",
      {
        body: {
          ...(profileRow().body as object),
          experience: [SENTINEL_ENTRY],
        },
        governance: {
          experience: { [SENTINEL_ENTRY.id]: { ndaSensitive: true } },
        },
      },
      "nda_effective_sensitive",
    ],
    [
      "an Experience entry without its flag",
      {
        body: {
          ...(profileRow().body as object),
          experience: [SENTINEL_ENTRY],
        },
        governance: {},
      },
      "nda_effective_sensitive",
    ],
    [
      "a flag without an entry",
      {
        governance: {
          experience: { [SENTINEL_ENTRY.id]: { ndaSensitive: false } },
        },
      },
      "nda_effective_sensitive",
    ],
    ["array governance", { governance: [] }, "nda_effective_sensitive"],
    ["another slug", { slug: "maksym" }, "invalid_source"],
    [
      "an unknown schema version",
      { schemaVersion: 2 },
      "unsupported_schema_version",
    ],
    [
      "an unknown body key",
      { body: { ...(profileRow().body as object), readout: [] } },
      "invalid_source",
    ],
    [
      "a body missing its English name",
      {
        body: { professionalTitle: { en: "T" }, introduction: { en: ["P."] } },
      },
      "not_publishable",
    ],
    [
      "a non-canonical availability",
      { availableLocales: ["uk", "en"] },
      "invalid_source",
    ],
    [
      "an availability the body does not have",
      { availableLocales: ["en", "uk"] },
      "inconsistent_availability",
    ],
    [
      "a live version above the content version",
      { liveContentVersion: "6" },
      "version_out_of_range",
    ],
    [
      "a live version of 0",
      { liveContentVersion: "0" },
      "version_out_of_range",
    ],
  ])(
    "%s fails the whole export with the Profile's ids only",
    (_name, overrides, reason) => {
      const result = fold([row("a")], "5", COMMIT, profileRow(overrides));
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.failure.reason).toBe(reason);
      expect(result.failure.itemId).toBe("900");
      // A failure never carries content.
      expect(JSON.stringify(result)).not.toContain("Synthetic");
    },
  );

  it("exports an Anonymized entry as its descriptor, never its name or id (13.3)", () => {
    const result = fold(
      [row("a")],
      "5",
      COMMIT,
      profileRow({
        body: {
          ...(profileRow().body as object),
          experience: [SENTINEL_ENTRY],
        },
        governance: {
          experience: { [SENTINEL_ENTRY.id]: { ndaSensitive: false } },
        },
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.export.profile.locales.en.experience).toEqual([
      {
        roleTitle: "Synthetic Engineer",
        employer: "A synthetic analytics company",
        period: SENTINEL_ENTRY.period,
        summary: SENTINEL_ENTRY.summary.en,
      },
    ]);
    const text = JSON.stringify(result);
    for (const value of [
      "Quillfeather",
      SENTINEL_ENTRY.id,
      "employerName",
      "employerDisclosure",
      "ndaSensitive",
    ]) {
      expect(text).not.toContain(value);
    }
  });

  it("checks the Profile before the Projects", () => {
    const sensitiveProject = row("a", { ndaEffectiveSensitive: true });
    expect(
      fold([sensitiveProject], "5", COMMIT, profileRow({ slug: "x" })),
    ).toMatchObject({ failure: { reason: "invalid_source", itemId: "900" } });
  });
});

describe("the featured Projects (story 14.3, export v5)", () => {
  /** The live Profile featuring these items, in this order. */
  const featuring = (...ids: string[]) =>
    profileRow({
      body: { ...(profileRow().body as object), featuredProjects: ids },
    });

  it("are the live Projects' slugs in the Owner's order, which is not the Work order; ids never leave", () => {
    const rows = [
      row("a", { itemId: "7000001" }),
      row("b", { itemId: "7000002" }),
      row("c", { itemId: "7000003" }),
    ];
    const result = fold(
      rows,
      "5",
      COMMIT,
      featuring("7000003", "7000001", "7000002"),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.export.featured).toEqual(["c", "a", "b"]);
    expect(result.export.projects.map(({ slug }) => slug)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(JSON.stringify(result.export)).not.toMatch(
      /700000|featuredProjects/,
    );
  });

  it("are empty when the Profile features none", () => {
    const result = fold([row("a")]);
    expect(result.ok && result.export.featured).toEqual([]);
  });

  it("a dangling reference fails the whole export, naming ids only", () => {
    const live = row("a");
    expectFailure(fold([live], "5", COMMIT, featuring(live.itemId, "424242")), {
      reason: "featured_project_missing",
      itemId: "900",
      revisionId: "901",
      targetItemId: "424242",
    });
  });
});

describe("the images (story 15.2, export v6)", () => {
  const SHOWN = "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00";
  const HIDDEN = "1c8e2b41-7d2e-4a6f-8b25-6e3d9f8a2b11";
  const ref = (assetId: string, sha: string) => ({
    assetId,
    sha256: sha.repeat(64),
    width: 400,
    height: 300,
    variantWidths: [320, 400],
  });
  const refs = [ref(SHOWN, "a"), ref(HIDDEN, "b")];
  const withImage = (assetId: string) => ({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Synthetic" }] },
      {
        type: "image",
        attrs: {
          assetId,
          alt: "A synthetic diagram",
          decorative: false,
          illustrative: false,
        },
      },
    ],
  });
  // Without a Ukrainian title the Ukrainian page is the English one.
  const placing = (media: unknown) => {
    const base = row("with-image");
    return {
      ...base,
      media,
      body: {
        ...(base.body as object),
        summary: { en: withImage(SHOWN), uk: withImage(HIDDEN) },
      },
    };
  };

  it("lists what the pages show, not what hidden Ukrainian text places", () => {
    const result = fold([placing(refs)]);
    if (!result.ok) throw new Error(result.failure.reason);
    expect(result.export.projects[0]!.media).toEqual([refs[0]]);
    expect(JSON.stringify(result.export)).not.toContain(HIDDEN);
  });

  it("fails as a whole when a placed image has no asset in the snapshot", () => {
    for (const media of [[], [refs[1]], null]) {
      const live = placing(media);
      expectFailure(fold([live]), {
        reason: "invalid_model",
        itemId: live.itemId,
        revisionId: live.revisionId!,
      });
    }
  });
});
