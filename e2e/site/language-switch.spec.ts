// The Language Switch (story 6.7: R4, R10, R15, Owner Decisions 1, 2, 3, 6
// and 7) against the export under the static host's option-B CSP emulation
// (LOCAL only). The link attributes run on Chromium for every page and
// not-found body; the switch itself and its placement run on every engine
// (story 6.9). Axe and CSP hydration cover the switch through PAGES
// (pages.spec.ts) and the not-found bodies (not-found.spec.ts); tab order and
// link targets through header.spec.ts. Persistence rows of SP-7 are in
// locale-routing.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import { type Locale, routePath } from "@portfolio/contracts";
import {
  CROSS_ENGINE,
  ENGLISH_FALLBACK_NOTICE,
  adrPath,
  CASE_STUDY,
  LANGUAGE_GROUP,
  LANGUAGE_SWITCH,
  PAGES,
  contactButton,
  themeSwitch,
  PROJECTS,
  REPRESENTATIVE_NOT_FOUND,
  type SitePage,
  UI,
  storedLocale,
  switchListening,
} from "./pages";

const other = (locale: Locale): Locale => (locale === "en" ? "uk" : "en");

/** The same item in the other Locale; a not-found body has none (Decision 2). */
function expectedTarget({ path, locale }: SitePage): string {
  const project = [...PROJECTS, CASE_STUDY].find(
    (p) => routePath(p.locales[locale].route) === path,
  );
  if (project) return routePath(project.locales[other(locale)].route);
  // An ADR switches to the same ADR (story 14.2).
  const adr = CASE_STUDY.locales[locale].adrs.find(
    ({ number }) => adrPath(locale, number) === path,
  );
  if (adr) return adrPath(other(locale), adr.number);
  // The Work index, the Profile page (story 13.2) and the accessibility
  // statement (story 19.2) switch to themselves.
  for (const kind of ["work_index", "profile", "accessibility"] as const) {
    if (routePath({ kind, locale }) === path) {
      return routePath({ kind, locale: other(locale) });
    }
  }
  return routePath({ kind: "home", locale: other(locale) });
}

/** The switch, found by its accessible name in the target language. */
function languageSwitch(page: Page, target: Locale) {
  return page
    .getByRole("banner")
    .getByRole("link", { name: UI[target].languageSwitch.name, exact: true });
}

const CASES = [
  ...PAGES.map((page) => ({ ...page, status: 200 })),
  ...REPRESENTATIVE_NOT_FOUND.map((page) => ({ ...page, status: 404 })),
];

for (const { status, ...sitePage } of CASES) {
  const { path, locale } = sitePage;
  const target = other(locale);
  const href = expectedTarget(sitePage);

  test.describe(`switch on ${path}`, () => {
    test(`links to ${href}, named in ${target} (R4, R10)`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(status);
      // The current language is the document's.
      await expect(page.locator("html")).toHaveAttribute("lang", locale);

      const link = languageSwitch(page, target);
      await expect(link).toHaveCount(1);
      await expect(page.locator(LANGUAGE_SWITCH)).toHaveCount(1);
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("hreflang", target);
      await expect(link).toHaveAttribute("lang", target);
      await expect(link).not.toHaveAttribute("aria-label", /.*/);
      // The visible token is the link's own text; the rest of the name is
      // visually hidden DOM text, not an aria-label. The Menu's part of the
      // name is not drawn, so not in the name, outside the Menu (story 17.2).
      const parts = await link.evaluate((a) => ({
        token: a.firstChild?.textContent ?? "",
        hidden: [...a.querySelectorAll(".visually-hidden")].map(
          (el) => el.getBoundingClientRect().width,
        ),
      }));
      expect(parts).toEqual({
        token: UI[target].languageSwitch.token,
        hidden: [1, 0],
      });
      // Outside the Primary nav, after it.
      await expect(
        page
          .getByRole("navigation", { name: UI[locale].primaryNav })
          .locator(LANGUAGE_SWITCH),
      ).toHaveCount(0);

      const box = await link.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);

      // Beside it in a named group, always EN then УКР, the page's own
      // language: marked as current, and no control (story 19.2).
      const group = page
        .getByRole("banner")
        .getByRole("group", { name: UI[locale].language, exact: true });
      const current = group.locator("[aria-current]");
      await expect(current).toHaveText(UI[locale].languageSwitch.name);
      await expect(current).toHaveAttribute("aria-current", "true");
      await expect(current).toHaveAttribute("lang", locale);
      expect(
        await group.evaluate((element) =>
          [...element.children].map((child) => [
            child.getAttribute("lang"),
            child.tagName,
          ]),
        ),
      ).toEqual([
        ["en", locale === "en" ? "SPAN" : "A"],
        ["uk", locale === "uk" ? "SPAN" : "A"],
      ]);

      const target200 = await page.request.get(href);
      expect(target200.status(), href).toBe(200);
    });
  });
}

// I/O matrix "Same item": every Project in /en/ switches to its /uk/ page,
// which shows the notice if and only if the render model marks it fallback.
for (const project of PROJECTS) {
  const from = routePath(project.locales.en.route);
  const to = routePath(project.locales.uk.route);

  test(
    `УКР on ${from} opens ${to} and stores uk`,
    CROSS_ENGINE,
    async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.goto(from);
      await switchListening(page);
      await languageSwitch(page, "uk").click();
      await page.waitForURL((url) => url.pathname === to);
      await expect(page.locator("html")).toHaveAttribute("lang", "uk");
      expect(await storedLocale(page)).toBe("uk");
      await expect(
        page
          .getByRole("note")
          .filter({ hasText: ENGLISH_FALLBACK_NOTICE.text }),
      ).toHaveCount(project.locales.uk.fallback ? 1 : 0);
      expect(pageErrors).toEqual([]);
    },
  );
}

test("forced colours keep the current language marked (story 19.2)", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/en/");
  const fills = await page
    .locator(LANGUAGE_GROUP)
    .evaluate((group) =>
      [...group.children].map((each) => getComputedStyle(each).backgroundColor),
    );
  expect(fills[0]).not.toBe(fills[1]);
});

test.describe("placement (Decision 3)", () => {
  test(
    "from bp-medium: one header row, 8px after Contact",
    CROSS_ENGINE,
    async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto("/en/");
      const contact = await contactButton(page, "en").boundingBox();
      const link = await page.locator(LANGUAGE_GROUP).boundingBox();
      expect(Math.round(link!.x - (contact!.x + contact!.width))).toBe(8);
      expect(Math.round(link!.y + link!.height / 2)).toBe(
        Math.round(contact!.y + contact!.height / 2),
      );
      expect(Math.round(link!.width)).toBe(88);
    },
  );

  test(
    "at 320px: header row 2, before the Theme switch that ends it",
    CROSS_ENGINE,
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto("/uk/");
      const header = (await page.getByRole("banner").boundingBox())!;
      const contact = (await contactButton(page, "uk").boundingBox())!;
      const link = (await page.locator(LANGUAGE_GROUP).boundingBox())!;
      const theme = (await themeSwitch(page, "uk").boundingBox())!;
      // Below row 1; the Theme switch (story 17.1) 8px after it, at the inline
      // end of the same content edge as Contact.
      expect(link.y).toBeGreaterThanOrEqual(contact.y + contact.height);
      expect(Math.round(theme.x - (link.x + link.width))).toBe(8);
      expect(Math.round(theme.x + theme.width)).toBe(
        Math.round(contact.x + contact.width),
      );
      expect(link.y + link.height).toBeLessThanOrEqual(
        header.y + header.height,
      );
      const target = (await languageSwitch(page, "en").boundingBox())!;
      expect(Math.round(target.width)).toBeGreaterThanOrEqual(44);
      expect(Math.round(target.height)).toBeGreaterThanOrEqual(44);
    },
  );
});
