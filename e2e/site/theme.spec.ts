// The public site's themes (story 17.1, FR-38): the first paint, the Theme
// switch, and what an open page follows. The script and the store have unit
// tests for every storage and system case (apps/site/app/theme-head-script,
// packages/public-ui/src/theme); here is what needs a browser.
import { expect, test, type Page } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { captureCsp } from "@e2e/support/csp";
import { tabKey } from "@e2e/support/keyboard";
import { hydrated } from "@e2e/support/page-health";
import {
  expectTheme,
  GROUND,
  otherTheme,
  sampleGround,
  storedTheme,
  storeTheme,
} from "@e2e/support/theme";
import {
  adrPath,
  CASE_STUDY,
  COMPLETE_PROJECT,
  CROSS_ENGINE,
  LANGUAGE_SWITCH,
  PAGES,
  REPRESENTATIVE_NOT_FOUND,
  isRepresentative,
  onEngines,
  themeSwitch,
} from "./pages";

const NOT_FOUND_PATHS = REPRESENTATIVE_NOT_FOUND.map(({ path }) => path);

for (const path of [...PAGES.map((page) => page.path), ...NOT_FOUND_PATHS]) {
  test.describe(`first paint of ${path}`, () => {
    for (const theme of ["light", "dark"] as const) {
      test(
        `${theme}: from the system, then as a choice against it, loaded and reloaded`,
        onEngines(isRepresentative(path) || NOT_FOUND_PATHS.includes(path)),
        async ({ page }) => {
          const csp = await captureCsp(page);
          const grounds = await sampleGround(page);
          await page.emulateMedia({ colorScheme: theme });
          await page.goto(path);
          expect(await grounds(), "system").toEqual([GROUND[theme]]);
          await hydrated(page);
          await expectTheme(page, theme);
          // The button's state, corrected once hydrated.
          await expect(
            page.locator("header button[aria-pressed]"),
          ).toHaveAttribute("aria-pressed", String(theme === "dark"));
          expect(await storedTheme(page), "never written").toBeNull();

          await page.evaluate((t) => localStorage.setItem("theme", t), theme);
          await page.emulateMedia({ colorScheme: otherTheme(theme) });
          await page.goto(path);
          expect(await grounds(), "stored").toEqual([GROUND[theme]]);
          await page.reload();
          expect(await grounds(), "reloaded").toEqual([GROUND[theme]]);
          await expectTheme(page, theme);
          expect(await csp.violations()).toEqual([]);
        },
      );
    }
  });
}

/** Where the page is, to see that nothing moves. */
const layout = (page: Page) =>
  page.evaluate(() => ({
    scroll: window.scrollY,
    height: document.documentElement.scrollHeight,
    boxes: [...document.querySelectorAll("header, h1, main, footer")].map(
      (element) => element.getBoundingClientRect().toJSON(),
    ),
  }));

test(
  "the switch changes the theme in place by mouse and keyboard, and the choice survives navigation, reload and a Locale change",
  CROSS_ENGINE,
  async ({ page, browserName }) => {
    const path = routePath(COMPLETE_PROJECT.locales.en.route);
    await page.goto(path);
    await hydrated(page);
    const button = themeSwitch(page, "en");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => {
      (window as unknown as { __same: boolean }).__same = true;
    });
    await page.evaluate(() => window.scrollTo(0, 10));
    const before = await layout(page);

    // A real press: a locator click could scroll the page first.
    const box = (await button.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expectTheme(page, "light");
    await expect(button).toHaveAttribute("aria-pressed", "false");
    expect(await layout(page)).toEqual(before);
    expect(await storedTheme(page)).toBe("light");

    // By keyboard: focus stays on the control, with the theme's own ring.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator(LANGUAGE_SWITCH).focus();
    await page.keyboard.press(tabKey(browserName));
    await expect(button).toBeFocused();
    for (const [key, theme] of [
      ["Enter", "dark"],
      ["Space", "light"],
    ] as const) {
      await page.keyboard.press(key);
      await expectTheme(page, theme);
      await expect(button).toBeFocused();
      await expect(button).toHaveAttribute(
        "aria-pressed",
        String(theme === "dark"),
      );
    }
    expect(
      await page.evaluate(
        () => (window as unknown as { __same?: boolean }).__same,
      ),
      "no reload",
    ).toBe(true);

    await page.reload();
    await expectTheme(page, "light");
    await page.goto(routePath({ kind: "work_index", locale: "en" }));
    await expectTheme(page, "light");
    await page.locator(LANGUAGE_SWITCH).click();
    await page.waitForURL(/\/uk\/work\/$/);
    await expectTheme(page, "light");
    await expect(themeSwitch(page, "uk")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  },
);

for (const [name, path] of [
  ["Homepage", "/en/"],
  ["case study", routePath(CASE_STUDY.locales.en.route)],
  ["ADR page", adrPath("en", 1)],
] as const)
  test(`on the ${name} no element moves or changes size: the frame is wider in Light, its content's inset is not`, async ({
    page,
  }) => {
    await page.goto(path);
    await hydrated(page);
    const boxes = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("body *")].map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return `${element.tagName}.${element.getAttribute("class")} ${x} ${y} ${width} ${height}`;
        }),
      );
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 });
      const before = await boxes();
      const theme = await page.locator("html").getAttribute("data-theme");
      await themeSwitch(page, "en").click();
      await expectTheme(page, theme === "dark" ? "light" : "dark");
      expect(await boxes()).toEqual(before);
    }
  });

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("a tap switches the theme", async ({ page }) => {
    await page.goto("/uk/");
    await hydrated(page);
    await themeSwitch(page, "uk").tap();
    await expectTheme(page, "light");
  });
});

test(
  "Back shows the theme chosen on the next page",
  CROSS_ENGINE,
  async ({ page }) => {
    await page.goto("/en/");
    await hydrated(page);
    await expectTheme(page, "dark");
    await page.goto("/en/profile/");
    await hydrated(page);
    await themeSwitch(page, "en").click();
    await expectTheme(page, "light");
    await page.goBack();
    await page.waitForURL(/\/en\/$/);
    await expectTheme(page, "light");
    await expect(themeSwitch(page, "en")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  },
);

test("an open page follows the system until a choice is made, and a choice made in another tab", async ({
  page,
  context,
}) => {
  await page.goto("/en/");
  await hydrated(page);
  await page.emulateMedia({ colorScheme: "light" });
  await expectTheme(page, "light");
  await expect(themeSwitch(page, "en")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(await storedTheme(page)).toBeNull();

  const other = await context.newPage();
  await other.goto("/en/profile/");
  await hydrated(other);
  await expectTheme(other, "dark");
  await themeSwitch(other, "en").click();
  await themeSwitch(other, "en").click();
  await expectTheme(page, "dark");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.emulateMedia({ colorScheme: "light" });
  await expectTheme(page, "dark");
});

test("a stored uk and light: / redirects once, then paints Light only", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("locale", "uk"));
  await storeTheme(page, "light");
  const grounds = await sampleGround(page);
  const documents: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "document")
      documents.push(new URL(request.url()).pathname);
  });
  await page.goto("/");
  await page.waitForURL(/\/uk\/$/);
  expect(await grounds()).toEqual([GROUND.light]);
  expect(documents).toEqual(["/", "/uk/"]);
});

test("without storage the system theme shows, and the switch still works for the page", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    });
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en/");
  await hydrated(page);
  await expectTheme(page, "light");
  await themeSwitch(page, "en").click();
  await expectTheme(page, "dark");
  expect(errors).toEqual([]);
});

test.describe("with JavaScript disabled", () => {
  test.use({ javaScriptEnabled: false });

  for (const theme of ["light", "dark"] as const) {
    test(
      `a ${theme} system gets the ${theme} page, with no switch`,
      CROSS_ENGINE,
      async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme });
        await page.goto("/en/");
        await expect(page.locator("body")).toHaveCSS(
          "background-color",
          GROUND[theme],
        );
        await expect(themeSwitch(page, "en")).toHaveCount(0);
        await expect(
          page.getByText("Dark theme").filter({ visible: true }),
        ).toHaveCount(0);
      },
    );
  }
});
