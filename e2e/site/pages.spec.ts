// Public site pages: smoke, CSP and axe checks under the option-B CSP
// emulation of the static host (story 6.6). Every page on Chromium; the
// representative pages on Firefox and WebKit too (story 6.9). Header,
// Homepage and motion expectations live in header.spec.ts and motion.spec.ts
// beside this file; not-found pages in not-found.spec.ts.
import { expect, test } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import { captureCsp } from "@e2e/support/csp";
import { expectHealthyPage, hydrated } from "@e2e/support/page-health";
import { PAGES, isRepresentative, onEngines } from "./pages";

for (const { path, locale } of PAGES) {
  const engines = onEngines(isRepresentative(path));

  test.describe(`site ${path}`, () => {
    test(
      "loads healthy and hydrates under the emulated CSP with no violation or console error",
      engines,
      async ({ page }) => {
        const csp = await captureCsp(page);
        const consoleErrors: string[] = [];
        page.on("console", (message) => {
          if (message.type() === "error") consoleErrors.push(message.text());
        });
        await expectHealthyPage(page, path);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await hydrated(page);
        expect(new URL(page.url()).pathname, "no redirect").toBe(path);
        expect(await csp.delivered(), "emulated meta CSP").toBe(true);
        expect(await csp.violations(), "CSP violations").toEqual([]);
        expect(consoleErrors, "console errors").toEqual([]);
      },
    );

    test(
      "has no serious or critical axe violations",
      engines,
      async ({ page }) => {
        await page.goto(path);
        await expectNoBlockingViolations(page);
      },
    );
  });
}
