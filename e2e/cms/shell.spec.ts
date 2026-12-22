// The CMS shell and list layout after the maintenance pass (2026-12-16), on
// the seeded server with the shared session: the nav column from bp-max and
// hiding it (kept across reloads, out of the tab order, focus handled, the
// page never remounted); the list's delayed loading indicator; state chips
// on one line with sized columns; short pages that fill the viewport
// without scrolling. Interception only holds a real request. Refinement
// 2026-12-21: the nav column stays in view while a long page scrolls, and
// hiding or showing it never moves the content (five cycles, both editors).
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

test("from 1280px the nav column stays in view while a long page scrolls, shown or hidden, and scrolls itself when the window is short", async ({
  page,
}) => {
  const signOut = () => nav(page).getByRole("button", { name: "Sign out" });
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 600 });
    await page.goto("/profile/");
    await expect(page.getByLabel("Name EN", { exact: true })).toBeVisible();
    const before = (await page.getByRole("main").boundingBox())!;
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(300);
    const column = (await nav(page).boundingBox())!;
    // At the very end of the page the sticky column ends with its container,
    // whose height may be a fraction of a pixel short of the scroll.
    expect(Math.abs(column.y), `${width}`).toBeLessThan(1);
    expect(column.height).toBe(600);
    await expect(nav(page).getByText("Portfolio CMS")).toBeInViewport();
    await expect(signOut()).toBeInViewport();
    await expect(
      page.getByRole("button", { name: "Hide navigation" }),
    ).toBeInViewport();
    // The content keeps its place: no shift, no horizontal scrollbar.
    expect((await page.getByRole("main").boundingBox())!.x).toBe(before.x);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
  }
  // Hidden, then shown again while scrolled: still at the top.
  await page.getByRole("button", { name: "Hide navigation" }).click();
  await expect(
    page.getByRole("button", { name: "Show navigation" }),
  ).toBeInViewport();
  await page.getByRole("button", { name: "Show navigation" }).click();
  await expect(signOut()).toBeInViewport();
  expect(Math.abs((await nav(page).boundingBox())!.y)).toBeLessThan(1);
  // A window shorter than the nav: the nav scrolls on its own, and focus
  // brings Sign out into view.
  await page.setViewportSize({ width: 1440, height: 200 });
  expect(
    await nav(page).evaluate(
      (element) => element.scrollHeight > element.clientHeight,
    ),
  ).toBe(true);
  await signOut().focus();
  await expect(signOut()).toBeInViewport();
  // Below 1280px the top bar is unchanged: it scrolls away with the page.
  await page.setViewportSize({ width: 1024, height: 600 });
  expect(
    await nav(page).evaluate((element) => getComputedStyle(element).position),
  ).toBe("static");
});

/**
 * The content at a viewport line: its element and offset, kept on the page
 * so the same element is measured after every toggle.
 */
async function markContent(page: Page): Promise<number> {
  return page.evaluate(() => {
    const store = window as unknown as { __mark?: Element };
    if (store.__mark === undefined) {
      const main = document.querySelector("main")!.getBoundingClientRect();
      const hit = document.elementFromPoint(
        main.left + main.width / 2,
        window.innerHeight / 2,
      )!;
      store.__mark = hit.closest("label, h2, h3, p, li, input") ?? hit;
    }
    return store.__mark.getBoundingClientRect().top;
  });
}

/** Waits until the column's slide (CSS transitions) has finished. */
async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().length === 0);
}

/** Presses a toggle as a person does: a real click, or the keyboard. */
async function pressToggle(page: Page, name: string, by: "pointer" | "key") {
  const button = page.getByRole("button", { name });
  if (by === "key") {
    await button.evaluate((element) => element.focus({ preventScroll: true }));
    await page.keyboard.press("Enter");
    return;
  }
  // A real pointer press (a locator click would scroll the button into
  // view first, which no person's click does).
  const box = await button.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  await page.mouse.click(box.x, box.y);
}

for (const editor of ["Profile", "Project"] as const) {
  test(`${editor} editor: five hide and show cycles keep the content where it was, at the top, middle and bottom`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    if (editor === "Profile") {
      await page.goto("/profile/");
    } else {
      await page.goto("/projects/");
      await page.getByRole("table").getByRole("link").first().click();
    }
    await expect(
      page
        .getByLabel("Name EN", { exact: true })
        .or(page.getByLabel("Title EN", { exact: true })),
    ).toBeVisible();
    for (const at of [0, 0.5, 1]) {
      await page.evaluate((fraction) => {
        delete (window as unknown as { __mark?: Element }).__mark;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo(0, Math.round(max * fraction));
      }, at);
      const start = await markContent(page);
      // At the top the page stays at the top (a natural boundary, where a
      // reflow above the content may move it). Elsewhere the same content
      // stays at the same height in the viewport, unless the page became
      // too short to keep it there and rests at the bottom (or had just
      // been, so the browser keeps that place). Never any drift: every
      // hide ends where the first did, every show where the first did.
      const ends = { hide: [] as number[], show: [] as number[] };
      let clamped = false;
      const expectInPlace = async (kind: "hide" | "show", label: string) => {
        await settled(page);
        const { y, max } = await page.evaluate(() => ({
          y: window.scrollY,
          max: document.documentElement.scrollHeight - window.innerHeight,
        }));
        if (at === 0) {
          expect(y, label).toBe(0);
          return;
        }
        const mark = await markContent(page);
        const atBottom = Math.abs(y - max) < 1;
        const moved = Math.abs(mark - start);
        expect(
          moved < 2 || atBottom || clamped,
          `${label}: moved ${moved}`,
        ).toBe(true);
        clamped = moved >= 2 && atBottom;
        ends[kind].push(mark);
        expect(Math.abs(mark - ends[kind][0]!), `${label}: drift`).toBeLessThan(
          2,
        );
      };
      for (let cycle = 0; cycle < 5; cycle += 1) {
        const by = cycle % 2 === 0 ? "pointer" : "key";
        await pressToggle(page, "Hide navigation", by);
        await expect(
          page.getByRole("button", { name: "Show navigation" }),
        ).toBeFocused();
        await expectInPlace(
          "hide",
          `${editor} at ${at}, hide ${cycle + 1} (${by})`,
        );
        await pressToggle(page, "Show navigation", by);
        await expect(
          page.getByRole("button", { name: "Hide navigation" }),
        ).toBeFocused();
        await expectInPlace(
          "show",
          `${editor} at ${at}, show ${cycle + 1} (${by})`,
        );
      }
    }
  });
}
