// No decorative motion (story 6.4, R7): no element or ::before/::after
// computes an animation or a non-zero transition. The style lint
// (`pnpm lint:motion`) catches declarations in every style file; this proves
// the result in each engine, including styles that come from anywhere else,
// on one Homepage and one Project page with the English Fallback notice
// (story 6.9).
import { expect, test } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { COMPLETE_PROJECT, CROSS_ENGINE } from "./pages";

for (const path of ["/", routePath(COMPLETE_PROJECT.locales.uk.route)]) {
  test(
    `${path} computes no animation or transition`,
    CROSS_ENGINE,
    async ({ page }) => {
      await page.goto(path);
      const offenders = await page.evaluate(() => {
        const found: string[] = [];
        const name = (el: Element) =>
          `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${
            el.classList.length > 0 ? `.${[...el.classList].join(".")}` : ""
          }`;
        for (const el of document.querySelectorAll("*")) {
          for (const pseudo of [null, "::before", "::after"]) {
            const style = getComputedStyle(el, pseudo);
            const animated = style.animationName
              .split(",")
              .some((value) => value.trim() !== "none");
            const transitioned = style.transitionDuration
              .split(",")
              .some((value) => parseFloat(value) !== 0);
            if (animated || transitioned) {
              found.push(
                `${name(el)}${pseudo ?? ""}: animation-name ${style.animationName}, transition-duration ${style.transitionDuration}`,
              );
            }
          }
        }
        return found;
      });
      expect(offenders, "elements with computed motion").toEqual([]);
    },
  );
}
