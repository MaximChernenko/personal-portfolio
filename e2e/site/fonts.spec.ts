// Self-hosted brand fonts (story 6.10: R12, NFR-PRIV-1, DESIGN.md hero fit)
// against the built site. The network, specimen and hero checks run on every
// engine on the representative pages; the preload and fallback-stack checks
// on Chromium (story 6.9).
import { setLayoutSize } from "@e2e/support/viewport";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { tokens } from "@portfolio/public-ui/tokens";
import {
  CROSS_ENGINE,
  HOMEPAGES,
  PAGES,
  REPRESENTATIVE_PAGES,
  isRepresentative,
} from "./pages";

const FONTS_DIR = path.resolve(__dirname, "../../apps/site/app/fonts");
const PRELOADED_FILE = "fira-sans-extra-condensed-800.woff2";
const FONT_PATH = "/_next/static/media/";
const BP_MEDIUM = parseInt(tokens.spacing["bp-medium"], 10);

// Resolves once no font load is pending and at least one brand face has
// loaded. Faces a page does not use stay "unloaded". next/font adds a
// metric-adjusted "<family> Fallback" face per family; those are local system
// fonts and never load. Polled from the test, not in the page, so it also
// works where page scripts are disabled (Firefox runs no in-page polling then).
async function brandFontsLoaded(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            document.fonts.status === "loaded" &&
            [...document.fonts].some(
              (face) =>
                !face.family.endsWith("Fallback") && face.status === "loaded",
            ),
        ),
      { message: "brand fonts loaded", timeout: 20_000 },
    )
    .toBe(true);
}

// Also the Project page's no-fetch check (story 6.5, folded in by 6.9): the
// static pages load nothing by fetch or XHR.
for (const { path: pagePath } of REPRESENTATIVE_PAGES) {
  test(
    `${pagePath} requests fonts only from its own origin, nothing from another host and nothing by fetch or XHR (R12, NFR-PRIV-1)`,
    CROSS_ENGINE,
    async ({ page, baseURL }) => {
      const origin = new URL(baseURL!).origin;
      const requests: { url: string; type: string }[] = [];
      page.on("request", (request) =>
        requests.push({ url: request.url(), type: request.resourceType() }),
      );
      await page.goto(pagePath, { waitUntil: "networkidle" });
      await brandFontsLoaded(page);

      const fonts = requests.filter((r) => r.type === "font");
      expect(fonts.length, "font requests").toBeGreaterThan(0);
      const foreignFonts = fonts
        .map((r) => r.url)
        .filter((url) => {
          const { origin: o, pathname } = new URL(url);
          return o !== origin || !pathname.startsWith(FONT_PATH);
        });
      expect(foreignFonts, "font requests outside the site's media").toEqual(
        [],
      );
      const otherHosts = requests
        .map((r) => r.url)
        .filter(
          (url) => /^https?:/.test(url) && new URL(url).origin !== origin,
        );
      expect(otherHosts, "requests to another host").toEqual([]);
      expect(
        requests.filter((r) => r.type === "fetch" || r.type === "xhr"),
        "fetch and XHR requests",
      ).toEqual([]);
    },
  );
}

test("every page preloads only Fira Sans Extra Condensed 800 (R12)", async ({
  page,
  request,
}) => {
  const sha = (bytes: Buffer) =>
    createHash("sha256").update(bytes).digest("hex");
  const expected = sha(readFileSync(path.join(FONTS_DIR, PRELOADED_FILE)));
  for (const { path: pagePath } of PAGES) {
    await page.goto(pagePath);
    const hrefs = await page
      .locator('head link[rel="preload"][as="font"]')
      .evaluateAll((links) => links.map((l) => l.getAttribute("href") ?? ""));
    expect(hrefs, `font preloads on ${pagePath}`).toHaveLength(1);

    const response = await request.get(hrefs[0]);
    expect(response.status(), hrefs[0]).toBe(200);
    expect(sha(await response.body()), `${hrefs[0]} is not FSEC 800`).toBe(
      expected,
    );
  }
});

// Decision 2 (story 6.10): the specimen is built in the browser at test time
// on a built page (its shipped tokens.css and next/font CSS), so every role
// is checked with every Ukrainian letter and sign; the real Ukrainian pages
// of 6.6 run the other font checks through REPRESENTATIVE_PAGES and PAGES.
const SPECIMEN = "ҐґЄєІіЇї ДдТтВвЖжКкЛл ʼ «Привіт» № 5 ₴";
const ROLES = [
  {
    role: "display 800",
    style:
      "font-family: var(--type-display-hero-font-family); font-weight: var(--type-display-hero-font-weight);",
    postScript: "FiraSansExtraCondensed-ExtraBold",
  },
  {
    role: "text 400",
    style:
      "font-family: var(--type-body-font-family); font-weight: var(--type-body-font-weight);",
    postScript: "FiraSans-Regular",
  },
  {
    role: "text 600",
    style:
      "font-family: var(--type-heading-item-font-family); font-weight: var(--type-heading-item-font-weight);",
    postScript: "FiraSans-SemiBold",
  },
  {
    role: "mono 500",
    style:
      "font-family: var(--type-label-mono-font-family); font-weight: var(--type-label-mono-font-weight); font-stretch: 87.5%;",
    postScript: "MartianMono-",
  },
  {
    role: "mono 600",
    style:
      "font-family: var(--type-code-mono-font-family); font-weight: 600; font-stretch: 87.5%;",
    postScript: "MartianMono-",
  },
] as const;

// JavaScript is off so no page script runs while the specimen is measured:
// in CI the specimen node vanished before CDP read it, most likely React
// hydrating after the body was replaced and re-rendering it.
test.describe("Ukrainian specimen", () => {
  test.use({ javaScriptEnabled: false });

  test(
    "Ukrainian text renders in the self-hosted faces (R12)",
    CROSS_ENGINE,
    async ({ page, browserName }) => {
      await page.goto("/");
      await page.evaluate(
        ({ roles, specimen }) => {
          document.body.replaceChildren(
            ...roles.map(({ role, style }) => {
              const p = document.createElement("p");
              p.lang = "uk";
              p.dataset.role = role;
              p.style.cssText = `${style} font-size: 24px;`;
              p.textContent = specimen;
              return p;
            }),
          );
        },
        { roles: ROLES, specimen: SPECIMEN },
      );
      await brandFontsLoaded(page);

      if (browserName === "chromium") {
        // The fonts Chromium actually drew each specimen with.
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("DOM.enable");
        await cdp.send("CSS.enable");
        const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
        const problems: string[] = [];
        for (const { role, postScript } of ROLES) {
          const { nodeId } = await cdp.send("DOM.querySelector", {
            nodeId: root.nodeId,
            selector: `[data-role="${role}"]`,
          });
          const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", {
            nodeId,
          });
          for (const font of fonts) {
            if (
              !font.isCustomFont ||
              !font.postScriptName.startsWith(postScript)
            ) {
              problems.push(
                `${role}: ${font.glyphCount} glyph(s) drawn by ${font.familyName} (${font.postScriptName})`,
              );
            }
          }
        }
        expect(problems, "glyphs drawn by a fallback font").toEqual([]);
      } else {
        // Firefox and WebKit expose no per-glyph font; every brand face must
        // have loaded for the specimen.
        const faces = await page.evaluate(() =>
          [...document.fonts]
            .filter((face) => !face.family.endsWith("Fallback"))
            .map((face) => `${face.weight} ${face.status}`)
            .sort(),
        );
        expect(faces).toEqual([
          "400 loaded",
          "500 600 loaded",
          "600 loaded",
          "800 loaded",
        ]);
      }
    },
  );
});

// A page with tokens.css but without the next/font classes on <html> (a future
// CMS screen, a test page) keeps the system stack behind each family.
test("font tokens fall back to the family stacks without the next/font variables", async ({
  page,
}) => {
  await page.goto("/");
  const normalize = (stack: string) =>
    stack
      .replace(/["']/g, "")
      .split(",")
      .map((family) => family.trim())
      .join(", ");
  const resolve = () =>
    page.evaluate(() =>
      (["display", "text", "mono"] as const).map((role) => {
        const probe = document.createElement("span");
        probe.style.fontFamily = `var(--font-${role})`;
        document.body.append(probe);
        const family = getComputedStyle(probe).fontFamily;
        probe.remove();
        return family;
      }),
    );

  const withVariables = (await resolve()).map(normalize);
  await page.evaluate(() => document.documentElement.removeAttribute("class"));
  const without = (await resolve()).map(normalize);

  const expected = Object.values(tokens.fontStacks).map((stack) =>
    normalize(stack.replace(/^var\(--[\w-]+,\s*([^)]*)\)/, "$1")),
  );
  expect(without).toEqual(expected);
  // With the variables, each stack starts with next/font's family instead.
  withVariables.forEach((stack, i) => expect(stack).not.toBe(expected[i]));
});

// DESIGN.md display-hero: two whole-word lines below bp-medium, one line from
// it, never a word split at default text spacing, at the one fitted size
// every Locale shares (story 6.6: the Ukrainian name on /uk/; refinement
// 2026-12-19). `/en/` renders the same English hero as `/`.
const HERO_WIDTHS = [320, 360, 390, BP_MEDIUM - 1, BP_MEDIUM, 1024, 1280, 1440];

// The hero's size never depends on the Locale (refinement 2026-12-19): the
// Ukrainian name, narrower at 1em, sets at the English size and the same
// line height, so switching Locale keeps the hero block's scale. Each
// width's line count and fit are checked per Locale below.
test("the hero name has the same size and height in every Locale", async ({
  page,
}) => {
  for (const width of HERO_WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    const sizes: string[] = [];
    for (const { path: homePath } of HOMEPAGES) {
      await page.goto(homePath);
      await brandFontsLoaded(page);
      const hero = page.getByRole("heading", { level: 1 });
      const { fontSize, lineHeight, height } = await hero.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          fontSize: style.fontSize,
          lineHeight: style.lineHeight,
          height: Math.round(el.getBoundingClientRect().height),
        };
      });
      sizes.push(`${fontSize} / ${lineHeight} / ${height}px`);
    }
    expect(new Set(sizes).size, `hero at ${width}px: ${sizes.join(", ")}`).toBe(
      1,
    );
  }
});

for (const { path: homePath } of HOMEPAGES.filter(({ path }) =>
  isRepresentative(path),
)) {
  test(
    `${homePath}: the hero name fits in whole words in the brand face`,
    CROSS_ENGINE,
    async ({ page }) => {
      await page.goto(homePath);
      await brandFontsLoaded(page);
      for (const width of HERO_WIDTHS) {
        await setLayoutSize(page, { width, height: 900 });
        const fit = await page.evaluate(() => {
          const tops = new Set<number>();
          const split: string[] = [];
          for (const span of document.querySelectorAll("h1 span")) {
            const text = span.firstChild!;
            const range = document.createRange();
            range.setStart(text, 0);
            range.setEnd(text, text.textContent!.trimEnd().length);
            const rects = [...range.getClientRects()].filter(
              (r) => r.width > 0,
            );
            if (rects.length > 1) split.push(text.textContent!.trim());
            for (const rect of rects) tops.add(Math.round(rect.top));
          }
          return { lines: tops.size, split };
        });
        expect(fit.split, `words split at ${width}px`).toEqual([]);
        expect(fit.lines, `hero lines at ${width}px`).toBe(
          width < BP_MEDIUM ? 2 : 1,
        );
      }
    },
  );
}
