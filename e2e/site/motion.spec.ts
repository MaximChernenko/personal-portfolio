// No decorative motion (story 6.4, R7): on every public page, no element or
// ::before/::after computes an animation or a non-zero transition. The style
// lint (`pnpm lint:motion`) catches declarations; this proves the result in
// each engine, including styles that come from anywhere else.
import { expect, test } from "@playwright/test";
import { PAGES } from "./pages";

for (const { path } of PAGES) {
  test(`${path} computes no animation or transition`, async ({ page }) => {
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
  });
}
