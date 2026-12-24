// The reader's font size (WCAG 2.2 SC 1.4.4; story 17.2): with the root at
// 200% every text grows with it, on every page type, and nothing is lost at 320
// and 1280. (Browser zoom scales everything by itself.) The CMS has the same
// check in e2e/cms/text-size.spec.ts; both use the type tokens' rem sizes.
import { expect, test } from "@playwright/test";
import { hydrated } from "@e2e/support/page-health";
import { reflowProblems } from "@e2e/support/reflow";
import { enlargeText, textThatDoesNotGrow } from "@e2e/support/text-size";
import { NOT_FOUND, PAGES, onEngines } from "./pages";

for (const { path } of [...PAGES, NOT_FOUND[2]!]) {
  test(
    `${path}: at 200% every text grows and nothing is lost`,
    onEngines(path === "/uk/"),
    async ({ page }) => {
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await hydrated(page);
        await page.evaluate(() => document.fonts.ready);
        const grown = await textThatDoesNotGrow(page, () => enlargeText(page));
        expect(grown, `${width}px`).toEqual([]);
        expect(await reflowProblems(page), `${width}px`).toEqual([]);
      }
    },
  );
}
