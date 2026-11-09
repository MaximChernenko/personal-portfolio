// Public site pages: smoke and axe checks on every engine project (site-*).
// Story 6.4 adds its pages and page-specific expectations here.
import { expect, test } from "@playwright/test";
import { expectNoBlockingViolations } from "../support/axe";
import { expectHealthyPage } from "../support/page-health";

const PAGES = [{ path: "/", lang: "en" }];

for (const { path, lang } of PAGES) {
  test.describe(`site ${path}`, () => {
    test("loads healthy", async ({ page }) => {
      await expectHealthyPage(page, path);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
    });

    test("has no serious or critical axe violations", async ({ page }) => {
      await page.goto(path);
      await expectNoBlockingViolations(page);
    });
  });
}
