// The CMS's themes (story 17.1) on the seeded server with the shared
// session: the first paint, the Theme switch's places, and everything
// a switch must leave alone. Nothing is ever saved here. The editor's states
// in Light, and Preview's own theme and first paint, which need a publishable
// Project, are in editor-theme.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import {
  expectGate,
  OWNER_STATE,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import { reflowProblems } from "@e2e/support/reflow";
import {
  expectTheme,
  GROUND,
  otherTheme,
  sampleGround,
  storedTheme,
} from "@e2e/support/theme";

test.use({ storageState: OWNER_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const nav = (page: Page) => page.getByRole("navigation", { name: "CMS" });
/** The one Theme switch assistive technology finds. */
const themeSwitch = (page: Page) =>
  page.getByRole("button", { name: "Dark theme", exact: true });

async function openProjects(page: Page) {
  await page.goto("/projects/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Projects" }),
  ).toBeVisible();
}

for (const path of ["/projects/", "/projects/edit/", "/profile/"]) {
  for (const theme of ["light", "dark"] as const) {
    test(`first paint of ${path}, ${theme}: from the system, then as a choice against it, loaded and reloaded`, async ({
      page,
    }) => {
      const watch = await watchPage(page);
      const grounds = await sampleGround(page);
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(path);
      await expect(themeSwitch(page)).toHaveAttribute(
        "aria-pressed",
        String(theme === "dark"),
      );
      expect(await grounds(), "system").toEqual([GROUND[theme]]);
      expect(await storedTheme(page), "never written").toBeNull();

      await page.evaluate((t) => localStorage.setItem("theme", t), theme);
      await page.emulateMedia({ colorScheme: otherTheme(theme) });
      for (const load of ["loaded", "reloaded"]) {
        await (load === "loaded" ? page.goto(path) : page.reload());
        await expect(themeSwitch(page)).toBeVisible();
        expect(await grounds(), load).toEqual([GROUND[theme]]);
      }
      await watch.expectClean();
    });
  }
}

/** Where the content is, to see that nothing moves. */
const layout = (page: Page) =>
  page.evaluate(() => ({
    scroll: window.scrollY,
    height: document.documentElement.scrollHeight,
    boxes: [...document.querySelectorAll("nav, main, h1, main p")].map(
      (element) => element.getBoundingClientRect().toJSON(),
    ),
  }));

/** Presses where a person would: a locator click could scroll first. */
async function press(page: Page) {
  const box = (await themeSwitch(page).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test("from 1280px: a row above Sign out, then a gutter button while the column is hidden; one switch at a time, one state, and nothing moves", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await openProjects(page);
  await expect(themeSwitch(page)).toHaveCount(1);
  // The row: its name as text, on one line, between Projects and Sign out.
  const row = (await themeSwitch(page).boundingBox())!;
  const signOut = (await nav(page)
    .getByRole("button", { name: "Sign out" })
    .boundingBox())!;
  const projects = (await nav(page)
    .getByRole("link", { name: "Projects" })
    .boundingBox())!;
  expect(row.width).toBeGreaterThan(200);
  expect(row.y).toBeGreaterThanOrEqual(projects.y + projects.height);
  expect(signOut.y).toBeGreaterThanOrEqual(row.y + row.height);
  await expect(themeSwitch(page).getByText("Dark theme")).toBeInViewport();

  const shown = await layout(page);
  await press(page);
  await expectTheme(page, "light");
  await expect(themeSwitch(page)).toBeFocused();
  expect(await layout(page)).toEqual(shown);

  await page.getByRole("button", { name: "Hide navigation" }).click();
  const show = page.getByRole("button", { name: "Show navigation" });
  await expect(show).toBeFocused();
  await expect(themeSwitch(page)).toHaveCount(1);
  await expect(themeSwitch(page)).toHaveAttribute("aria-pressed", "false");
  await page.waitForFunction(() => document.getAnimations().length === 0);
  // In the gutter, under [Show navigation], next in the keyboard order, and
  // never over the content.
  const above = (await show.boundingBox())!;
  const button = (await themeSwitch(page).boundingBox())!;
  const content = (await page
    .getByRole("heading", { level: 1 })
    .boundingBox())!;
  expect(button.x).toBe(above.x);
  expect(button.y).toBeGreaterThanOrEqual(above.y + above.height);
  expect(button.x + button.width).toBeLessThanOrEqual(content.x);
  await page.keyboard.press("Tab");
  await expect(themeSwitch(page)).toBeFocused();

  const hidden = await layout(page);
  await page.keyboard.press("Space");
  await expectTheme(page, "dark");
  await expect(themeSwitch(page)).toBeFocused();
  expect(await layout(page)).toEqual(hidden);
  await expect(nav(page), "still hidden").toBeHidden();

  await show.click();
  await expect(nav(page)).toBeVisible();
  await expect(themeSwitch(page)).toHaveCount(1);
  await expect(themeSwitch(page)).toHaveAttribute("aria-pressed", "true");
});

test("the current navigation item, a hovered one and one at rest are filled differently, in both themes, in the column and the top bar", async ({
  page,
}) => {
  await openProjects(page);
  const current = nav(page).getByRole("link", { name: "Projects" });
  const other = nav(page).getByRole("link", { name: "Profile" });
  const fill = (item: typeof other) =>
    item.evaluate((element) => getComputedStyle(element).backgroundColor);
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 700 });
    for (const theme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await expectTheme(page, theme);
      await page.mouse.move(width - 10, 690);
      const rest = await fill(other);
      const selected = await fill(current);
      await other.hover();
      const hovered = await fill(other);
      expect(new Set([rest, hovered, selected]).size).toBe(3);
      // Hovering the current item never weakens it.
      await current.hover();
      expect(await fill(current)).toBe(selected);
    }
  }
});

test("below 1280px: an icon button before Sign out, on one row at 320px; enlarged text moves whole controls to a second row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openProjects(page);
  const controls = nav(page).locator("li > *");
  await expect(controls).toHaveText([
    "Profile",
    "Projects",
    "Dark theme",
    "Sign out",
  ]);
  /** Each control's box, and whether its text is on one line and whole. */
  const boxes = () =>
    controls.evaluateAll((elements) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(element);
        return {
          left: box.left,
          right: box.right,
          top: box.top,
          height: box.height,
          clipped: element.scrollWidth > element.clientWidth,
          lines: new Set(
            [...range.getClientRects()].map((r) => Math.round(r.top)),
          ).size,
        };
      }),
    );
  const fits = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
  const row = await boxes();
  for (const [index, box] of row.entries()) {
    expect(box.top, "one row").toBe(row[0]!.top);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.left).toBeGreaterThanOrEqual(row[index - 1]?.right ?? 0);
    expect(box.right).toBeLessThanOrEqual(320);
  }
  expect(await fits()).toBe(true);
  await press(page);
  await expectTheme(page, "light");

  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
    // The CMS's text sizes are px tokens: enlarge the bar's text itself.
    for (const item of document.querySelectorAll<HTMLElement>("nav li > *")) {
      item.style.fontSize = "32px";
      item.style.lineHeight = "1.5";
    }
  });
  const large = await boxes();
  expect(new Set(large.map((box) => box.top)).size).toBe(2);
  for (const [index, box] of large.entries()) {
    if (index !== 2) expect(box.lines, `${index}: one line`).toBe(1);
    expect(box.clipped, `${index}`).toBe(false);
    expect(box.right).toBeLessThanOrEqual(320);
  }
  expect(await fits()).toBe(true);
});

test("a dirty editor with an open card, scrolled: a switch keeps the edits, the card, the scroll position and focus, in the column and in the gutter", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto("/profile/");
  const name = page.getByLabel("Name EN", { exact: true });
  await expect(name).toBeVisible();
  await name.fill("Synthetic unsaved name");
  await page.getByRole("button", { name: "Add experience" }).click();
  const card = page.getByLabel("Role title EN", { exact: true });
  await card.fill("Synthetic unsaved role");
  await card.evaluate((element) => {
    (element as unknown as { __kept: boolean }).__kept = true;
    element.scrollIntoView({ block: "center" });
  });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);

  for (const theme of ["light", "dark", "light"] as const) {
    if (theme === "dark") {
      await page.getByRole("button", { name: "Hide navigation" }).click();
      await page.waitForFunction(() => document.getAnimations().length === 0);
    }
    const before = await layout(page);
    await press(page);
    await expectTheme(page, theme);
    await expect(themeSwitch(page)).toBeFocused();
    expect(await layout(page)).toEqual(before);
    await expect(name).toHaveValue("Synthetic unsaved name");
    await expect(card).toHaveValue("Synthetic unsaved role");
    expect(
      await card.evaluate(
        (element) => (element as unknown as { __kept?: boolean }).__kept,
      ),
      "not remounted",
    ).toBe(true);
    await expect(page).toHaveTitle("• Portfolio CMS");
  }
  await expect(nav(page), "the column stays hidden").toBeHidden();
});

test("the sign-in page has the stored theme, or the system's and its changes, and its own switch, which keeps what is typed and moves nothing", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  const grounds = await sampleGround(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/projects/");
  await expectGate(page);
  expect(await grounds()).toEqual([GROUND.light]);
  await page.emulateMedia({ colorScheme: "dark" });
  await expectTheme(page, "dark");
  expect(await storedTheme(page), "never written").toBeNull();

  const email = page.getByLabel("Email");
  await email.fill("synthetic@example.org");
  for (const [width, theme] of [
    [1280, "light"],
    [320, "dark"],
    [320, "light"],
  ] as const) {
    await page.setViewportSize({ width, height: 700 });
    const before = await layout(page);
    await press(page);
    await expectTheme(page, theme);
    await expect(themeSwitch(page)).toBeFocused();
    await expect(themeSwitch(page)).toHaveAttribute(
      "aria-pressed",
      String(theme === "dark"),
    );
    expect(await layout(page)).toEqual(before);
    await expect(email).toHaveValue("synthetic@example.org");
  }
  expect(await reflowProblems(page)).toEqual([]);
  // The choice, not the system's Dark, after a reload.
  await page.reload();
  await expectGate(page);
  expect(await grounds()).toEqual([GROUND.light]);
  await context.close();
});
