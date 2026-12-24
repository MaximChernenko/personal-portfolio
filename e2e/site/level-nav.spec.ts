// The breadcrumb's shared layout (LevelNav) on a Project page and its ADR
// page, with a short and a long Project title: a site label or an ADR id is
// one whole line however long the title beside it, the title takes the rest
// and wraps between words, and the strip is no taller than the title's lines.
// The titles are put into the built pages: the layout does not depend on the
// text, and the fixture's own titles are short.
import { expect, test, type Locator } from "@playwright/test";
import { LOCALES } from "@portfolio/contracts";
import { hydrated } from "@e2e/support/page-health";
import { setLayoutSize } from "@e2e/support/viewport";
import { reflowProblems } from "@e2e/support/reflow";
import { UI } from "./pages";

const TITLES = {
  en: {
    short: "Portfolio CMS",
    long: "Modernizing a legacy commerce platform for a global logistics company with accessible interfaces and a documented migration path",
  },
  uk: {
    short: "Портфоліо CMS",
    long: "Модернізація застарілої платформи електронної комерції для міжнародної логістичної компанії з доступними інтерфейсами",
  },
} as const;

/** DESIGN.md `space.level-strip`. */
const STRIP = 34;

/** The strip's height, and each visible cell's lines and split words. */
const measure = (nav: Locator) =>
  nav.evaluate((element) => {
    const range = document.createRange();
    const cells = [...element.querySelectorAll("li")]
      .filter((cell) => cell.offsetWidth > 0)
      .map((cell) => {
        const tops = new Set<number>();
        const split: string[] = [];
        const texts = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        for (let node = texts.nextNode(); node; node = texts.nextNode()) {
          if (node.parentElement!.getClientRects().length === 0) continue;
          for (const word of node.textContent!.matchAll(/\S+/g)) {
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            const rows = new Set(
              [...range.getClientRects()].map(({ top }) => Math.round(top)),
            );
            rows.forEach((top) => tops.add(top));
            // A line may break after a hyphen: "ADR-" and "001" would still
            // be two rows of one word.
            if (rows.size > 1) split.push(word[0]);
          }
        }
        return {
          title: cell.querySelector("[lang]") !== null,
          lines: tops.size,
          split,
        };
      });
    return { height: element.getBoundingClientRect().height, cells };
  });

for (const locale of LOCALES) {
  for (const [kind, path] of [
    ["Project", `/${locale}/work/fixture-case-study/`],
    ["ADR", `/${locale}/work/fixture-case-study/adr/1/`],
  ] as const) {
    test(`the ${kind} breadcrumb in ${locale}: short cells stay whole beside any title @cross-engine`, async ({
      page,
    }) => {
      await page.goto(path);
      // Hydration would find a title edited before it and render the page
      // again, taking the measured breadcrumb away.
      await hydrated(page);
      await page.evaluate(() => document.fonts.ready);
      const nav = page.getByRole("navigation", { name: UI[locale].breadcrumb });
      const title = nav.locator("li [lang]");
      await expect(title).toHaveCount(1);
      for (const [length, text] of Object.entries(TITLES[locale])) {
        await title.evaluate((element, value) => {
          element.textContent = value;
        }, text);
        for (const width of [320, 720, 1280]) {
          await setLayoutSize(page, { width, height: 800 });
          const at = `${length} title, ${width}px`;
          const { height, cells } = await measure(nav);
          expect(cells, at).toHaveLength(
            width < 720 ? 2 : kind === "ADR" ? 4 : 3,
          );
          for (const cell of cells) {
            expect(cell.split, at).toEqual([]);
            if (!cell.title) expect(cell.lines, at).toBe(1);
          }
          const { lines } = cells.find((cell) => cell.title)!;
          if (length === "short") expect(lines, at).toBe(1);
          else expect(lines, at).toBeGreaterThan(1);
          // One line keeps the minimum; each further one adds one line.
          expect(height, at).toBeLessThanOrEqual(
            Math.max(STRIP, lines * 17 + 13),
          );
          expect(await reflowProblems(page), at).toEqual([]);
        }
      }
    });
  }
}
