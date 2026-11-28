// The Language Switch (story 6.7: R4, R10, R15, Owner Decisions 1, 2, 3, 6
// and 7). Runs on site-chromium, site-firefox and site-webkit against the
// export under the static host's option-B CSP emulation (LOCAL only). Axe and
// CSP hydration cover the switch through PAGES (pages.spec.ts) and the
// not-found bodies (not-found.spec.ts); tab order and link targets through
// header.spec.ts. Persistence rows of SP-7 are in locale-routing.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import { type Locale, routePath } from "@portfolio/contracts";
import { tabKey } from "@e2e/support/keyboard";
import {
  ENGLISH_FALLBACK_NOTICE,
  FOCUS_COLOR,
  LANGUAGE_SWITCH,
  NOT_FOUND,
  PAGES,
  PROJECTS,
  type SitePage,
  UI,
  storedLocale,
  switchListening,
} from "./pages";

const other = (locale: Locale): Locale => (locale === "en" ? "uk" : "en");

/** The same item in the other Locale; a not-found body has none (Decision 2). */
function expectedTarget({ path, locale }: SitePage): string {
  const project = PROJECTS.find(
    (p) => routePath(p.locales[locale].route) === path,
  );
  return routePath(
    project
      ? project.locales[other(locale)].route
      : { kind: "home", locale: other(locale) },
  );
}

/** The switch, found by its accessible name in the target language. */
function languageSwitch(page: Page, target: Locale) {
  return page
    .getByRole("banner")
    .getByRole("link", { name: UI[target].languageSwitch.name, exact: true });
}

const CASES = [
  ...PAGES.map((page) => ({ ...page, status: 200 })),
  ...NOT_FOUND.map((page) => ({ ...page, status: 404 })),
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
      // visually hidden DOM text, not an aria-label.
      const parts = await link.evaluate((a) => ({
        token: a.firstChild?.textContent ?? "",
        hidden: [...a.querySelectorAll(".visually-hidden")].map(
          (el) => el.getBoundingClientRect().width,
        ),
      }));
      expect(parts).toEqual({
        token: UI[target].languageSwitch.token,
        hidden: [1],
      });
      // Outside the Primary nav, after it.
      await expect(
        page
          .getByRole("navigation", { name: UI[locale].primaryNav })
          .locator(LANGUAGE_SWITCH),
      ).toHaveCount(0);

      const box = await link.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(56);

      const target200 = await page.request.get(href);
      expect(target200.status(), href).toBe(200);
    });

    test("is reached by Tab after Contact, with the focus ring", async ({
      page,
      browserName,
    }) => {
      await page.goto(path);
      const link = languageSwitch(page, target);
      const contact = page
        .getByRole("banner")
        .getByRole("link", { name: UI[locale].contact });
      // Skip link, identity, Contact, then the switch.
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press(tabKey(browserName));
        if (i === 2) await expect(contact).toBeFocused();
      }
      await expect(link).toBeFocused();
      await expect(link).toBeInViewport({ ratio: 1 });
      const ring = await link.evaluate((el) => {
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
  });
}

// I/O matrix "Same item": every Project in /en/ switches to its /uk/ page,
// which shows the notice if and only if the render model marks it fallback.
for (const project of PROJECTS) {
  const from = routePath(project.locales.en.route);
  const to = routePath(project.locales.uk.route);

  test(`УКР on ${from} opens ${to} and stores uk`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(from);
    await switchListening(page);
    await languageSwitch(page, "uk").click();
    await page.waitForURL((url) => url.pathname === to);
    await expect(page.locator("html")).toHaveAttribute("lang", "uk");
    expect(await storedLocale(page)).toBe("uk");
    await expect(
      page.getByRole("note").filter({ hasText: ENGLISH_FALLBACK_NOTICE.text }),
    ).toHaveCount(project.locales.uk.fallback ? 1 : 0);
    expect(pageErrors).toEqual([]);
  });
}

test.describe("placement (Decision 3)", () => {
  test("from bp-medium: one header row, 8px after Contact", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/en/");
    const contact = await page
      .getByRole("banner")
      .getByRole("link", { name: UI.en.contact })
      .boundingBox();
    const link = await languageSwitch(page, "uk").boundingBox();
    expect(Math.round(link!.x - (contact!.x + contact!.width))).toBe(8);
    expect(Math.round(link!.y + link!.height / 2)).toBe(
      Math.round(contact!.y + contact!.height / 2),
    );
    expect(Math.round(link!.width)).toBeGreaterThanOrEqual(56);
  });

  for (const width of [320, 360, 390]) {
    test(`at ${width}px: the end of header row 2`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/uk/");
      const header = (await page.getByRole("banner").boundingBox())!;
      const contact = (await page
        .getByRole("banner")
        .getByRole("link", { name: UI.uk.contact })
        .boundingBox())!;
      const link = (await languageSwitch(page, "en").boundingBox())!;
      // Below row 1, at the inline end of the same content edge as Contact.
      expect(link.y).toBeGreaterThanOrEqual(contact.y + contact.height);
      expect(Math.round(link.x + link.width)).toBe(
        Math.round(contact.x + contact.width),
      );
      expect(link.y + link.height).toBeLessThanOrEqual(
        header.y + header.height,
      );
      expect(Math.round(link.width)).toBeGreaterThanOrEqual(48);
      expect(Math.round(link.height)).toBeGreaterThanOrEqual(44);
    });
  }
});
