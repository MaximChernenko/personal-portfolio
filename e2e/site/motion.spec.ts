// Motion (EXPERIENCE.md Motion; story 6.4, R7; story 17.2): the only motion any
// element or ::before/::after computes is the hover ease and what opens and
// closes (the Contact panel, the compact header and its Menu), and none at all
// under reduced motion. The style lint (`pnpm lint:motion`) catches
// declarations in every style file; this proves the result in each engine,
// including styles that come from anywhere else, on one Homepage and one
// Project page with the English Fallback notice (story 6.9). The CMS's:
// e2e/cms/motion.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { tabKey } from "@e2e/support/keyboard";
import { COMPLETE_PROJECT, CROSS_ENGINE, contactButton } from "./pages";

const computedMotion = (page: Page) =>
  page.evaluate(() => {
    const animations: { element: string; name: string; duration: string }[] =
      [];
    const transitions: string[] = [];
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${
        el.classList.length > 0 ? `.${[...el.classList].join(".")}` : ""
      }`;
    for (const el of document.querySelectorAll("*")) {
      for (const pseudo of [null, "::before", "::after"]) {
        const style = getComputedStyle(el, pseudo);
        const element = `${name(el)}${pseudo ?? ""}`;
        if (style.animationName !== "none") {
          animations.push({
            element,
            name: style.animationName,
            duration: style.animationDuration,
          });
        }
        if (
          style.transitionDuration
            .split(",")
            .some((value) => parseFloat(value) !== 0)
        ) {
          transitions.push(
            `${element}: ${style.transitionProperty} ${style.transitionDuration}`,
          );
        }
      }
    }
    return { animations, transitions };
  });

/** What may move: the hover ease, and what opens and closes (in, away). */
const ALLOWED = [
  /: --hover 0\.12s$/,
  /: opacity, transform 0\.16s(, 0\.16s)?$/,
  /: opacity, transform, display 0\.12s(, 0\.12s, 0\.12s)?$/,
];

for (const [path, locale] of [
  ["/", "en"],
  [routePath(COMPLETE_PROJECT.locales.uk.route), "uk"],
] as const) {
  test(
    `${path} computes only the named motion, and none under reduced motion`,
    CROSS_ENGINE,
    async ({ page }) => {
      await page.goto(path);
      // At rest, before anything has opened: nothing but the hover ease.
      const contact = contactButton(page, locale);
      await contact.waitFor();
      const rest = await computedMotion(page);
      expect(rest.animations).toEqual([]);
      expect(rest.transitions.length).toBeGreaterThan(0);
      for (const each of rest.transitions) expect(each).toMatch(ALLOWED[0]!);

      await contact.click();
      const { animations, transitions } = await computedMotion(page);
      expect(animations).toEqual([]);
      expect(transitions.length).toBe(rest.transitions.length + 1);
      for (const each of transitions) {
        expect(
          ALLOWED.some((allowed) => allowed.test(each)),
          each,
        ).toBe(true);
      }

      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(await computedMotion(page)).toEqual({
        animations: [],
        transitions: [],
      });
    },
  );
}

test(
  "a closed Contact panel is closed at once: focus is back, and what still fades takes no key",
  CROSS_ENGINE,
  async ({ page, browserName }) => {
    await page.goto("/en/");
    const contact = contactButton(page, "en");
    await contact.waitFor();
    await contact.focus();
    await page.keyboard.press("Enter");
    const panel = page.locator("#contact-panel-wide");
    await expect(panel).toHaveCSS("opacity", "1");
    await page.keyboard.press(tabKey(browserName));
    await expect(panel.getByRole("link").first()).toBeFocused();
    // Escape and Tab with nothing between: the next stop is the page's.
    await page.keyboard.press("Escape");
    await page.keyboard.press(tabKey(browserName));
    await expect(
      page.getByRole("banner").locator("[data-language-switch]"),
    ).toBeFocused();
    await expect(panel).toBeHidden();
  },
);

test("the header's swap slides in and fades back, 160ms, and moves nothing in the page", async ({
  page,
}) => {
  await page.goto("/en/work/fixture-case-study/");
  await contactButton(page, "en").waitFor();
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __swaps: string[] }).__swaps = seen;
    document.addEventListener("animationend", (event) =>
      seen.push(
        `${event.animationName.split("_").at(-1)} ${event.elapsedTime}`,
      ),
    );
  });
  const swaps = () =>
    page.evaluate(() => (window as unknown as { __swaps: string[] }).__swaps);
  const place = () =>
    page.evaluate(
      () =>
        document.querySelector("main")!.getBoundingClientRect().top + scrollY,
    );
  const before = await place();
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect
    .poll(swaps)
    .toEqual([expect.stringMatching(/compact-in 0\.16$/)]);
  expect(await place()).toBe(before);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect
    .poll(async () => (await swaps()).at(-1))
    .toMatch(/full-in 0\.16$/);
  expect(await place()).toBe(before);
});
