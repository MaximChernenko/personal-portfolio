// The downloadable CV on the public site (story 20.3; FR-44): the one control
// on the Homepage and the Profile page of each Locale, and the exact file
// behind it. The release's response headers are in
// tooling/site-release/release.test.mjs, the pages without a CV in the build
// test (invalid-export.test.ts), and the path from an upload to a published
// page in e2e/cms/profile.spec.ts. Axe runs through PAGES.
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { LOCALES, routePath, type Locale } from "@portfolio/contracts";
import { reflowProblems } from "@e2e/support/reflow";
import { UI } from "./pages";

const FILE = readFileSync(
  path.resolve(__dirname, "../../apps/site/fixtures/media/cv.pdf"),
);
const NAME: Readonly<Record<Locale, string>> = {
  en: "Download CV PDF, 1 KB",
  uk: "Завантажити CV PDF, 1 КБ англійською",
};

const control = (page: Page, locale: Locale) =>
  page.getByRole("main").getByRole("link", { name: NAME[locale], exact: true });

for (const locale of LOCALES) {
  for (const kind of ["home", "profile"] as const) {
    const url = routePath({ kind, locale });
    test(`${url} offers the CV once, in both themes, and it is the published file`, async ({
      page,
    }) => {
      for (const colorScheme of ["dark", "light"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.goto(url);
        await expect(page.locator('a[href="/cv.pdf"]')).toHaveCount(1);
        const link = control(page, locale);
        await expect(link).toBeVisible();
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          link.click(),
        ]);
        expect(download.suggestedFilename()).toBe("Maksym-Chernenko-CV.pdf");
        expect(readFileSync(await download.path()).equals(FILE)).toBe(true);
        expect(new URL(page.url()).pathname).toBe(url);
      }
    });
  }

  test(`/${locale}/: the CV follows View work, on a 320px page too`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/`);
    const work = page
      .getByRole("main")
      .getByRole("link", { name: UI[locale].viewWork, exact: true });
    await work.focus();
    await page.keyboard.press("Tab");
    await expect(control(page, locale)).toBeFocused();
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await reflowProblems(page)).toEqual([]);
    const { height } = (await control(page, locale).boundingBox())!;
    expect(height).toBeGreaterThanOrEqual(44);
  });
}
