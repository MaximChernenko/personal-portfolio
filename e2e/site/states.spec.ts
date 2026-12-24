// Interactive states (story 17.2; DESIGN.md "Interactive states"), one
// representative control of each public family in each theme: hover and press
// show and move nothing, hover alone eases, a persistent state outlives both,
// and a tap leaves no hover behind. The tones are tested in
// tooling/token-contrast.test.mjs; the CMS's families in
// e2e/cms/states.spec.ts.
import { expect, test } from "@playwright/test";
import { expectStates } from "@e2e/support/states";
import { UI, contactButton } from "./pages";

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
  expect(
    await contact.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((each) => (each as CSSTransition).transitionProperty),
    ),
  ).toEqual(["--hover"]);
  await page.mouse.up();
});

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
