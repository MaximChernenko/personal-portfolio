// Interactive states (story 17.2; DESIGN.md "Interactive states"), one
// representative control of each public family in each theme: hover and press
// show and move nothing, hover alone eases, a persistent state outlives both,
// and a tap leaves no hover behind. The tones are tested in
// tooling/token-contrast.test.mjs; the CMS's families in
// e2e/cms/states.spec.ts.
import { expect, test } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { tokens } from "@portfolio/public-ui/tokens";
import { expectStates } from "@e2e/support/states";
import { rgb } from "@e2e/support/theme";
import { CASE_STUDY, CROSS_ENGINE, UI, contactButton } from "./pages";

const ui = UI.en;

for (const colorScheme of ["dark", "light"] as const) {
  test(`every family answers hover and press in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/en/work/");
    const banner = page.getByRole("banner");
    const contact = contactButton(page, "en");
    await contact.waitFor();
    await expectStates(page, {
      "header cell": banner.getByRole("link", { name: ui.profile }),
      "current cell": banner.getByRole("link", { name: ui.work, exact: true }),
      secondary: contact,
      language: banner.locator("[data-language-switch]"),
      theme: banner.getByRole("button", { name: ui.themeSwitch }),
      identity: banner.getByRole("link", { name: ui.name }),
      breadcrumb: page
        .getByRole("navigation", { name: ui.breadcrumb })
        .getByRole("link")
        .first(),
      "linked title": page
        .getByRole("main")
        .getByRole("heading", { level: 2 })
        .first()
        .getByRole("link"),
      "data link": page.getByRole("contentinfo").getByRole("link").first(),
    });
    await page.goto("/en/");
    await contact.click();
    await expectStates(page, {
      "expanded, still inverted": contact,
      primary: page
        .getByRole("main")
        .getByRole("link", { name: new RegExp(`^${ui.readCaseStudy}`) }),
      "ADR port": page
        .getByRole("main")
        .getByRole("link", { name: /ADR-001/ })
        .first(),
    });
  });
}

test("hover eases in and out; press and a theme switch are immediate", async ({
  page,
}) => {
  await page.goto("/en/");
  const contact = contactButton(page, "en");
  await contact.waitFor();
  const hovered = () =>
    contact.evaluate((el) =>
      Number(getComputedStyle(el).getPropertyValue("--hover")),
    );
  // Held at its first frame, to look at the state between.
  await page.evaluate(() => {
    document.addEventListener("transitionrun", (event) => {
      for (const animation of (event.target as Element).getAnimations()) {
        animation.pause();
      }
    });
  });
  const fill = () =>
    contact.evaluate((el) => getComputedStyle(el, "::after").backgroundColor);
  const rest = await fill();
  await contact.hover();
  await expect
    .poll(() => contact.evaluate((el) => el.getAnimations().length))
    .toBe(1);
  expect(await hovered()).toBeLessThan(1);
  await page.mouse.down();
  const pressed = await fill();
  expect(pressed).not.toBe(rest);
  // Only the hover's number is animated.
  const animated = () =>
    contact.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((each) => (each as CSSTransition).transitionProperty),
    );
  expect(await animated()).toEqual(["--hover"]);
  await page.mouse.move(0, 0);
  await page.mouse.up();

  // Out again: it eases too, and nothing else does.
  await page.evaluate(() =>
    document.getAnimations().forEach((animation) => animation.finish()),
  );
  await contact.hover();
  await page.evaluate(() =>
    document.getAnimations().forEach((animation) => animation.finish()),
  );
  expect(await hovered()).toBe(1);
  await page.mouse.move(0, 0);
  await expect.poll(animated).toEqual(["--hover"]);
  expect(await hovered()).toBeGreaterThan(0);

  // The theme, switched under a hover: the new colours at once.
  await page.evaluate(() =>
    document.getAnimations().forEach((animation) => animation.finish()),
  );
  const dark = await fill();
  expect(
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
      return document.getAnimations().length;
    }),
  ).toBe(0);
  expect(await fill()).not.toBe(dark);
});

test("the section row's stations answer on a phone, where their titles are hidden", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(routePath(CASE_STUDY.locales.en.route));
  const nav = page.getByRole("main").getByRole("navigation").first();
  await expect(nav.locator("[aria-current]")).toHaveCount(1);
  await expectStates(page, {
    station: nav.getByRole("link").nth(2),
    "current station": nav.locator("[aria-current]"),
  });
});

test(
  "an arrow goes ahead with its link's hover, focus and press, and leaves two ticks",
  CROSS_ENGINE,
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/en/work/");
    const link = page
      .getByRole("main")
      .getByRole("heading", { level: 2 })
      .first()
      .getByRole("link");
    const arrow = () =>
      link.locator("svg").evaluate((svg) => {
        const [trail, mark] = [...svg.querySelectorAll("path")];
        return {
          ahead: new DOMMatrix(getComputedStyle(mark!).transform).e,
          ticks: Number(getComputedStyle(trail!).opacity),
          box: Math.round(svg.getBoundingClientRect().x),
        };
      });
    const rest = await arrow();
    expect(rest).toMatchObject({ ahead: 0, ticks: 0 });
    const gone = { ahead: 5, ticks: 1, box: rest.box };
    await link.hover();
    expect(await arrow()).toEqual(gone);
    await page.mouse.move(0, 0);
    expect(await arrow()).toEqual(rest);
    await page.keyboard.press("Shift");
    await link.focus();
    expect(await arrow()).toEqual(gone);
  },
);

test(
  "scrollbars take the theme's colours; forced colours keep the system's",
  CROSS_ENGINE,
  async ({ page, browserName }) => {
    for (const colorScheme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/en/");
      const thumb = rgb(tokens.colors[`${colorScheme}-line-strong`]);
      const styles = () =>
        page.evaluate(() => {
          const root = document.documentElement;
          return {
            standard: getComputedStyle(root).scrollbarColor,
            shaped: getComputedStyle(root, "::-webkit-scrollbar-thumb")
              .backgroundColor,
          };
        });
      const { standard, shaped } = await styles();
      if (browserName === "firefox") expect(standard).toContain(thumb);
      if (browserName === "chromium") {
        // The standard property would switch the shaped one off.
        expect(standard).toBe("auto");
        expect(shaped).toBe(thumb);
        // A low window (400% zoom): the system's own shape, in our colours.
        await page.setViewportSize({ width: 320, height: 180 });
        expect((await styles()).standard).toContain(thumb);
        await page.setViewportSize({ width: 1280, height: 720 });
      }
    }
    await page.emulateMedia({ forcedColors: "active" });
    expect(
      await page.evaluate(
        () => getComputedStyle(document.documentElement).scrollbarColor,
      ),
    ).toMatch(/^(auto|undefined)?$/);
  },
);

test.describe("on a touch screen", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 360, height: 640 },
  });

  test("no hover style stays after a tap", async ({ page }) => {
    await page.goto("/en/");
    const contact = contactButton(page, "en");
    await contact.waitFor();
    const look = () =>
      contact.evaluate((el) => [
        getComputedStyle(el).getPropertyValue("--hover"),
        getComputedStyle(el, "::before").backgroundColor,
        getComputedStyle(el, "::after").backgroundColor,
      ]);
    const rest = await look();
    // Open, then closed again.
    await contact.tap();
    await expect(contact).toHaveAttribute("aria-expanded", "true");
    await contact.tap();
    await expect(contact).toHaveAttribute("aria-expanded", "false");
    // The press itself ends a moment after the finger lifts.
    await expect.poll(look).toEqual(rest);
  });
});
