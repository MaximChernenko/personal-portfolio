// Story 6.1 criterion 2 against the real build: `build:export` with an invalid
// export fails, names the problem and leaves no `out/`, so no stale earlier
// export can be published. Runs under `pnpm test:build` only (it deletes
// apps/site/out); `pnpm build` re-creates the export afterwards.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { LOCALES, PAGE_DATA_FILES } from "@portfolio/contracts";
import { afterAll, describe, expect, it } from "vitest";

const SITE_DIR = path.resolve(__dirname, "..");
const OUT_DIR = path.join(SITE_DIR, "out");
const FIXTURE = path.join(SITE_DIR, "fixtures/site-export.json");
const RELEASE_TOOLS = path.resolve(SITE_DIR, "../../tooling/site-release");

const dir = mkdtempSync(path.join(tmpdir(), "site-build-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** The fixture's images, laid out as deploy-site downloads them (15.2). */
const MEDIA = path.join(SITE_DIR, "fixtures/media");

/** The build settings of staging, and of production once it is indexable. */
const STAGING = {
  SITE_ORIGIN: "https://portfolio-site.pages.dev",
  SITE_INDEXABLE: "",
};
const INDEXABLE = {
  SITE_ORIGIN: "https://site.example.test",
  SITE_INDEXABLE: "true",
};

/** Runs `build:export` on a changed copy of the fixture. */
function buildWith(
  name: string,
  change: (data: Record<string, unknown>) => void,
  mediaDir = MEDIA,
  settings: { SITE_ORIGIN: string; SITE_INDEXABLE: string } = STAGING,
) {
  const data = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<
    string,
    unknown
  >;
  change(data);
  const file = path.join(dir, `${name}.json`);
  writeFileSync(file, JSON.stringify(data));

  // A stand-in for an earlier successful export.
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(path.join(OUT_DIR, "index.html"), "<!doctype html>");
  mkdirSync(path.join(OUT_DIR, "media"), { recursive: true });
  writeFileSync(path.join(OUT_DIR, "media", "earlier.webp"), "earlier");

  const result = spawnSync("pnpm", ["run", "build:export"], {
    cwd: SITE_DIR,
    // `next build` gets the production setting the real script gets, not
    // Vitest's `test`.
    env: {
      ...process.env,
      ...settings,
      NODE_ENV: "production",
      SITE_EXPORT_FILE: file,
      SITE_MEDIA_DIR: mediaDir,
    },
    encoding: "utf8",
    // spawnSync blocks the worker, so testTimeout cannot end a hung build.
    timeout: 240_000,
  });
  return {
    status: result.status,
    output: `${result.stdout}\n${result.stderr}`,
    file,
  };
}

/** Prepares `environment`'s release of the build and runs its Verify gates. */
function releaseAndVerify(exportFile: string, environment: string) {
  const dest = mkdtempSync(path.join(dir, "release-"));
  rmSync(dest, { recursive: true });
  const tool = (script: string, args: string[]) => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [path.join(RELEASE_TOOLS, script), ...args, "--show-paths"],
      {
        encoding: "utf8",
        env: { ...process.env, SITE_SCAN_DENYLIST: "Quillfeather Analytics" },
      },
    );
    return { status, output: `${stdout}\n${stderr}` };
  };
  const release = tool("release.mjs", [
    ...["--out", OUT_DIR, "--export", exportFile, "--dest", dest],
    ...["--commit", "a".repeat(40), "--environment", environment],
  ]);
  const verify =
    release.status === 0
      ? tool("verify.mjs", ["--dir", dest, "--static"])
      : undefined;
  return { release, verify, dest };
}

describe("build:export with settings that contradict each other (story 18.1)", () => {
  it.each([
    ["no origin", { SITE_ORIGIN: "", SITE_INDEXABLE: "" }, /SITE_ORIGIN must/],
    [
      "an indexable pages.dev address",
      { ...STAGING, SITE_INDEXABLE: "true" },
      /SITE_INDEXABLE is refused/,
    ],
  ])("fails on %s and leaves no out/", (_case, settings, message) => {
    const { status, output } = buildWith(
      "settings",
      () => undefined,
      MEDIA,
      settings,
    );
    expect(status, output).not.toBe(0);
    expect(output).toMatch(message);
    expect(existsSync(OUT_DIR), "out/ after a failed build").toBe(false);
  });
});

describe("build:export with an invalid export", () => {
  it("fails on another export schema version and leaves no out/", () => {
    // A v1 export: an API from before story 13.1, as in the window between
    // the 0010 migration and the API deploy. Nothing is built.
    const { status, output, file } = buildWith("wrong-version", (data) => {
      data.exportSchemaVersion = 1;
    });
    expect(status, output).not.toBe(0);
    expect(output).toContain(file);
    expect(output).toMatch(/exportSchemaVersion: /);
    expect(existsSync(OUT_DIR), "out/ after a failed build").toBe(false);
  });

  it("fails on a schema violation and leaves no out/", () => {
    const { status, output, file } = buildWith("smuggled-key", (data) => {
      (data.projects as Record<string, unknown>[])[0].ndaSensitive = true;
    });
    expect(status, output).not.toBe(0);
    expect(output).toContain(file);
    expect(output).toMatch(/projects\.0: .*ndaSensitive/);
    expect(existsSync(OUT_DIR), "out/ after a failed build").toBe(false);
  });
});

/** Every output file containing `needle`, case-insensitively. */
function filesWith(needle: string): string {
  return spawnSync("grep", ["-rli", "--", needle, OUT_DIR], {
    encoding: "utf8",
  }).stdout;
}

/** The WebP files under `folder`, relative, sorted. */
const mediaFiles = (folder: string) =>
  (readdirSync(folder, { recursive: true }) as string[])
    .filter((file) => file.endsWith(".webp"))
    .sort();

const read = (file: string) => readFileSync(path.join(OUT_DIR, file), "utf8");

describe("build:export with a valid empty live set (story 9.15, F6; 13.2)", () => {
  it("builds the Homepage, both Work indexes with the empty line, the Profile pages and the not-found bodies, and no Project output", () => {
    // Also a Ukrainian English Fallback Profile (story 13.2) and one without a
    // CV (story 20.3): one build covers the three states.
    const { status, output } = buildWith("empty", (data) => {
      data.projects = [];
      data.featured = [];
      const profile = data.profile as {
        cv?: unknown;
        availableLocales: string[];
        locales: Record<string, Record<string, unknown>>;
      };
      delete profile.cv;
      profile.availableLocales = ["en"];
      profile.locales.uk = { ...profile.locales.en, fallback: true };
    });
    expect(status, output).toBe(0);
    for (const file of [
      "index.html",
      "404.html",
      "en/index.html",
      "uk/index.html",
      "en/404.html",
      "uk/404.html",
      "en/work/index.html",
      "uk/work/index.html",
      "en/profile/index.html",
      "uk/profile/index.html",
    ]) {
      expect(existsSync(path.join(OUT_DIR, file)), file).toBe(true);
    }
    // The Work index: one plain line and no list, in each Locale.
    for (const [locale, line] of [
      ["en", "No projects are published yet."],
      ["uk", "Ще немає опублікованих проєктів."],
    ] as const) {
      const work = read(`${locale}/work/index.html`);
      const main = work.slice(work.indexOf("<main"), work.indexOf("</main>"));
      expect(main).toContain(line);
      expect(main).not.toMatch(/<(ul|ol|li)[\s>]/);
    }
    for (const locale of ["en", "uk"]) {
      const entries = spawnSync(
        "find",
        [path.join(OUT_DIR, locale, "work"), "-mindepth", "1", "-type", "d"],
        { encoding: "utf8" },
      );
      expect(entries.stdout, `${locale}/work/ Project folders`).toBe("");
    }
    // The Ukrainian Profile and readout are the English Profile, marked.
    const ukProfile = read("uk/profile/index.html");
    expect(ukProfile).toContain('<html lang="uk"');
    expect(ukProfile).toContain(
      "Український переклад ще не готовий — сторінку показано англійською.",
    );
    expect(ukProfile).toMatch(/<h3[^>]*lang="en"[^>]*>Fixture Lead Role</);
    expect(ukProfile).not.toContain("Фікстурн");
    const ukHome = read("uk/index.html");
    expect(ukHome).toMatch(
      /<dd[^>]*lang="en"[^>]*>Fixture expertise: accessible interfaces</,
    );
    // The readout's English content is marked; its years keep the page's
    // Ukrainian word for "present", outside any lang="en".
    expect(ukHome).toMatch(/<span[^>]*lang="en"[^>]*>Fixture Lead Role</);
    expect(ukHome).toMatch(/<span class="[^"]*"[^>]*>2024 – дотепер</);
    // No CV: no file, though the folder holds one, and no page mentions it.
    expect(existsSync(path.join(OUT_DIR, "cv.pdf"))).toBe(false);
    for (const needle of ["cv.pdf", "Download CV", "Завантажити CV"]) {
      expect(filesWith(needle), needle).toBe("");
    }
    // The reserved parameter leaves no trace in any output file.
    expect(filesWith("_no-projects")).toBe("");
    // Nor its link preview; the English Fallback's is not the page's own.
    const images = (readdirSync(OUT_DIR, { recursive: true }) as string[])
      .filter((file) => file.endsWith("og.png"))
      .sort();
    expect(images).toEqual([
      "en/accessibility/og.png",
      "en/og.png",
      "en/profile/og.png",
      "en/work/og.png",
      "uk/accessibility/og.png",
      "uk/og.png",
      "uk/profile/og.png",
      "uk/work/og.png",
    ]);
    expect(ukHome).toContain(
      `<link rel="canonical" href="${STAGING.SITE_ORIGIN}/en/"/>`,
    );
    rmSync(OUT_DIR, { recursive: true, force: true });
  });
});

describe("build:export with Projects but no ADR on the whole site (story 14.2)", () => {
  it("builds the Project pages and leaves no trace of the ADR route", () => {
    const { status, output } = buildWith("no-adrs", (data) => {
      data.projects = (data.projects as { slug: string }[]).filter(
        ({ slug }) => slug !== "fixture-case-study",
      );
      data.featured = (data.featured as string[]).filter(
        (slug) => slug !== "fixture-case-study",
      );
    });
    expect(status, output).toBe(0);
    const folders = spawnSync(
      "find",
      [path.join(OUT_DIR, "uk", "work"), "-mindepth", "1", "-type", "d"],
      { encoding: "utf8" },
    )
      .stdout.trim()
      .split("\n")
      .map((folder) => path.basename(folder));
    expect(folders.sort()).toEqual([
      "fixture-bilingual-project",
      "fixture-complete-project",
      "fixture-tracer-project",
    ]);
    expect(filesWith("_no-projects")).toBe("");
    rmSync(OUT_DIR, { recursive: true, force: true });
  });
});

describe("build:export with the fixture (story 13.3; rendered, 13.2)", () => {
  it("renders the Profile's sections where Design Notes place them, and no Owner-only value", () => {
    const extra = path.join(dir, "media-extra");
    cpSync(MEDIA, extra, { recursive: true });
    mkdirSync(path.join(extra, "f".repeat(64)));
    writeFileSync(path.join(extra, "f".repeat(64), "320.webp"), "not listed");
    const { status, output, file } = buildWith(
      "fixture",
      () => undefined,
      extra,
    );
    expect(status, output).toBe(0);
    // Staging's form (story 18.1): crawlable, `noindex` on every response,
    // and nothing listed; its release passes Verify.
    expect(read("robots.txt")).toBe("User-Agent: *\nAllow: /\n\n");
    expect(read("sitemap.xml")).not.toContain("<loc>");
    const staged = releaseAndVerify(file, "staging");
    expect(staged.verify?.status, staged.release.output).toBe(0);
    expect(staged.verify?.output).toMatch(/seo: \d+ pages, 0 in .*, noindex/);
    expect(readFileSync(path.join(staged.dest, "_headers"), "utf8")).toMatch(
      /^\/\*\n(?: {2}.+\n)* {2}X-Robots-Tag: noindex, nofollow$/m,
    );
    // The CV (story 20.3), byte for byte, with its headers; nothing read it.
    expect(
      readFileSync(path.join(staged.dest, "cv.pdf")).equals(
        readFileSync(path.join(MEDIA, "cv.pdf")),
      ),
    ).toBe(true);
    expect(readFileSync(path.join(staged.dest, "_headers"), "utf8")).toMatch(
      /^\/cv\.pdf\n {2}Content-Disposition: attachment; filename="Maksym-Chernenko-CV\.pdf"$/m,
    );
    expect(staged.verify?.output).toContain("the CV is not read (a PDF)");
    // The same build is no production release: its address is not the domain.
    expect(releaseAndVerify(file, "production").release.output).toContain(
      "pages.dev address",
    );
    const profile = read("en/profile/index.html");
    // The Profile page: every populated field of the fixture.
    for (const needle of [
      "Maksym Chernenko",
      "Senior Frontend Engineer",
      "Fixture expertise: accessible interfaces",
      "Fixture Lead Role",
      "Fixture Synthetic Works",
      "Fixture experience summary",
      'href="https://example.org/fixture-experience"',
      "Fixture Engineer Role",
      // The Anonymized entry's descriptor, never its source name.
      "A fixture analytics company",
      "Fixture anonymized summary",
      "Fixture Skill Group",
      "Fixture Skill Alpha",
      "Fixture Skill Beta",
      "Fixture University",
      "Fixture Degree",
    ]) {
      expect(profile, needle).toContain(needle);
    }
    expect(profile).toMatch(/datetime="2010-09"/i);
    const ukProfile = read("uk/profile/index.html");
    for (const needle of [
      "Фікстурна експертиза: доступні інтерфейси",
      "Фікстурна провідна роль",
      "Фікстурна аналітична компанія",
      "Фікстурна навичка Бета",
      "Фікстурний ступінь",
    ]) {
      expect(ukProfile, needle).toContain(needle);
    }
    // The readout: primary expertise and the entries, with their years.
    const home = read("en/index.html");
    for (const needle of [
      "Fixture expertise: accessible interfaces",
      "Fixture Lead Role",
      "A fixture analytics company",
      "2019 – 2024",
      'href="/en/profile/"',
      'href="/en/work/"',
    ]) {
      expect(home, needle).toContain(needle);
    }
    // The Work index lists every Project, in the export's order.
    const work = read("en/work/index.html");
    const order = [
      "Fixture Tracer Project",
      "Fixture Bilingual Project",
      "Fixture Complete Project",
      "Fixture Case Study",
    ].map((title) => work.indexOf(title));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // The synthetic Anonymized source name the CI dry run's denylist
    // carries, and every Owner-only key: none is in any output file.
    for (const needle of [
      "Quillfeather",
      "primaryExpertise",
      "employerName",
      "employerDisclosure",
      "employerDescriptor",
      "ndaSensitive",
      "governance",
      "firstPublished",
    ]) {
      expect(filesWith(needle), needle).toBe("");
    }
    // The images (story 15.2): the export's files and nothing else, neither
    // the earlier build's nor the extra one in the download folder.
    expect(mediaFiles(path.join(OUT_DIR, "media"))).toEqual(mediaFiles(MEDIA));
    // Every kind of field shows its own; the Homepage and Work index none.
    for (const [page, count] of [
      ["en/index.html", 0],
      ["uk/index.html", 0],
      ["en/work/index.html", 0],
      ["en/profile/index.html", 1],
      ["uk/profile/index.html", 1],
      ["en/work/fixture-case-study/index.html", 6],
      ["uk/work/fixture-case-study/index.html", 6],
      ["en/work/fixture-case-study/adr/1/index.html", 1],
      ["uk/work/fixture-case-study/adr/2/index.html", 1],
    ] as const) {
      expect(
        read(page).match(/<img[^>]*src="\/media\//g) ?? [],
        page,
      ).toHaveLength(count);
    }
    rmSync(OUT_DIR, { recursive: true, force: true });
  });
});

describe("build:export with an image missing (story 15.2)", () => {
  it("fails and leaves no out/", () => {
    const incomplete = path.join(dir, "media-incomplete");
    cpSync(MEDIA, incomplete, { recursive: true });
    rmSync(path.join(incomplete, mediaFiles(MEDIA)[0]!));
    const { status, output } = buildWith(
      "missing-image",
      () => undefined,
      incomplete,
    );
    expect(status, output).not.toBe(0);
    expect(output).toMatch(/\.webp is missing/);
    expect(existsSync(OUT_DIR), "out/ after a failed build").toBe(false);
  });
});

describe("build:export with another CV than the export's (story 20.3)", () => {
  it("fails and leaves no out/", () => {
    const changed = path.join(dir, "media-other-cv");
    cpSync(MEDIA, changed, { recursive: true });
    writeFileSync(path.join(changed, "cv.pdf"), "%PDF-1.4 another %%EOF");
    const { status, output } = buildWith("other-cv", () => undefined, changed);
    expect(status, output).not.toBe(0);
    expect(output).toMatch(/cv\.pdf is not the export's file/);
    expect(existsSync(OUT_DIR), "out/ after a failed build").toBe(false);
  });
});

describe("finalize-export", () => {
  it("fails on a missing <locale>/404/index.html and leaves no out/", () => {
    // A finished export without the Ukrainian not-found route.
    const out = path.join(dir, "finalize-out");
    mkdirSync(path.join(out, "en", "404"), { recursive: true });
    writeFileSync(path.join(out, "en", "404", "index.html"), "<!doctype html>");
    writeFileSync(path.join(out, "404.html"), "<!doctype html>");

    const result = spawnSync(
      process.execPath,
      [path.join(SITE_DIR, "scripts/finalize-export.mjs"), out],
      { encoding: "utf8" },
    );
    expect(result.status, result.stderr).not.toBe(0);
    expect(result.stderr).toMatch(/uk\/404\/index\.html is missing/);
    expect(existsSync(out), "out/ after a failed finalize").toBe(false);
  });
});

/** Text that would break out of a tag or a script if written as it is. */
const HOSTILE = `</script><script>alert(1)</script> "quoted" & 'more'`;

/** The finished build as an indexable site (story 18.1). */
function checkIndexable(exportFile: string) {
  const origin = INDEXABLE.SITE_ORIGIN;
  const production = releaseAndVerify(exportFile, "production");
  expect(production.verify?.status, production.release.output).toBe(0);
  expect(production.verify?.output).toMatch(/, indexable$/m);
  // The contradiction: the site keeps serving, for nothing is prepared.
  const staging = releaseAndVerify(exportFile, "staging");
  expect(staging.release.status).toBe(1);
  expect(existsSync(staging.dest)).toBe(false);

  expect(read("robots.txt")).toContain(`Sitemap: ${origin}/sitemap.xml`);
  const listed = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(
    ([, url]) => url!.slice(origin.length),
  );
  // Both Locales of the bilingual pages, one of the others, and no `/`.
  expect(listed).toHaveLength(18);
  expect(listed).toContain("/uk/work/fixture-case-study/adr/1/");
  expect(listed).not.toContain("/uk/work/fixture-case-study/adr/2/");
  expect(listed).not.toContain("/uk/work/fixture-tracer-project/");
  expect(listed).not.toContain("/");

  const images = (readdirSync(OUT_DIR, { recursive: true }) as string[])
    .filter((file) => file.endsWith("og.png"))
    .map((file) => ({ file, bytes: readFileSync(path.join(OUT_DIR, file)) }));
  expect(images).toHaveLength(22);
  for (const { file, bytes } of images) {
    expect(bytes.toString("latin1", 1, 4), file).toBe("PNG");
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], file).toEqual([
      1200, 630,
    ]);
    expect(bytes.length, file).toBeLessThan(300_000);
  }
  // The title the card cannot draw is still the page's; the card says less.
  const undrawable = read("en/work/fixture-tracer-project/index.html");
  expect(undrawable).toContain("<title>日本語 🚀 — Maksym Chernenko</title>");
  expect(undrawable).toContain(
    '<meta property="og:image:alt" content="Portfolio"/>',
  );
  // One Person on each Homepage, and nowhere else.
  const person = '<script type="application/ld+json">';
  for (const page of ["index.html", "en/index.html", "uk/index.html"]) {
    expect(read(page).split(person), page).toHaveLength(2);
  }
  expect(undrawable).not.toContain(person);
  // Hostile text stays text, in the tags and in the JSON-LD.
  const home = read("en/index.html");
  expect(home).not.toContain("<script>alert(1)");
  expect(home).toContain(
    '<meta name="description" content="&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt; &quot;quoted&quot; &amp; &#x27;more&#x27;"/>',
  );
  const json = home.split(person)[1]!.split("</script>")[0]!;
  expect(JSON.parse(json)).toMatchObject({
    "@type": "Person",
    description: HOSTILE,
  });
  expect(read("en/profile/index.html")).not.toContain(person);
}

describe("the files of a page (story 12.1)", () => {
  it("are the ones a removal's check asks for, on every Project and ADR page", () => {
    const { status, output, file } = buildWith(
      "pages",
      (data) => {
        // A title the card's font cannot draw, in a real build (18.1, D6).
        const { locales } = (
          data.projects as { locales: Record<string, { title: string }> }[]
        )[0]!;
        for (const page of Object.values(locales)) page.title = "日本語 🚀";
        const { profile } = data as {
          profile: { locales: Record<string, { introduction: string[] }> };
        };
        profile.locales.en!.introduction[0] = HOSTILE;
      },
      MEDIA,
      INDEXABLE,
    );
    expect(status, output).toBe(0);
    checkIndexable(file);
    const found = { project: 0, adr: 0 };
    for (const locale of LOCALES) {
      const work = path.join(OUT_DIR, locale, "work");
      const folders = (parent: string) =>
        existsSync(parent)
          ? readdirSync(parent, { withFileTypes: true })
              .filter((entry) => entry.isDirectory())
              .map((entry) => path.join(parent, entry.name))
          : [];
      const files = (folder: string) =>
        readdirSync(folder, { withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => entry.name)
          .sort();
      for (const project of folders(work)) {
        found.project += 1;
        expect(files(project)).toEqual(
          ["index.html", ...PAGE_DATA_FILES.project].sort(),
        );
        for (const adr of folders(path.join(project, "adr"))) {
          found.adr += 1;
          expect(files(adr)).toEqual(
            ["index.html", ...PAGE_DATA_FILES.adr].sort(),
          );
        }
      }
    }
    expect(found.project).toBeGreaterThan(0);
    expect(found.adr).toBeGreaterThan(0);
  });
});
