// The compact sticky header and its Menu (story 17.2; DESIGN.md Header,
// EXPERIENCE.md Header, compact sticky, Header menu and "Focus and sticky
// chrome"). Engine-sensitive throughout (sticky position, scrolling, focus),
// so every engine runs it.
import { expect, test, type Page } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import { tabKey } from "@e2e/support/keyboard";
import { setLayoutSize } from "@e2e/support/viewport";
import { CASE_STUDY, CROSS_ENGINE, UI, contactButton } from "./pages";

const PATH = routePath(CASE_STUDY.locales.en.route);
const ui = UI.en;
const NARROW = { width: 360, height: 640 };
const WIDE = { width: 1280, height: 800 };

const menuButton = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: "Menu", exact: true });

/** What the header shows, and what the page around it does. */
const state = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector("header")!;
    const bar = header.firstElementChild!.getBoundingClientRect();
    return {
      compact: header.dataset.compact !== undefined,
      place: header.offsetHeight,
      top: bar.top,
      bottom: bar.bottom,
      height: bar.height,
      page: document.documentElement.scrollHeight,
    };
  });

async function scrollPast(page: Page): Promise<void> {
  await contactButton(page, "en").waitFor();
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(async () => (await state(page)).compact).toBe(true);
  // Slid in.
  await expect.poll(async () => (await state(page)).top).toBe(0);
}

for (const size of [NARROW, WIDE]) {
  test.describe(`at ${size.width}px`, () => {
    test.use({ viewport: size });

    test(
      "it takes the full header's place once that has scrolled away, and gives it back; nothing in the page moves",
      CROSS_ENGINE,
      async ({ page }) => {
        await page.goto(PATH);
        await contactButton(page, "en").waitFor();
        const before = await state(page);
        expect(before.compact).toBe(false);
        // A sliver of the full header still shows.
        await page.evaluate((y) => window.scrollTo(0, y), before.place - 1);
        await page.evaluate(() => new Promise(requestAnimationFrame));
        expect((await state(page)).compact).toBe(false);

        await scrollPast(page);
        const compact = await state(page);
        expect(compact.place).toBe(before.place);
        // Within a rounded pixel: WebKit settles a 1/64px of the page's height
        // after its first layout, scrolled or not.
        const samePage = (now: number) =>
          expect(Math.abs(now - before.page)).toBeLessThanOrEqual(1);
        samePage(compact.page);
        expect(compact.height).toBe(size === NARROW ? 53 : 57);
        expect(compact.height).toBeLessThanOrEqual(size.height / 4);
        // One set of controls, and the link keeps the whole name.
        const banner = page.getByRole("banner");
        await expect(page.getByRole("banner")).toHaveCount(1);
        await expect(
          banner.getByRole("link", { name: ui.name, exact: true }),
        ).toBeVisible();
        await expect(contactButton(page, "en")).toHaveCount(1);
        await expect(menuButton(page)).toHaveCount(size === NARROW ? 1 : 0);
        await expect(
          banner.getByRole("link", { name: ui.work, exact: true }),
        ).toHaveCount(size === NARROW ? 0 : 1);

        await page.evaluate(() => window.scrollTo(0, 0));
        await expect.poll(async () => (await state(page)).compact).toBe(false);
        const after = await state(page);
        samePage(after.page);
        expect({ ...after, page: before.page }).toEqual(before);
      },
    );

    test(
      "an anchor, a page opened at one and backward Tab all stay clear of it, and the rail marks the section",
      CROSS_ENGINE,
      async ({ page, browserName }) => {
        const arrived = async (id: string) => {
          await expect.poll(async () => (await state(page)).compact).toBe(true);
          await expect(
            page.locator('main nav a[aria-current="location"]'),
          ).toHaveAttribute("href", `#${id}`);
          const heading = await page
            .locator(`[id="${id}"]`)
            .evaluate((el) => el.getBoundingClientRect().top);
          expect(heading).toBeGreaterThanOrEqual((await state(page)).bottom);
        };
        await page.goto(PATH);
        await contactButton(page, "en").waitFor();
        const station = page.locator('main nav a[href^="#"]').nth(3);
        const id = (await station.getAttribute("href"))!.slice(1);
        await station.click();
        await arrived(id);
        await page.goto("/en/profile/");
        await page.goto(`${PATH}#${id}`);
        await arrived(id);

        // From the footer back up, over everything the bar could cover.
        await page.getByRole("contentinfo").getByRole("link").first().focus();
        for (let i = 0; i < 12; i++) {
          await page.keyboard.press(`Shift+${tabKey(browserName)}`);
          await expect
            .poll(() =>
              page.evaluate(() => {
                const focused = document.activeElement!;
                const header = document.querySelector("header")!;
                // The ring: 2px at 3px.
                return (
                  focused.getBoundingClientRect().top - 5 >=
                  header.firstElementChild!.getBoundingClientRect().bottom
                );
              }),
            )
            .toBe(true);
        }
      },
    );
  });
}

test(
  "it does not stick where it would cover more than a quarter of the viewport",
  CROSS_ENGINE,
  async ({ page }) => {
    // 1280×720 at 400% zoom.
    await page.setViewportSize({ width: 320, height: 180 });
    await page.goto(PATH);
    await contactButton(page, "en").waitFor();
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const { compact, bottom } = await state(page);
    expect(compact).toBe(false);
    expect(bottom).toBeLessThan(0);
  },
);

test.describe("the Menu", () => {
  test.use({ viewport: NARROW });

  test(
    "opens with focus inside; Escape, Tab out and a press outside close it, and focus returns only from inside",
    CROSS_ENGINE,
    async ({ page, browserName }) => {
      await page.goto(PATH);
      await scrollPast(page);
      const menu = menuButton(page);
      const work = page
        .getByRole("banner")
        .getByRole("link", { name: ui.work, exact: true });
      await expect(work).toBeHidden();

      await menu.focus();
      await page.keyboard.press("Enter");
      await expect(menu).toHaveAttribute("aria-expanded", "true");
      await expect(work).toBeFocused();
      await expect(work).toHaveAttribute("aria-current", "true");
      // Each setting says what it does now, beside its control and in its name.
      const banner = page.getByRole("banner");
      await expect(
        banner.getByText("Switch to Ukrainian").first(),
      ).toBeVisible();
      await expect(
        banner.getByRole("link", { name: /^УКР.* Switch to Ukrainian$/ }),
      ).toBeVisible();
      const toggle = banner.getByRole("button", { name: /^Dark theme / });
      await expect(toggle).toHaveAccessibleName(
        "Dark theme Switch to light theme",
      );
      // By key: Safari gives a clicked button no focus.
      await toggle.focus();
      await page.keyboard.press("Space");
      await expect(toggle).toHaveAccessibleName(
        "Dark theme Switch to dark theme",
      );
      await expect(
        banner.locator("p", { hasText: "Switch to dark theme" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(work).toBeHidden();
      await expect(menu).toBeFocused();

      // Tab through its four controls and out. What follows is the page's
      // start, so the full header is back; scrolled down again, it is closed.
      await page.keyboard.press("Enter");
      await expect(work).toBeFocused();
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press(tabKey(browserName));
      }
      await expect(
        page.locator('header [aria-controls="header-menu"]'),
      ).toHaveAttribute("aria-expanded", "false");
      // Once the browser and FocusInView have shown the focused link.
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      await scrollPast(page);
      await expect(work).toBeHidden();

      await menu.click();
      await expect(work).toBeVisible();
      await page.mouse.click(180, 620);
      await expect(work).toBeHidden();
      await expect(menu).not.toBeFocused();

      // Contact is outside the Menu: one panel at a time.
      await menu.click();
      await contactButton(page, "en").click();
      await expect(work).toBeHidden();
      await expect(contactButton(page, "en")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    },
  );

  test(
    "closes when the header changes its layout, and every control stays reachable once",
    CROSS_ENGINE,
    async ({ page }) => {
      await page.goto(PATH);
      await scrollPast(page);
      await menuButton(page).click();
      await page.setViewportSize({ width: 1000, height: 640 });
      await expect(menuButton(page)).toBeHidden();
      // Closed by the change itself, before the button is back.
      await expect(
        page.locator('header [aria-controls="header-menu"]'),
      ).toHaveAttribute("aria-expanded", "false");
      await expect(
        page.getByRole("banner").locator("a, button").filter({ visible: true }),
      ).toHaveCount(6);
      await page.setViewportSize(NARROW);
      await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
    },
  );

  for (const colorScheme of ["dark", "light"] as const) {
    test(`open in ${colorScheme}, it has no serious or critical axe violations`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(PATH);
      await scrollPast(page);
      await menuButton(page).click();
      await expectNoBlockingViolations(page);
    });
  }
});

test(
  "an open Contact panel closes with the swap, and focus inside it goes to its trigger",
  CROSS_ENGINE,
  async ({ page }) => {
    await page.setViewportSize(NARROW);
    await page.goto(PATH);
    await scrollPast(page);
    const trigger = contactButton(page, "en");
    await trigger.click();
    const panel = page.locator("#contact-panel");
    await panel.getByRole("link").first().focus();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
  },
);

test(
  "the Owner's name keeps to one line at every width",
  CROSS_ENGINE,
  async ({ page }) => {
    for (const locale of ["en", "uk"] as const) {
      await page.goto(`/${locale}/`);
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 332, 360, 720, 784, 831, 832, 1280, 1600]) {
        await setLayoutSize(page, { width, height: 800 });
        const lines = await page
          .getByRole("banner")
          .getByRole("link", { name: UI[locale].name, exact: true })
          .evaluate((link) => {
            const range = document.createRange();
            range.selectNodeContents(link.lastElementChild!);
            return new Set(
              [...range.getClientRects()].map((box) => Math.round(box.top)),
            ).size;
          });
        expect(lines, `${locale}, ${width}px`).toBe(1);
      }
    }
  },
);

test("a longer name wraps in both headers, never clipped, with no sideways scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(PATH);
  await contactButton(page, "en").waitFor();
  // The fixture's Owner has a short one: the text in its place.
  await page.evaluate(() => {
    const link = document.querySelector("header a")!;
    const name = link.querySelector("span:not([aria-hidden])")!;
    name.lastChild!.textContent = "Wolfeschlegelsteinhausenbergerdorff";
  });
  const fits = () =>
    page
      .getByRole("banner")
      .getByRole("link")
      .first()
      .evaluate((link) => {
        const name = link.lastElementChild!;
        const box = name.getBoundingClientRect();
        return {
          clipped: name.scrollWidth > name.clientWidth + 1,
          right: box.right <= 320,
          sideways: document.documentElement.scrollWidth > 320,
        };
      });
  const whole = { clipped: false, right: true, sideways: false };
  expect(await fits()).toEqual(whole);
  await scrollPast(page);
  expect(await fits()).toEqual(whole);
});

test("with JavaScript disabled the full header stays in the page", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: NARROW,
  });
  const page = await context.newPage();
  await page.goto(PATH);
  await page.mouse.move(100, 300);
  await page.mouse.wheel(0, 900);
  await expect(page.getByRole("banner")).not.toBeInViewport();
  await expect(menuButton(page)).toHaveCount(0);
  await context.close();
});
