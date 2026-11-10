// Public site pages: smoke and axe checks on every engine project (site-*).
// Header, Homepage and motion expectations live in header.spec.ts and
// motion.spec.ts beside this file.
import { expect, test } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import { expectHealthyPage } from "@e2e/support/page-health";
import { PAGES } from "./pages";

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
