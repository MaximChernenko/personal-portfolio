// Motion (EXPERIENCE.md Motion; story 6.4, R7; story 17.2): the only motion any
// element or ::before/::after computes is M1's entrances (the compact header,
// its Menu, the Contact panel) and the hover ease, and none at all under
// reduced motion. The style
// lint (`pnpm lint:motion`) catches declarations in every style file; this
// proves the result in each engine, including styles that come from anywhere
// else, on one Homepage and one Project page with the English Fallback notice
// (story 6.9).
import { expect, test, type Page } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { COMPLETE_PROJECT, CROSS_ENGINE, contactButton } from "./pages";

/** M1's keyframes, without the CSS Modules prefix, and their durations. */
const ENTRANCES: Readonly<Record<string, string>> = {
  "compact-in": "0.16s",
  "menu-in": "0.12s",
  "contact-in": "0.12s",
};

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

for (const [path, locale] of [
  ["/", "en"],
  [routePath(COMPLETE_PROJECT.locales.uk.route), "uk"],
] as const) {
  test(
    `${path} computes only the named motion, and none under reduced motion`,
    CROSS_ENGINE,
    async ({ page }) => {
      await page.goto(path);
      // WebKit computes no animation on a panel that is not shown.
      await contactButton(page, locale).click();
      const { animations, transitions } = await computedMotion(page);
      expect(animations.length).toBeGreaterThan(0);
      for (const { element, name, duration } of animations) {
        const known = Object.keys(ENTRANCES).find((key) => name.endsWith(key));
        expect(known, `${element}: ${name}`).toBeDefined();
        expect(duration, element).toBe(ENTRANCES[known!]);
      }
      // The hover ease: one registered number, so press, focus, selection and
      // a theme switch change at once (story 17.2).
      expect(transitions.length).toBeGreaterThan(0);
      for (const transition of transitions) {
        expect(transition).toMatch(/: --hover 0\.12s$/);
      }

      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(await computedMotion(page)).toEqual({
        animations: [],
        transitions: [],
      });
    },
  );
}
