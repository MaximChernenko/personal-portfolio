// The complete Project page (story 6.5: R2, R9, R10, R11, R12) on every
// fixture Project in both Locales (story 6.6), built from the fixture export
// (story 6.1: R14). Runs on site-chromium, site-firefox and site-webkit
// against the built site; the shell, axe, fonts and motion checks run on
// every page through PAGES.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { LOCALES, type RichText, routePath } from "@portfolio/contracts";
import { tabKey } from "@e2e/support/keyboard";
import { reflowProblems } from "@e2e/support/reflow";
import {
  BILINGUAL_PROJECT,
  COMPLETE_PROJECT,
  ENGLISH_FALLBACK_NOTICE,
  FOCUS_COLOR,
  OWNER,
  PROJECTS,
  SITE_EXPORT,
  UI,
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

function paragraphs(doc: RichText): string[] {
  return doc.content.flatMap((p) => (p.content ? [p.content[0].text] : []));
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
    const ANCESTORS = [
      { name: ui.home, href: routePath({ kind: "home", locale }) },
    ];

    test.describe(`Project ${PATH}`, () => {
      test.describe("with JavaScript disabled (R9)", () => {
        test.use({ javaScriptEnabled: false });

        test("shows the level nav, title, summary, role and key outcomes (criterion 1)", async ({
          page,
        }) => {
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
            // Text exactly as authored; empty paragraphs are not rendered.
            await expect(section.locator("p")).toHaveText(paragraphs(body));
          }

          // The persistent footer's contact links (I/O matrix "JS disabled").
          const footer = page.getByRole("contentinfo");
          const hrefs = [OWNER.email, OWNER.github, OWNER.linkedin];
          for (const [index, name] of ui.channels.entries()) {
            const href = hrefs[index];
            const link = footer.getByRole("link", { name, exact: true });
            await expect(link).toBeVisible();
            await expect(link).toHaveAttribute("href", href);
          }
        });

        test("renders in design order (criterion 1)", async ({ page }) => {
          await page.goto(PATH);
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
            "footer",
          ]);
          // The H1 sits in the slim band, the first thing in main.
          await expect(
            page.locator("main > :first-child").getByRole("heading", {
              level: 1,
            }),
          ).toHaveCount(1);
          // Decorative §NN keys, hidden from assistive tech.
          await expect(
            page.locator('main section [aria-hidden="true"]', {
              hasText: /^§\d\d$/,
            }),
          ).toHaveText(["§01", "§02", "§03"]);
        });

        test("does not render the Evidence Label, technologies or period", async ({
          page,
        }) => {
          await page.goto(PATH);
          const text = await page.locator("body").innerText();
          expect(project.technologies.length).toBeGreaterThan(0);
          for (const technology of project.technologies) {
            expect(text).not.toContain(technology);
          }
          expect(project.period).toBeDefined();
          const { start, end } = project.period!;
          for (const year of [start.year, end?.year]) {
            if (year !== undefined) expect(text).not.toContain(String(year));
          }
          expect(text).not.toMatch(
            new RegExp(`\\b${project.evidenceLabel}\\b`, "i"),
          );
        });

        test("the breadcrumb is an ordered list with the current page marked (criterion 2)", async ({
          page,
        }) => {
          await page.goto(PATH);
          const breadcrumb = page.getByRole("navigation", {
            name: ui.breadcrumb,
          });
          const items = breadcrumb.locator(":scope > ol > li");
          await expect(items).toHaveCount(ANCESTORS.length + 1);

          // Every href is the addressing function's, and only ancestors link.
          const hrefs = await breadcrumb
            .getByRole("link")
            .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
          expect(hrefs).toEqual(ANCESTORS.map((a) => a.href));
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
            const walker = document.createTreeWalker(nav, NodeFilter.SHOW_TEXT);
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
            breadcrumb.locator('[aria-hidden="true"]', { hasText: /^L\d\s*$/ }),
          ).toHaveText(["L0", "L2"]);
        });
      });

      test("the keyboard reaches the Home link with a visible focus ring (R11)", async ({
        page,
        browserName,
      }) => {
        await page.goto(PATH);
        const home = page
          .getByRole("navigation", { name: ui.breadcrumb })
          .getByRole("link", { name: ui.home, exact: true });
        // Skip link, header identity, Contact, then the breadcrumb.
        for (let i = 0; i < 6; i++) {
          await page.keyboard.press(tabKey(browserName));
          if (await home.evaluate((el) => el === document.activeElement)) break;
        }
        await expect(home).toBeFocused();
        await expect(home).toBeInViewport({ ratio: 1 });
        const ring = await home.evaluate((el) => {
          const style = getComputedStyle(el);
          return {
            focusVisible: el.matches(":focus-visible"),
            outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
            offset: style.outlineOffset,
          };
        });
        expect(ring).toEqual({
          focusVisible: true,
          outline: `solid 2px ${FOCUS_COLOR}`,
          offset: "3px",
        });
      });

      for (const width of [320, 640]) {
        test(`reflows at ${width} CSS px without loss`, async ({ page }) => {
          // 640 CSS px is a 1280px window at 200% zoom; 320 at 400%.
          await page.setViewportSize({ width, height: 800 });
          await page.goto(PATH);
          expect(await reflowProblems(page)).toEqual([]);
        });
      }

      test("loads without fetch, XHR or cross-origin requests", async ({
        page,
        baseURL,
      }) => {
        const origin = new URL(baseURL!).origin;
        const requests: { url: string; type: string }[] = [];
        page.on("request", (request) =>
          requests.push({ url: request.url(), type: request.resourceType() }),
        );
        await page.goto(PATH, { waitUntil: "networkidle" });
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          PAGE.title,
        );

        expect(
          requests.filter((r) => r.type === "fetch" || r.type === "xhr"),
          "fetch and XHR requests",
        ).toEqual([]);
        expect(
          requests.filter(
            (r) => /^https?:/.test(r.url) && new URL(r.url).origin !== origin,
          ),
          "cross-origin requests",
        ).toEqual([]);
      });
    });
  }

test.describe("hostile rich text stays inert (criterion 2, R12)", () => {
  const PAGE = COMPLETE_PROJECT.locales.en;
  const PATH = routePath(PAGE.route);

  test("is shown literally, adds no element, attribute, link or dialog", async ({
    page,
  }) => {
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
    await expect(main.locator("script, img, a, iframe, object")).toHaveCount(0);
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
    expect(hrefs.filter((h) => !/^(\/|#|mailto:|https:)/.test(h))).toEqual([]);
    expect(dialogs, "dialogs").toEqual([]);
  });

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

    const built = readdirSync(path.join(OUT, locale, "work"), {
      withFileTypes: true,
    })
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

      test(`${PATH}: ${PAGE.fallback ? "shown" : "absent"}`, async ({
        page,
      }) => {
        await page.goto(PATH);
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

      test(`${PATH}: no empty element or placeholder text`, async ({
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
      });
    }
});
