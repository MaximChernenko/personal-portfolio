// Where a press lands (story 20.3): a text link is as wide as its content, and
// a Work row opens its Project from anywhere but another link. And the header's
// panels, which have the header's own surface.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { tokens } from "@portfolio/public-ui/tokens";
import { tabKey } from "@e2e/support/keyboard";
import { rgb } from "@e2e/support/theme";
import {
  CASE_STUDY,
  contactButton,
  CROSS_ENGINE,
  SITE_EXPORT,
  UI,
} from "./pages";

const ui = UI.en;
const project = routePath(CASE_STUDY.locales.en.route);
const record = routePath(CASE_STUDY.locales.en.adrs[0]!.route);
const WIDTHS = [360, 820, 1440] as const;

/** Whether the pixel just right of the link, in its middle, is in a link. */
const besideIsLink = (link: Locator) =>
  link.evaluate((element) => {
    element.scrollIntoView({ block: "center" });
    const { right, top, height } = element.getBoundingClientRect();
    const at = document.elementFromPoint(right + 4, top + height / 2);
    return at?.closest("a") !== null;
  });

/** The clickable width past the end of the link's text, wrapped text aside. */
const emptyWidth = (link: Locator) =>
  link.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    // Hidden text is a pixel wide.
    const ends = [...range.getClientRects()]
      .filter(({ width }) => width > 1)
      .map(({ right }) => right);
    return element.getBoundingClientRect().right - Math.max(...ends);
  });

for (const width of WIDTHS) {
  test(
    `at ${width}px the space beside a text link is no link`,
    CROSS_ENGINE,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const check = async (links: Locator, wraps: boolean) => {
        for (const link of await links.all()) {
          const box = (await link.boundingBox())!;
          expect(box.height).toBeGreaterThanOrEqual(44);
          // A title on several lines ends where its longest line may break.
          expect(await emptyWidth(link)).toBeLessThan(wraps ? 90 : 2);
          const room = await link.evaluate(
            (element) =>
              element.parentElement!.getBoundingClientRect().right -
              element.getBoundingClientRect().right,
          );
          if (room > 8) expect(await besideIsLink(link)).toBe(false);
        }
      };
      await page.goto(project);
      const main = page.getByRole("main");
      const records = main.getByRole("region", { name: ui.relatedRecords });
      await check(records.getByRole("link"), width === 360);
      if (width === 1440) {
        await check(
          main.getByRole("navigation").first().getByRole("link"),
          true,
        );
      }

      // Pressing it does nothing.
      const link = records.getByRole("link").first();
      const box = (await link.boundingBox())!;
      const row = (await link.locator("xpath=..").boundingBox())!;
      if (row.x + row.width - (box.x + box.width) > 12) {
        await page.mouse.click(box.x + box.width + 6, box.y + box.height / 2);
        expect(new URL(page.url()).pathname).toBe(project);
      }

      await page.goto(record);
      await check(
        page.getByRole("navigation", { name: ui.adrNav }).getByRole("link"),
        true,
      );
    },
  );
}

const rows = (page: Page) =>
  page.getByRole("main").getByRole("list").first().locator(":scope > li");
const first = SITE_EXPORT.projects[0]!;
const target = routePath(first.locales.en.route);

for (const width of WIDTHS) {
  test(
    `at ${width}px a Work row opens its Project from anywhere in it, but another link's place`,
    CROSS_ENGINE,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/en/work/");
      const row = rows(page).first();
      // The chip, the empty end of the last line, the row's lower right corner.
      for (const place of [
        { x: 12, y: 40 },
        { x: 0.5, y: 0.5 },
        { x: 0.99, y: 0.97 },
      ]) {
        await page.goto("/en/work/");
        const box = (await row.boundingBox())!;
        await page.mouse.click(
          box.x + (place.x < 1 ? box.width * place.x : place.x),
          box.y + (place.y < 1 ? box.height * place.y : place.y),
        );
        await expect(page).toHaveURL(target);
      }

      // A link in the summary, which the fixture's have none of, is its own.
      await page.goto("/en/work/");
      await row
        .locator("p")
        .last()
        .evaluate((paragraph) => {
          const link = document.createElement("a");
          link.href = "#summary-link";
          link.textContent = "A link";
          paragraph.append(" ", link);
        });
      await row.getByRole("link", { name: "A link" }).click();
      expect(new URL(page.url()).hash).toBe("#summary-link");
    },
  );
}

test(
  "a Work row is one tab stop; its fill and focus rails end with its separators, and nothing moves or is underlined",
  CROSS_ENGINE,
  async ({ page, browserName }) => {
    const tab = tabKey(browserName);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/en/work/");
    await expect(rows(page).first().getByRole("link")).toHaveCount(1);
    const row = rows(page).first();
    const link = row.getByRole("link");
    const layer = (which: "::before" | "::after") =>
      link.evaluate((element, pseudo) => {
        const style = getComputedStyle(element, pseudo);
        return {
          fill: style.backgroundColor,
          rails: `${style.borderTopStyle} ${style.borderBottomStyle}`,
          colors: [style.borderTopColor, style.borderBottomColor],
          width: Math.round(parseFloat(style.width)),
          height: Math.round(
            parseFloat(style.height) +
              (style.boxSizing === "border-box"
                ? 0
                : parseFloat(style.borderTopWidth) +
                  parseFloat(style.borderBottomWidth)),
          ),
        };
      }, which);
    const line = () =>
      row.evaluate((element) => getComputedStyle(element).borderBottomColor);
    const [rest, restLine] = [await layer("::before"), await line()];
    // The line over the first row is the ones between rows, in no row's states.
    const above = () =>
      row.evaluate((element) => {
        const { borderTopWidth, borderTopColor } = getComputedStyle(
          element.parentElement!,
        );
        return `${borderTopWidth} ${borderTopColor}`;
      });
    const restAbove = await above();
    expect(restAbove).toBe(`1px ${rgb(tokens.colors["dark-line"])}`);
    const box = (await row.boundingBox())!;

    await link.focus();
    // `:focus-visible` needs the keyboard.
    await page.keyboard.press(`Shift+${tab}`);
    await page.keyboard.press(tab);
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS("outline-style", "none");
    const focus = rgb(tokens.colors["dark-focus"]);
    const rails = await layer("::after");
    expect(rails).toMatchObject({
      rails: "solid solid",
      colors: [focus, focus],
      width: Math.round(box.width),
    });
    // From the separator above to the row's own, the row's lower border.
    expect(Math.abs(rails.height - box.height - 1)).toBeLessThanOrEqual(1);

    await page.mouse.move(box.x + box.width - 6, box.y + box.height - 6);
    const hovered = await layer("::before");
    expect(hovered.fill).not.toBe(rest.fill);
    expect(hovered.width).toBe(Math.round(box.width));
    for (const part of await link.locator("span").all()) {
      await expect(part).toHaveCSS("text-decoration-line", "none");
    }
    expect(await line()).not.toBe(restLine);
    expect(await above()).toBe(restAbove);
    await page.mouse.down();
    expect((await layer("::before")).fill).not.toBe(hovered.fill);
    expect(await row.boundingBox()).toEqual(box);
    // Released elsewhere: no navigation.
    await page.mouse.move(2, 2);
    await page.mouse.up();
    expect(new URL(page.url()).pathname).toBe("/en/work/");
  },
);

for (const colorScheme of ["dark", "light"] as const) {
  test(`in ${colorScheme} the open Contact panel and Menu have the header's background`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const chrome = rgb(tokens.colors[`${colorScheme}-surface-chrome`]);
    for (const [width, id] of [
      [1440, "contact-panel-wide"],
      [390, "contact-panel"],
    ] as const) {
      const panel = page.locator(`#${id}`);
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/en/work/");
      await contactButton(page, "en").click();
      await expect(panel).toBeVisible();
      await expect(panel).toHaveCSS("background-color", chrome);
      const bar = page.getByRole("banner").locator(":scope > div").first();
      // Under the header's lower line, which stays whole.
      await expect
        .poll(async () => {
          const [above, below] = await Promise.all([
            bar.boundingBox(),
            panel.boundingBox(),
          ]);
          return Math.abs(above!.y + above!.height - below!.y);
        })
        .toBeLessThan(1);
      await expect(bar).toHaveCSS("background-color", chrome);
    }
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const sheet = page.locator("#header-menu");
    await expect(sheet).toHaveCSS("background-color", chrome);
    // No shadow under either panel (Owner, 2026-12-30).
    await expect(sheet).toHaveCSS("box-shadow", "none");
    await contactButton(page, "en").click();
    await expect(page.locator("#contact-panel")).toHaveCSS(
      "box-shadow",
      "none",
    );
  });
}

test(
  "the Contact panel and the Menu slide inside a window that ends at the header's edge: never over the header, and the page keeps its place",
  CROSS_ENGINE,
  async ({ page, browserName }) => {
    /** On the way: the panel, still up, and the standing window that clips it. */
    const midway = (id: string) =>
      page.evaluate((panelId) => {
        const panel = document.getElementById(panelId)!;
        const running = panel
          .getAnimations()
          .filter(
            (each) =>
              (each as CSSTransition).transitionProperty === "transform",
          );
        for (const each of running) {
          each.pause();
          each.currentTime = 40;
        }
        const clip = panel.parentElement!;
        const bar = panel.closest("header")!.firstElementChild!;
        const { top, left, width } = clip.getBoundingClientRect();
        const found = {
          moving: running.length,
          up: top - panel.getBoundingClientRect().top,
          clips: getComputedStyle(clip).overflowY,
          belowHeader: top - bar.getBoundingClientRect().bottom,
          // What a press just above the window reaches is not the panel.
          over: panel.contains(
            document.elementFromPoint(left + width / 2, top - 2),
          ),
        };
        for (const each of running) each.finish();
        return found;
      }, id);
    const place = () =>
      page.evaluate(() => document.querySelector("main")!.offsetTop - scrollY);
    const check = async (id: string, name: string, edge: number) => {
      const before = await place();
      const button = page
        .getByRole("banner")
        .getByRole("button", { name, exact: true });
      // The compact bar has come.
      await expect(button).toBeVisible();
      // Opening, then closing.
      for (let press = 0; press < 2; press += 1) {
        await button.evaluate((element: HTMLElement) => element.click());
        const { up, moving, belowHeader, ...rest } = await midway(id);
        expect(rest).toEqual({ clips: "clip", over: false });
        // Firefox takes a closed panel away at once (EXPERIENCE.md Motion).
        if (press === 0 || browserName !== "firefox") {
          expect(moving).toBe(1);
          expect(up).toBeGreaterThan(0);
        }
        expect(Math.abs(belowHeader - edge)).toBeLessThan(1);
        expect(await place()).toBe(before);
      }
    };

    await page.setViewportSize({ width: 1440, height: 844 });
    await page.goto("/en/work/");
    await contactButton(page, "en").waitFor();
    await check("contact-panel-wide", "Contact", 0);
    // The compact bar's scale hangs 6px below its line, and stays whole.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en/work/");
    await contactButton(page, "en").waitFor();
    await page.evaluate(() => window.scrollTo(0, 900));
    await check("header-menu", "Menu", 6);
    await check("contact-panel", "Contact", 6);
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await expect(
      page.locator("#header-menu").getByRole("link").first(),
    ).toBeFocused();

    // Without motion it is there at once.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await contactButton(page, "en").click();
    await expect(page.locator("#contact-panel")).toHaveCSS("transform", "none");
  },
);

for (const width of [320, 390, 820, 1100, 1440]) {
  test(
    `at ${width}px a Work row's content keeps its inset and its arrow stands at the outer end, inside the row while it moves`,
    CROSS_ENGINE,
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/en/work/");
      await page.evaluate(() => document.fonts.ready);
      for (const row of await rows(page).all()) {
        await row.scrollIntoViewIfNeeded();
        const measure = () =>
          row.evaluate((element) => {
            const box = element.getBoundingClientRect();
            const tip = element
              .querySelector("h2 svg path:last-child")!
              .getBoundingClientRect();
            const texts = [...element.querySelectorAll("h2 a > span, p")].map(
              (each) => each.getBoundingClientRect(),
            );
            const beside = texts.filter(
              ({ top, bottom }) => top < tip.bottom && bottom > tip.top,
            );
            return {
              start: Math.min(...texts.map(({ left }) => left)) - box.left,
              toEdge: box.right - tip.right,
              // Nothing of the row is under the arrow or at its right. Firefox
              // counts the drawing's mitred corners into its box.
              clear: tip.left - Math.max(...beside.map(({ right }) => right)),
            };
          });
        await page.mouse.move(1, 1);
        const rest = await measure();
        expect(rest.start).toBeCloseTo(16, 0);
        expect(rest.clear).toBeGreaterThan(0);
        await row.hover();
        const gone = await measure();
        expect(gone.start).toBeCloseTo(rest.start, 1);
        expect(gone.toEdge).toBeLessThan(rest.toEdge - 5);
        expect(gone.toEdge).toBeGreaterThanOrEqual(8);
      }
    },
  );
}
