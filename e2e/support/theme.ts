// Theme helpers for both apps' specs (story 17.1).
import { expect, type Page } from "@playwright/test";
import { tokens } from "@portfolio/public-ui/tokens";

export type Theme = "dark" | "light";

/** A hex token as computed styles report it. */
export function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** The page ground of each theme. */
export const GROUND: Readonly<Record<Theme, string>> = {
  dark: rgb(tokens.colors["dark-surface"]),
  light: rgb(tokens.colors["light-surface"]),
};

export const otherTheme = (theme: Theme): Theme =>
  theme === "dark" ? "light" : "dark";

/** The stored choice of the page's origin. */
export const storedTheme = (page: Page) =>
  page.evaluate(() => localStorage.getItem("theme"));

/** Stores a choice before the page's next document runs any script. */
export async function storeTheme(page: Page, value: string): Promise<void> {
  // Once per tab, so a choice the test makes later is never overwritten.
  await page.addInitScript((theme) => {
    if (sessionStorage.getItem("__themeStored") !== null) return;
    sessionStorage.setItem("__themeStored", "");
    localStorage.setItem("theme", theme);
  }, value);
}

/** The page shows `theme`: the attribute, and the ground it paints. */
export async function expectTheme(page: Page, theme: Theme): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    GROUND[theme],
  );
}

/**
 * Samples the computed ground on every animation frame of every document,
 * from its first frame on. Call it before the first navigation. The limit:
 * a paint before the first frame callback is not seen.
 */
export async function sampleGround(
  page: Page,
): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __grounds: string[] }).__grounds = seen;
    const sample = () => {
      if (document.body !== null) {
        const ground = getComputedStyle(document.body).backgroundColor;
        if (!seen.includes(ground)) seen.push(ground);
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  /** Every distinct ground of the current document, a few frames later. */
  return () =>
    page.evaluate(async () => {
      for (let frame = 0; frame < 5; frame += 1) {
        await new Promise(requestAnimationFrame);
      }
      return (window as unknown as { __grounds: string[] }).__grounds;
    });
}
