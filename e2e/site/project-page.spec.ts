// The complete Project page (story 6.5: R2, R9, R10, R11, R12) on every
// fixture Project in both Locales (story 6.6), built from the fixture export
// (story 6.1: R14). Chromium runs every page; Firefox and WebKit run the
// no-JS composition and reflow on the representative Project pages and the
// hostile-text DOM check (story 6.9). The shell, axe, keyboard, 320px reflow,
// fonts, network and motion checks run through header.spec.ts,
// pages.spec.ts, fonts.spec.ts and motion.spec.ts.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { LOCALES, type RichText, routePath } from "@portfolio/contracts";
import { reflowProblems } from "@e2e/support/reflow";
import {
  BILINGUAL_PROJECT,
  COMPLETE_PROJECT,
  CROSS_ENGINE,
  ENGLISH_FALLBACK_NOTICE,
  OWNER,
  PROJECTS,
  SITE_EXPORT,
  UI,
  expectLinkTarget,
  isRepresentative,
  linkName,
  onEngines,
} from "./pages";

const OUT = path.resolve(__dirname, "../../apps/site/out");
const WORK_OUT = path.join(OUT, "en/work");

// The rich-text strings that must stay inert text (I/O matrix "Hostile text"),
// with their HTML-escaped form in the built page.
const HOSTILE = [
  ["<script>alert(1)</script>", "&lt;script&gt;alert(1)&lt;/script&gt;"],
  ["<img src=x onerror=alert(1)>", "&lt;img src=x onerror=alert(1)&gt;"],
  ['" onmouseover="x', "&quot; onmouseover=&quot;x"],
  ["javascript:alert(1)", "javascript:alert(1)"],
] as const;

type Node = {
  type: string;
  text?: string;
  content?: readonly Node[];
  marks?: readonly { type: string; attrs?: { href?: string } }[];
};

/** The href of a text run's link mark, if any. */
const linkHref = (node: Node | undefined): string | undefined =>
  node?.marks?.find((mark) => mark.type === "link")?.attrs?.href;

/** A node's text, every text node joined. */
const textOf = (node: Node): string =>
  node.text ?? (node.content ?? []).map(textOf).join("");

/**
 * The text of every non-empty paragraph, in document order, list items
 * included: each one renders as a `<p>`. Subheadings and code blocks do not.
 * With `newTab`, as rendered: a run of text linked to an `https:` address
 * ends with the link's hidden " ‹newTab›" note.
 */
function paragraphs(doc: RichText, newTab?: string): string[] {
  const out: string[] = [];
  const rendered = (node: Node) => {
    const runs = node.content ?? [];
    return runs
      .map((run, index) => {
        const href = linkHref(run);
        const ends =
          newTab !== undefined &&
          href?.startsWith("https://") === true &&
          linkHref(runs[index + 1]) !== href;
        return ends ? `${textOf(run)} ${newTab}` : textOf(run);
      })
      .join("");
  };
  const walk = (nodes: readonly Node[]) => {
    for (const node of nodes) {
      if (node.type === "paragraph") {
        if (node.content) out.push(rendered(node));
      } else if (node.type !== "heading" && node.type !== "codeBlock") {
        walk(node.content ?? []);
      }
    }
  };
  walk(doc.content as readonly Node[]);
  return out;
}

for (const locale of LOCALES)
  for (const project of PROJECTS) {
    const ui = UI[locale];
    const PAGE = project.locales[locale];
    const PATH = routePath(PAGE.route);
    const SECTIONS = [
      [ui.sections[0], PAGE.summary],
      [ui.sections[1], PAGE.role],
      [ui.sections[2], PAGE.keyOutcomes],
    ] as const;
    // The level nav's ancestors as the site's addressing function resolves
    // them (unit-tested in site-addressing.test.ts).
    // Home › Work (story 13.2).
    const ANCESTORS = [
      { name: ui.home, href: routePath({ kind: "home", locale }) },
      { name: ui.work, href: routePath({ kind: "work_index", locale }) },
    ];

    test.describe(`Project ${PATH}`, () => {
      const engines = onEngines(isRepresentative(PATH));

      test.describe("with JavaScript disabled (R9)", () => {
        test.use({ javaScriptEnabled: false });

        test(
          "shows the level nav, the Evidence Label and period, title, summary, role, key outcomes and technologies in design order, with the breadcrumb list (criteria 1, 2; story 8.8)",
          engines,
          async ({ page }) => {
            await page.goto(PATH);
            const breadcrumb = page.getByRole("navigation", {
              name: ui.breadcrumb,
            });
            await expect(
              breadcrumb.getByRole("link", { name: ui.home, exact: true }),
            ).toBeVisible();
            await expect(
              breadcrumb.locator('[aria-current="page"]'),
            ).toBeVisible();

            const main = page.getByRole("main");
            await expect(
              main.getByRole("heading", { level: 1, name: PAGE.title }),
            ).toBeVisible();
            for (const [heading, body] of SECTIONS) {
              const section = main.getByRole("region", { name: heading });
              await expect(
                section.getByRole("heading", { level: 2, name: heading }),
              ).toBeVisible();
              // Text exactly as authored, a link to another website ending
              // with its hidden new-tab note; empty paragraphs not rendered.
              await expect(section.locator("p")).toHaveText(
                paragraphs(body, ui.newTab),
              );
            }

            // The persistent footer's contact links (I/O matrix "JS disabled").
            const footer = page.getByRole("contentinfo");
            const hrefs = [OWNER.email, OWNER.github, OWNER.linkedin];
            for (const [index, name] of ui.channels.entries()) {
              const href = hrefs[index]!;
              const link = footer.getByRole("link", {
                name: linkName(name, href, ui.newTab),
                exact: true,
              });
              await expect(link).toBeVisible();
              await expect(link).toHaveAttribute("href", href);
              await expectLinkTarget(link, href);
            }

            // The shared section navigation (story 14.2): a complete table
            // of contents of the sections below, no current one without
            // scripts.
            const contents = page.getByRole("navigation", {
              name: ui.onThisPage,
            });
            await expect(contents.getByRole("listitem")).toHaveText(
              [...ui.sections, ui.technologies].map(
                (heading, index) => `0${index + 1} ${heading}`,
              ),
            );
            await expect(contents.locator("[aria-current]")).toHaveCount(0);
            for (const link of await contents.getByRole("link").all()) {
              const target = (await link.getAttribute("href"))!;
              await expect(main.locator(`section${target}`)).toHaveCount(1);
            }

            // A selector list matches in document order.
            const order = await page
              .locator(
                `body > header, nav[aria-label="${ui.breadcrumb}"], main h1, main h2, body > footer`,
              )
              .evaluateAll((els) =>
                els.map((el) =>
                  ["H1", "H2"].includes(el.tagName)
                    ? `${el.tagName.toLowerCase()} ${el.textContent}`
                    : `${el.tagName.toLowerCase()} ${el.getAttribute("aria-label") ?? ""}`.trim(),
                ),
              );
            expect(order).toEqual([
              "header",
              `nav ${ui.breadcrumb}`,
              `h1 ${PAGE.title}`,
              ...ui.sections.map((heading) => `h2 ${heading}`),
              `h2 ${ui.technologies}`,
              "footer",
            ]);
            // Story 8.8: the Evidence Label chip and the period come first
            // in main, then the H1 in the slim band.
            const meta = page.locator("main > p:first-child");
            const metaText = (await meta.textContent())?.replace(/\s+/g, " ");
            expect(metaText).toContain(
              `${ui.evidenceLabel.prefix} ${ui.evidenceLabel[project.evidenceLabel]}`,
            );
            expect(project.period).toBeDefined();
            const { start, end } = project.period!;
            const month = ({ year, month }: { year: number; month: number }) =>
              `${ui.months[month - 1]} ${year}`;
            await expect(meta.locator("time").first()).toHaveAttribute(
              "datetime",
              `${start.year}-${String(start.month).padStart(2, "0")}`,
            );
            expect(metaText).toContain(
              `${month(start)} – ${end === undefined ? ui.ongoing : month(end)}`,
            );
            await expect(
              page.locator("main > :nth-child(2)").getByRole("heading", {
                level: 1,
              }),
            ).toHaveCount(1);
            // Decorative §NN keys, hidden from assistive tech.
            await expect(
              page.locator('main section [aria-hidden="true"]', {
                hasText: /^§\d\d$/,
              }),
            ).toHaveText(["§01", "§02", "§03", "§04"]);
            // Technologies as chips, in the Owner's order.
            expect(project.technologies.length).toBeGreaterThan(0);
            await expect(
              main
                .getByRole("region", { name: ui.technologies })
                .getByRole("listitem"),
            ).toHaveText([...project.technologies]);

            const items = breadcrumb.locator(":scope > ol > li");
            await expect(items).toHaveCount(ANCESTORS.length + 1);

            // Every href is the addressing function's, and only ancestors link.
            const levelHrefs = await breadcrumb
              .getByRole("link")
              .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
            expect(levelHrefs).toEqual(ANCESTORS.map((a) => a.href));
            for (const { name } of ANCESTORS) {
              await expect(
                breadcrumb.getByRole("link", { name, exact: true }),
              ).toHaveCount(1);
            }

            const current = items.last().locator('[aria-current="page"]');
            await expect(current).toHaveCount(1);
            await expect(current).toContainText(PAGE.title);

            // What assistive tech gets: the labels only. The L-codes, the
            // "Level" key, the compact "‹" and the scale are aria-hidden.
            const announced = await breadcrumb.evaluate((nav) => {
              const parts: string[] = [];
              const walker = document.createTreeWalker(
                nav,
                NodeFilter.SHOW_TEXT,
              );
              for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                if (!n.parentElement?.closest('[aria-hidden="true"]')) {
                  parts.push(n.textContent ?? "");
                }
              }
              return parts.join("|");
            });
            expect(announced).toBe(
              [...ANCESTORS.map((a) => a.name), PAGE.title].join("|"),
            );
            await expect(
              breadcrumb.locator('[aria-hidden="true"]', {
                hasText: /^L\d\s*$/,
              }),
            ).toHaveText(["L0", "L1", "L2"]);
          },
        );
      });

      test(
        "reflows at 640 CSS px (200% zoom) without loss",
        engines,
        async ({ page }) => {
          // 640 CSS px is a 1280px window at 200% zoom; 320 is in header.spec.ts.
          await page.setViewportSize({ width: 640, height: 800 });
          await page.goto(PATH);
          expect(await reflowProblems(page)).toEqual([]);
        },
      );
    });
  }

// Story 8.3 D17: the rich-text nodes on the bilingual Project, in both
// Locales. Hostile hrefs cannot be stored (the contract refuses them), so the
// render-time link recheck is unit-tested in RichText.test.tsx.
test.describe("rich text renders every D17 node (story 8.3)", () => {
  test.use({ javaScriptEnabled: false });

  for (const locale of LOCALES) {
    const PAGE = BILINGUAL_PROJECT.locales[locale];
    const PATH = routePath(PAGE.route);
    const ui = UI[locale];

    test(`${PATH}: subheadings below their section, lists, links and code`, async ({
      page,
    }) => {
      await page.goto(PATH);
      const main = page.getByRole("main");
      const role = main.getByRole("region", { name: ui.sections[1] });
      const outcomes = main.getByRole("region", { name: ui.sections[2] });

      // Stored levels 2 and 3 render as h3 and h4 under the section's h2.
      const headings = await role
        .locator("h2, h3, h4, h5, h6")
        .evaluateAll((els) => els.map((el) => el.tagName));
      expect(headings).toEqual(["H2", "H3", "H4", "H3"]);
      for (const heading of await role.locator("h3").all()) {
        await expect(heading).toHaveAttribute("lang", PAGE.lang);
      }

      await expect(role.locator("strong").first()).toBeVisible();
      await expect(role.locator("em").first()).toBeVisible();
      await expect(role.locator("p code")).toHaveText("pnpm build");
      const roleLink = role.getByRole("link");
      await expect(roleLink).toHaveCount(1);
      await expect(roleLink).toHaveAttribute(
        "href",
        "https://example.com/fixture-notes",
      );
      // Another website: a new tab, said in the name (2026-12-16).
      await expectLinkTarget(roleLink, "https://example.com/fixture-notes");
      await expect(roleLink).toHaveAccessibleName(
        new RegExp(` ${ui.newTab.replace(/[()]/g, "\\$&")}$`),
      );

      // One list level nested in another, with visible markers.
      const nested = outcomes.locator(":is(ul, ol) > li > :is(ul, ol)");
      await expect(nested).toHaveCount(1);
      await expect(nested.locator("> li")).toHaveCount(2);
      const marker = await outcomes
        .locator(":is(ul, ol)")
        .first()
        .evaluate((el) => getComputedStyle(el).listStyleType);
      expect(marker).not.toBe("none");

      // The code block keeps the authored text, whitespace and line feeds
      // exactly; a long line wraps instead of scrolling.
      const pre = outcomes.locator("pre");
      await expect(pre).toHaveCount(1);
      const stored = PAGE.keyOutcomes.content.find(
        (block) => block.type === "codeBlock",
      );
      expect(stored?.type === "codeBlock" && stored.content).toBeTruthy();
      const facts = await pre.evaluate((el) => ({
        text: el.textContent,
        whiteSpace: getComputedStyle(el).whiteSpace,
      }));
      // The text itself is in the block's code-mono role, not in the
      // browser's own monospace (story 14.2).
      const type = (el: Element) => {
        const { fontFamily, fontSize, fontWeight, fontStretch, lineHeight } =
          getComputedStyle(el);
        return { fontFamily, fontSize, fontWeight, fontStretch, lineHeight };
      };
      const codeType = await pre.locator("code").evaluate(type);
      expect(codeType).toEqual(await pre.evaluate(type));
      expect(codeType.fontFamily).toMatch(/^monoFont,/);
      expect(facts).toEqual({
        text:
          stored?.type === "codeBlock" ? stored.content?.[0].text : undefined,
        whiteSpace: "pre-wrap",
      });
    });

    test(`${PATH}: reflows at 320 CSS px with the long code line wrapped`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 740 });
      await page.goto(PATH);
      expect(await reflowProblems(page)).toEqual([]);
      const lines = await page
        .getByRole("main")
        .locator("pre")
        .evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return new Set(
            [...range.getClientRects()].map((r) => Math.round(r.top)),
          ).size;
        });
      // The fixture's code has two authored lines; the long one wraps.
      expect(lines).toBeGreaterThan(2);
    });
  }
});

// The desktop reading width, the Technologies row and the page ground
// (refinement 2026-12-19). At 1440 the content column is page-max less the
// gutters and the section rail: every text block, code blocks included, stops at `reading-max`;
// the Technologies chips use the whole column. The structural grid is on
// <main> only (the header, level nav and footer keep opaque fills) and is
// dropped under forced colours. Chromium: the widths are tokens, not engine
// layout.
test("desktop text runs to the reading width, Technologies to the column, on the page ground", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(routePath(BILINGUAL_PROJECT.locales.en.route));
  const main = page.getByRole("main");
  const column = await main
    .locator("section")
    .first()
    .evaluate((el) => el.getBoundingClientRect().width);
  // The section navigation's 212px rail and its 56px gap stand beside it.
  expect(column).toBe(1440 - 2 * 48 - 212 - 56);
  const blocks = await main
    .locator("section > div > :is(p, ul, ol, pre, h3, h4)")
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
  expect(blocks.length).toBeGreaterThan(0);
  for (const width of blocks) expect(width).toBe(1040);
  const technologies = main.getByRole("region", {
    name: UI.en.technologies,
  });
  expect(
    await technologies
      .getByRole("list")
      .evaluate((el) => el.getBoundingClientRect().width),
  ).toBe(column);

  const ground = async (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(await ground("main")).toMatch(/^linear-gradient\(.*linear-gradient\(/);
  for (const solid of [
    "body > header > div",
    `nav[aria-label="${UI.en.breadcrumb}"]`,
    "body > footer",
  ]) {
    // An opaque fill covers the grid (`rgb()`, never `rgba()`).
    expect(
      await page
        .locator(solid)
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      solid,
    ).toMatch(/^rgb\(/);
  }
  await page.emulateMedia({ forcedColors: "active" });
  expect(await ground("main")).toBe("none");
});

// Story 17.2: the list's own margins no longer undo the flow's gap, and its
// markers do not depend on the lists a page itself is built of.
test("a list keeps the block gap after a paragraph and a subheading, and one marker on every page", async ({
  page,
}) => {
  await page.goto(routePath(BILINGUAL_PROJECT.locales.en.route));
  const gaps = await page
    .getByRole("main")
    .locator("section > div > :is(ul, ol)")
    .evaluateAll((lists) =>
      lists.map((list) => {
        const before = list.previousElementSibling!;
        const size = parseFloat(getComputedStyle(list).fontSize);
        return {
          after: before.tagName,
          gap:
            (list.getBoundingClientRect().top -
              before.getBoundingClientRect().bottom) /
            size,
        };
      }),
    );
  expect(gaps.map(({ after }) => after).sort()).toEqual(["H3", "P"]);
  for (const { after, gap } of gaps) expect(gap, after).toBeCloseTo(0.75, 1);

  for (const path of [
    routePath(BILINGUAL_PROJECT.locales.en.route),
    "/en/profile/",
  ]) {
    await page.goto(path);
    // An authored list, not one of the page's own.
    const markers = await page
      .getByRole("main")
      .locator("ul")
      .evaluateAll((lists) =>
        lists
          .map((list) => getComputedStyle(list).listStyleType)
          .filter((type) => type !== "none"),
      );
    expect(new Set(markers), path).toEqual(new Set(["disc"]));
  }
});

// The Launch effects (story 17.2; DESIGN.md Elevation & Depth): drawn, and
// every one of them gone under forced colours and a request for more contrast.
for (const colorScheme of ["dark", "light"] as const) {
  test(`the ${colorScheme} effects are dropped under forced colours and more contrast`, async ({
    page,
  }) => {
    const effects = () =>
      page.evaluate(() => {
        const probe = document.createElement("i");
        document.body.append(probe);
        const drawn = [
          "slab",
          "lit-edge",
          "lit-glow",
          "wash",
          "engrave",
          "sheen-top",
          "sheen-bottom",
        ].filter((name) => {
          probe.style.outlineColor = `var(--color-${name})`;
          return !/, 0\)$/.test(getComputedStyle(probe).outlineColor);
        });
        probe.remove();
        return drawn;
      });
    await page.emulateMedia({ colorScheme });
    await page.goto("/en/");
    expect(await effects()).toEqual(
      colorScheme === "dark"
        ? ["slab", "lit-edge", "lit-glow", "wash"]
        : ["slab", "engrave", "sheen-top", "sheen-bottom"],
    );
    await page.emulateMedia({ colorScheme, contrast: "more" });
    expect(await effects()).toEqual([]);
    await page.emulateMedia({
      colorScheme,
      contrast: null,
      forcedColors: "active",
    });
    // Forced colours replace the probe's own colour: read the roles.
    expect(
      await page.evaluate(() =>
        ["slab", "lit-edge", "lit-glow", "wash", "engrave", "sheen-top"].map(
          (name) =>
            getComputedStyle(document.documentElement)
              .getPropertyValue(`--color-${name}`)
              .trim(),
        ),
      ),
    ).toEqual(Array(6).fill("transparent"));
  });
}

test.describe("hostile rich text stays inert (criterion 2, R12)", () => {
  const PAGE = COMPLETE_PROJECT.locales.en;
  const PATH = routePath(PAGE.route);

  test(
    "is shown literally, adds no element, attribute, link or dialog",
    CROSS_ENGINE,
    async ({ page }) => {
      const dialogs: string[] = [];
      page.on("dialog", async (dialog) => {
        dialogs.push(dialog.message());
        await dialog.dismiss();
      });
      await page.goto(PATH, { waitUntil: "networkidle" });

      const main = page.getByRole("main");
      for (const [text] of HOSTILE) {
        await expect(main.getByText(text, { exact: false })).toHaveCount(1);
      }
      await expect(main.locator("script, img, iframe, object")).toHaveCount(0);
      // The section navigation's links are the site's own.
      await expect(main.locator("section a")).toHaveCount(0);
      await expect(main.locator("a:not(nav a)")).toHaveCount(0);
      const handlers = await page.locator("body *").evaluateAll((els) =>
        els.flatMap((el) =>
          el
            .getAttributeNames()
            .filter((name) => name.startsWith("on"))
            .map((name) => `${el.tagName.toLowerCase()}[${name}]`),
        ),
      );
      expect(handlers, "on* attributes").toEqual([]);
      // Header identity, Contact, breadcrumb Home and the footer links only.
      const hrefs = await page
        .locator("a[href]")
        .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
      expect(hrefs.filter((h) => !/^(\/|#|mailto:|https:)/.test(h))).toEqual(
        [],
      );
      expect(dialogs, "dialogs").toEqual([]);
    },
  );

  test("is escaped in the built HTML", () => {
    const html = readFileSync(
      path.join(WORK_OUT, COMPLETE_PROJECT.slug, "index.html"),
      "utf8",
    );
    for (const [text, escaped] of HOSTILE) {
      expect(html, text).toContain(escaped);
    }
    for (const raw of [
      "<script>alert(1)",
      "<img src=x",
      '" onmouseover="x',
      'href="javascript:',
    ]) {
      expect(html, raw).not.toContain(raw);
    }
  });
});

test("only the fixture's slugs have pages, in both Locales (6.1 criterion 3)", async ({
  request,
}) => {
  for (const locale of LOCALES) {
    const response = await request.get(`/${locale}/work/not-in-fixture/`);
    expect(response.status()).toBe(404);

    // The Project folders; the Work index's own files (story 13.2) sit
    // beside them.
    const built = readdirSync(path.join(OUT, locale, "work"), {
      withFileTypes: true,
    })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(built).toEqual(SITE_EXPORT.projects.map((p) => p.slug).sort());
  }
});

// I/O matrix "English content on /uk/" (6.6 Owner Decision 2): the document
// keeps the route's Locale and the content carries the render model's `lang`.
test.describe("the content language follows the render model", () => {
  test.use({ javaScriptEnabled: false });

  for (const locale of LOCALES)
    for (const project of PROJECTS) {
      const PAGE = project.locales[locale];
      const PATH = routePath(PAGE.route);

      test(`${PATH}: document ${locale}, content ${PAGE.lang}`, async ({
        page,
      }) => {
        await page.goto(PATH);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        const content = page.locator(
          'main h1, main section p, nav [aria-current="page"] > :not([aria-hidden])',
        );
        await expect(content.first()).toBeVisible();
        const langs = await content.evaluateAll((els) =>
          els.map((el) => el.getAttribute("lang")),
        );
        expect(langs.length).toBeGreaterThan(2);
        expect(langs).toEqual(langs.map(() => PAGE.lang));
        // UI labels stay in the page's Locale, outside the content's `lang`.
        await expect(page.locator("main h2").first()).not.toHaveAttribute(
          "lang",
          /./,
        );
        await expect(page.locator("main h2").first()).toHaveText(
          UI[locale].sections[0],
        );
      });
    }

  test("the bilingual Project shows its own Ukrainian content", async ({
    page,
  }) => {
    const PAGE = BILINGUAL_PROJECT.locales.uk;
    expect(PAGE).toMatchObject({ lang: "uk", fallback: false });
    await page.goto(routePath(PAGE.route));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      PAGE.title,
    );
    await expect(page).toHaveTitle(`${PAGE.title} — ${UI.uk.name}`);
  });
});

// Story 6.7 (R5, Owner Decision 4): the whole-item English Fallback notice, if
// and only if the render model marks the page `fallback`, directly under the
// title band and first in the content column; and no fallback page renders an
// empty or placeholder element.
test.describe("the English Fallback notice", () => {
  test.use({ javaScriptEnabled: false });

  for (const locale of LOCALES)
    for (const project of PROJECTS) {
      const PAGE = project.locales[locale];
      const PATH = routePath(PAGE.route);

      test(`${PATH}: ${PAGE.fallback ? "shown" : "absent"}, with no empty element or placeholder text`, async ({
        page,
      }) => {
        await page.goto(PATH);
        const empty = await page
          .locator("main h1, main h2, main section, main p, [role=note]")
          .evaluateAll((els) =>
            els
              .filter((el) => (el.textContent ?? "").trim() === "")
              .map((el) => el.outerHTML.slice(0, 80)),
          );
        expect(empty, "empty headings, sections or paragraphs").toEqual([]);
        const text = await page.locator("body").innerText();
        expect(text).not.toMatch(
          /\bundefined\b|\bnull\b|englishFallbackNotice|languageSwitch|\[object Object\]/,
        );

        const notes = page.getByRole("note");
        if (!PAGE.fallback) {
          await expect(notes).toHaveCount(0);
          await expect(
            page.getByText(ENGLISH_FALLBACK_NOTICE.text),
          ).toHaveCount(0);
          return;
        }
        await expect(notes).toHaveCount(1);
        const note = notes.first();
        await expect(note).toBeVisible();
        await expect(note.locator("p")).toHaveText(
          ENGLISH_FALLBACK_NOTICE.text,
        );
        // The plate is decorative; the note reads as the notice alone.
        const plate = note.locator('[aria-hidden="true"]');
        await expect(plate).toHaveText(ENGLISH_FALLBACK_NOTICE.plate);
        const facts = await note.evaluate((el) => {
          const main = el.closest("main")!;
          const h1 = main.querySelector("h1")!;
          const firstH2 = main.querySelector("h2")!;
          return {
            // In the page's Locale, not the English content's.
            lang: el.closest("[lang]")?.getAttribute("lang"),
            ownLang: el.getAttribute("lang"),
            firstInColumn: el.previousElementSibling === null,
            // The column directly follows the band that holds the H1.
            columnAfterBand:
              el.parentElement?.previousElementSibling?.contains(h1) ?? false,
            beforeSections:
              (el.compareDocumentPosition(firstH2) &
                Node.DOCUMENT_POSITION_FOLLOWING) !==
              0,
          };
        });
        expect(facts).toEqual({
          lang: locale,
          ownLang: null,
          firstInColumn: true,
          columnAfterBand: true,
          beforeSections: true,
        });
        // Below the H1, at the reading measure, inside the content column.
        const [noteBox, h1Box] = await Promise.all([
          note.boundingBox(),
          page.getByRole("heading", { level: 1 }).boundingBox(),
        ]);
        expect(noteBox!.y).toBeGreaterThan(h1Box!.y + h1Box!.height);
        const layout = await note.evaluate((el) => {
          // --space-measure resolved in the note's own font.
          const probe = document.createElement("div");
          probe.style.width = "var(--space-measure)";
          el.append(probe);
          const measure = probe.getBoundingClientRect().width;
          probe.remove();
          const box = el.getBoundingClientRect();
          const column = el.parentElement!;
          const style = getComputedStyle(column);
          const inner = column.getBoundingClientRect();
          return {
            width: box.width,
            measure,
            left: box.left,
            right: box.right,
            columnLeft: inner.left + parseFloat(style.paddingLeft),
            columnRight: inner.right - parseFloat(style.paddingRight),
          };
        });
        expect(layout.measure).toBeGreaterThan(0);
        expect(layout.width).toBeLessThanOrEqual(layout.measure + 0.5);
        expect(layout.left).toBeGreaterThanOrEqual(layout.columnLeft - 0.5);
        expect(layout.right).toBeLessThanOrEqual(layout.columnRight + 0.5);
      });
    }
});
