// Font swap stability (refinement 2026-12-21). The brand faces load with
// `font-display: swap`, so on a cold cache the first frames use the local
// fallbacks of public-ui base.css, then swap. Martian Mono's fallback is a
// monospace face scaled to its 0.65em advance, so every mono run (the level
// nav, the labels, the Language Switch) is as wide with the fallback as with
// the brand face, on every platform: the swap no longer moves the level nav
// (13px on every cold load before the fix) or the mono labels. Compared with
// the page laid out from the fallbacks alone (every .woff2 request aborted).
// The proportional faces' fallbacks (Arial / Liberation Sans) are tuned to
// the same widths on average but cannot match glyph for glyph (Chromium on
// Linux rounds advances to whole pixels), so they are not asserted here.
import { expect, test, type Browser } from "@playwright/test";
import { CROSS_ENGINE, PROJECT } from "./pages";

const PAGES = [`/en/work/${PROJECT.slug}/`, "/uk/", "/uk/profile/"] as const;
const WIDTHS = [1280, 360] as const;

interface Measured {
  readonly faces: readonly { family: string; status: string }[];
  /** Every element with its own text in the mono face: key and width. */
  readonly mono: readonly { key: string; width: number }[];
  /** The level nav's items: key and inline position. */
  readonly levels: readonly { key: string; x: number; width: number }[];
}

/**
 * One load in its own context: a page reused across loads could take the
 * brand faces from its memory cache, which routing does not intercept.
 */
async function measure(
  browser: Browser,
  width: number,
  path: string,
  brand: boolean,
): Promise<Measured> {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width, height: 900 },
  });
  const page = await context.newPage();
  if (!brand) await page.route(/\.woff2$/, (route) => route.abort());
  await page.goto(path);
  // Hydrated, so both loads measure the same header (the Contact link
  // becomes the disclosure's button, story 13.2).
  await page.locator("header button[aria-expanded]:visible").waitFor();
  const measured = await page.evaluate(async () => {
    await document.fonts.ready;
    const key = (element: Element) =>
      `${element.tagName}:${(element.textContent ?? "").trim().slice(0, 24)}`;
    const ownText = (element: Element) =>
      [...element.childNodes].some(
        (node) =>
          node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== "",
      );
    return {
      faces: [...document.fonts].map((face) => ({
        family: face.family.replaceAll('"', ""),
        status: face.status,
      })),
      mono: [...document.body.querySelectorAll("*")]
        .filter(
          (element) =>
            ownText(element) &&
            element.getClientRects().length > 0 &&
            /^"?monoFont"?,/.test(getComputedStyle(element).fontFamily),
        )
        .map((element) => ({
          key: key(element),
          width: element.getBoundingClientRect().width,
        })),
      levels: [...document.querySelectorAll("nav:not(header nav) li")].map(
        (element) => {
          const box = element.getBoundingClientRect();
          return { key: key(element), x: box.x, width: box.width };
        },
      ),
    };
  });
  await context.close();
  return measured;
}

for (const width of WIDTHS) {
  for (const path of PAGES) {
    test(
      `${path} at ${width}px: the mono runs and the level nav keep their geometry through the font swap`,
      CROSS_ENGINE,
      async ({ browser }) => {
        const brand = await measure(browser, width, path, true);
        const fallback = await measure(browser, width, path, false);

        // Not vacuous: the brand mono face in one load, its local fallback
        // (Courier New or Liberation Mono) and no brand face in the other.
        const loaded = (faces: Measured["faces"], name: RegExp) =>
          faces.some(
            (face) => name.test(face.family) && face.status === "loaded",
          );
        expect(loaded(brand.faces, /^monoFont$/)).toBe(true);
        expect(loaded(fallback.faces, /mono.* fallback$/i)).toBe(true);
        expect(loaded(fallback.faces, /^(mono|text|display)Font$/)).toBe(false);
        expect(brand.mono.length).toBeGreaterThan(0);

        expect(fallback.mono.map((run) => run.key)).toEqual(
          brand.mono.map((run) => run.key),
        );
        brand.mono.forEach((run, index) => {
          expect(
            Math.abs(fallback.mono[index]!.width - run.width),
            `${run.key} changes width`,
          ).toBeLessThanOrEqual(1);
        });
        expect(fallback.levels.map((level) => level.key)).toEqual(
          brand.levels.map((level) => level.key),
        );
        brand.levels.forEach((level, index) => {
          const other = fallback.levels[index]!;
          expect(
            Math.abs(other.x - level.x),
            `${level.key} moves`,
          ).toBeLessThanOrEqual(1);
          expect(
            Math.abs(other.width - level.width),
            `${level.key} changes width`,
          ).toBeLessThanOrEqual(1);
        });
      },
    );
  }
}
