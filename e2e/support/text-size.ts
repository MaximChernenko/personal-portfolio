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
  const sizes = () =>
    page.evaluate(() =>
      [...document.body.querySelectorAll("*")].map((element) => {
        const own = [...element.childNodes].some(
          (node) =>
            node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        const box = element.getBoundingClientRect();
        return own &&
          box.width > 1 &&
          !element.closest('script, [aria-hidden="true"], h1:has(span)')
          ? {
              text: element.textContent!.trim().slice(0, 30),
              size: parseFloat(getComputedStyle(element).fontSize),
            }
          : null;
      }),
    );
  const before = await sizes();
  await enlarge();
  const after = await sizes();
  return before.flatMap((text, index) => {
    const now = after[index];
    if (!text || !now) return [];
    const growth = now.size / text.size;
    return growth >= 1.9 || (now.size >= LARGE && growth > 1)
      ? []
      : [`"${text.text}" ${text.size}px → ${now.size}px`];
  });
}
