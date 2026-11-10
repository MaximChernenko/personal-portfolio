// CMS pages: smoke and axe checks on every engine project (cms-*).
// Under the DoD only public pages and critical CMS flows need all three
// engines; other CMS screens need one engine plus axe.
import { expect, test } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import { expectHealthyPage } from "@e2e/support/page-health";

const PAGES = [{ path: "/", lang: "en" }];

for (const { path, lang } of PAGES) {
  test.describe(`cms ${path}`, () => {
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
