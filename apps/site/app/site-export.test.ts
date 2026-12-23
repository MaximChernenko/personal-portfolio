// Story 6.1 I/O matrix: the export loader accepts the committed fixture and
// rejects every invalid or unreadable input with one error that names the
// file (or the variable) and each issue path. The real-build failure paths
// are in apps/site/build-tests/.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { type Export, PROJECT_LIMITS } from "@portfolio/contracts";
import { featuredModels, readSiteExport, siteExportFile } from "./site-export";

const FIXTURE = path.join(__dirname, "../fixtures/site-export.json");
const dir = mkdtempSync(path.join(tmpdir(), "site-export-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function fixture(): Export {
  return JSON.parse(readFileSync(FIXTURE, "utf8")) as Export;
}

let count = 0;
function write(content: string): string {
  const file = path.join(dir, `export-${++count}.json`);
  writeFileSync(file, content);
  return file;
}

/** Writes the fixture after `change` and returns the loader's error message. */
function errorFor(change: (data: Record<string, unknown>) => void): string {
  const data = fixture() as unknown as Record<string, unknown>;
  change(data);
  const file = write(JSON.stringify(data));
  try {
    readSiteExport(file);
  } catch (error) {
    const message = (error as Error).message;
    expect(message).toContain(file);
    return message;
  }
  throw new Error("expected the export to be rejected");
}

function project(data: Record<string, unknown>): Record<string, unknown> {
  return (data.projects as Record<string, unknown>[])[0];
}

describe("readSiteExport", () => {
  it("returns the committed fixture, validated", () => {
    const data = readSiteExport(FIXTURE);
    expect(data.exportSchemaVersion).toBe(6);
    // The live Profile (story 13.1): today's identity, in both Locales.
    expect(data.profile.availableLocales).toEqual(["en", "uk"]);
    expect(data.profile.locales.en.name).toBe("Maksym Chernenko");
    // Story 13.3: synthetic sections, a Named and an Anonymized entry.
    expect(
      data.profile.locales.en.experience.map((entry) => entry.employer),
    ).toEqual(["Fixture Synthetic Works", "A fixture analytics company"]);
    expect(data.profile.locales.uk.skills).toHaveLength(1);
    expect(data.profile.locales.uk.education).toHaveLength(1);
    expect(data.projects.map((p) => p.slug)).toEqual([
      "fixture-tracer-project",
      "fixture-bilingual-project",
      "fixture-complete-project",
      "fixture-case-study",
    ]);
    // Story 14.3: the Owner's order, with a case study and an English-only one.
    expect(data.featured).toEqual([
      "fixture-case-study",
      "fixture-bilingual-project",
      "fixture-tracer-project",
    ]);
    const [tracer, bilingual, complete] = data.projects;
    for (const project of [tracer, complete]) {
      expect(project.availableLocales).toEqual(["en"]);
      expect(project.locales.uk).toMatchObject({ lang: "en", fallback: true });
      expect(project.technologies.length).toBeGreaterThan(0);
    }
    expect(tracer.period?.end).toBeUndefined();
    // Story 6.5: every field filled, an end-dated period, a title at the limit.
    expect(complete.period?.end).toBeDefined();
    expect([...complete.locales.en.title]).toHaveLength(
      PROJECT_LIMITS.titleMaxLength,
    );
    // Story 6.6: real Ukrainian content, with the letters and signs the
    // Ukrainian fonts and line breaking must handle.
    expect(bilingual.availableLocales).toEqual(["en", "uk"]);
    expect(bilingual.locales.uk).toMatchObject({ lang: "uk", fallback: false });
    const ukText = JSON.stringify(bilingual.locales.uk);
    for (const sign of ["ґ", "є", "і", "ї", "ʼ", "₴"]) {
      expect(ukText).toContain(sign);
    }
    expect(ukText).toMatch(/[а-яґєії]{30,}/);
  });

  it("resolves the featured slugs to their models, in their order", () => {
    const data = readSiteExport(FIXTURE);
    expect(featuredModels(data).map(({ slug }) => slug)).toEqual(data.featured);
    expect(featuredModels({ ...data, featured: [] })).toEqual([]);
  });

  it("keeps an empty paragraph (rendering skips it)", () => {
    const { summary } = readSiteExport(FIXTURE).projects[0].locales.en;
    expect(summary.content).toContainEqual({ type: "paragraph" });
    expect(summary.content.filter((p) => "content" in p).length).toBe(2);
  });

  it("rejects another export schema version and names the key", () => {
    // A v1 export (an API from before story 13.1) is refused before upload.
    const message = errorFor((data) => {
      data.exportSchemaVersion = 1;
    });
    expect(message).toMatch(/^ {2}exportSchemaVersion: /m);
  });

  it("rejects an export without the Profile and names the key (story 13.1)", () => {
    const message = errorFor((data) => {
      delete data.profile;
    });
    expect(message).toMatch(/^ {2}profile: /m);
  });

  it.each([
    [
      "a featured Project that is not in the export",
      (data: Record<string, unknown>) => {
        data.featured = ["fixture-case-study", "gone"];
      },
      /^ {2}featured\.1: .*"gone"/m,
    ],
    [
      "a smuggled ndaSensitive",
      (data: Record<string, unknown>) => {
        project(data).ndaSensitive = true;
      },
      /^ {2}projects\.0: .*ndaSensitive/m,
    ],
    [
      "a blank title",
      (data: Record<string, unknown>) => {
        const locales = project(data).locales as Record<
          string,
          { title: string }
        >;
        locales.en.title = "   ";
      },
      /^ {2}projects\.0\.locales\.en\.title: /m,
    ],
    [
      "a bad slug",
      (data: Record<string, unknown>) => {
        project(data).slug = "Not A Slug";
      },
      /^ {2}projects\.0\.slug: /m,
    ],
    [
      "an unordered period",
      (data: Record<string, unknown>) => {
        project(data).period = {
          start: { year: 2026, month: 5 },
          end: { year: 2026, month: 4 },
        };
      },
      /^ {2}projects\.0\.period: /m,
    ],
  ])("rejects %s and names the issue path", (_, change, expected) => {
    expect(errorFor(change)).toMatch(expected);
  });

  it("names a missing file", () => {
    const file = path.join(dir, "missing.json");
    expect(() => readSiteExport(file)).toThrow(
      `Cannot read the site export ${file}`,
    );
  });

  it("names a file that is not JSON", () => {
    const file = write("{ not json");
    expect(() => readSiteExport(file)).toThrow(
      `The site export ${file} is not valid JSON`,
    );
  });
});

describe("siteExportFile", () => {
  it.each([{}, { SITE_EXPORT_FILE: "" }])(
    "fails and names the variable when it is unset (%j)",
    (env) => {
      expect(() => siteExportFile(env, dir)).toThrow(
        /^SITE_EXPORT_FILE is not set/,
      );
    },
  );

  it("resolves the file against the app directory", () => {
    expect(
      siteExportFile({ SITE_EXPORT_FILE: "fixtures/site-export.json" }, dir),
    ).toBe(path.join(dir, "fixtures/site-export.json"));
  });
});
