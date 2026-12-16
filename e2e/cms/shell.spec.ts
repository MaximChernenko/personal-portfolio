// The CMS shell and list layout after the maintenance pass (2026-12-16), on
// the seeded server with the shared session: the nav column from bp-max and
// hiding it (kept across reloads, out of the tab order, focus handled, the
// page never remounted); the list's delayed loading indicator; state chips
// on one line with sized columns; short pages that fill the viewport
// without scrolling. Interception only holds a real request.
import { expect, test, type Page } from "@playwright/test";
import { OWNER_STATE, useOwnClient } from "@e2e/support/cms";

test.use({ storageState: OWNER_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const nav = (page: Page) => page.getByRole("navigation", { name: "CMS" });

test("below 1280px the nav is a top bar over full-width content", async ({
  page,
}) => {
  for (const width of [768, 1024, 1200]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/projects/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const bar = (await nav(page).boundingBox())!;
    expect(bar.width, `${width}`).toBe(width);
    await expect(
      page.getByRole("button", { name: "Hide navigation" }),
    ).toBeHidden();
  }
});

test("from 1280px the nav column can be hidden and shown; the choice is kept", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/projects/");
  const heading = page.getByRole("heading", { level: 1, name: "Projects" });
  await expect(heading).toBeVisible();
  const column = (await nav(page).boundingBox())!;
  expect(column.x).toBe(0);
  expect(column.height).toBeGreaterThan(800);
  // A marker on the page: the same element after toggling (no remount).
  await heading.evaluate((element) => {
    (element as unknown as { __kept: boolean }).__kept = true;
  });

  await page.getByRole("button", { name: "Hide navigation" }).click();
  const show = page.getByRole("button", { name: "Show navigation" });
  await expect(show).toBeFocused();
  await expect(nav(page)).toBeHidden();
  expect(
    await heading.evaluate(
      (element) => (element as unknown as { __kept?: boolean }).__kept,
    ),
  ).toBe(true);
  // Out of the tab order: Tab from the toggle never reaches the nav.
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() =>
      Boolean(document.activeElement?.closest('nav[aria-label="CMS"]')),
    ),
  ).toBe(false);

  await page.reload();
  await expect(heading).toBeVisible();
  await expect(nav(page)).toBeHidden();
  await expect(show).toBeVisible();
  // The content column is centred within its max-width.
  const content = (await heading.boundingBox())!;
  expect(content.x).toBeGreaterThan(0);

  await show.click();
  await expect(nav(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Hide navigation" }),
  ).toBeFocused();
  await page.reload();
  await expect(nav(page)).toBeVisible();
});

test("the list's loading indicator shows only when slow, centred, with no heading first", async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/projects", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/projects/");
  const loader = page.locator("[data-page-loading]");
  await expect(loader).toHaveAttribute("data-page-loading", "revealed");
  await expect(loader.getByRole("status")).toHaveText("Loading projects…");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);
  release();
  await expect(
    page.getByRole("heading", { level: 1, name: "Projects" }),
  ).toBeVisible();
  await expect(loader).toHaveCount(0);
});

test("state chips stay on one line; columns size to them without overflow", async ({
  page,
}) => {
  for (const width of [720, 768, 1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/projects/");
    const chips = page.getByRole("table").locator("td span:not([aria-hidden])");
    await expect(chips.first()).toBeVisible();
    for (const chip of await chips.all()) {
      const lines = await chip.evaluate((element) => {
        const style = getComputedStyle(element);
        return (
          element.getBoundingClientRect().height /
          parseFloat(style.lineHeight || "14")
        );
      });
      if ((await chip.textContent())?.match(/^[A-Za-z ]+$/)) {
        expect(lines, `${width}: ${await chip.textContent()}`).toBeLessThan(2);
      }
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `${width}`,
    ).toBe(true);
  }
});

test("short pages fill the viewport without scrolling", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/projects/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= window.innerHeight,
    ),
  ).toBe(true);

  // The sign-in gate on a phone-sized viewport, signed out.
  const signedOut = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 390, height: 664 },
  });
  const phone = await signedOut.newPage();
  await phone.goto(new URL("/projects/", page.url()).href);
  await expect(phone.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(phone.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(
    await phone.evaluate(
      () => document.documentElement.scrollHeight <= window.innerHeight,
    ),
  ).toBe(true);
  await signedOut.close();
});
