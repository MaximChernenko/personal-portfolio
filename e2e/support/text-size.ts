// The reader's font size at 200% (story 17.2).
import type { Page } from "@playwright/test";

/** Doubles the root font size, as a browser's text-size setting does. */
export const enlargeText = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });

/**
 * Display text is fluid: its cap and floor follow the reader's size, the part
 * between them the viewport, so it may grow by less than double. It is large
 * already: at least this many pixels once enlarged.
 */
const LARGE = 30;

/**
 * Every visible text `enlarge` made less than 1.9 times as large, unless it is
 * fluid display text, which must still grow. The Homepage's name is exempt: it
 * is fitted to the viewport's width; so is decoration.
 */
export async function textThatDoesNotGrow(
  page: Page,
  enlarge: () => Promise<unknown>,
): Promise<string[]> {
  // By element, not by place: a page may add content meanwhile.
  await page.evaluate(() => {
    const sizes = new Map<Element, number>();
    for (const element of document.body.querySelectorAll("*")) {
      const own = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      if (
        own &&
        element.getBoundingClientRect().width > 1 &&
        !element.closest('script, [aria-hidden="true"], h1:has(span)')
      ) {
        sizes.set(element, parseFloat(getComputedStyle(element).fontSize));
      }
    }
    (window as unknown as { __sizes: typeof sizes }).__sizes = sizes;
  });
  await enlarge();
  return page.evaluate((large) => {
    const { __sizes } = window as unknown as { __sizes: Map<Element, number> };
    return [...__sizes].flatMap(([element, size]) => {
      if (!element.isConnected) return [];
      const now = parseFloat(getComputedStyle(element).fontSize);
      return now / size >= 1.9 || (now >= large && now > size)
        ? []
        : [
            `"${element.textContent!.trim().slice(0, 30)}" ${size}px → ${now}px`,
          ];
    });
  }, LARGE);
}
