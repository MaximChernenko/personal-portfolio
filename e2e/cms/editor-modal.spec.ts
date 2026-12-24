// The page behind the CMS's modal dialogs (story 15.1, lib/modal-dialog.ts):
// it does not scroll while one is open, keeps its place and its layout, and
// scrolls again however the dialog went away. One dialog of each kind: a
// confirmation, a sheet and the image dialog.
import { expect, test, type Page } from "@playwright/test";
import {
  CONFIRM_FALLBACK,
  EDITOR_STATE,
  seedProject,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import { field } from "@e2e/support/editor";

test.use({
  storageState: EDITOR_STATE,
  // For the test of a scrollbar that takes room.
  launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
});

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const text = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Synthetic." }] },
  ],
};

let count = 0;
async function open(
  page: Page,
  request: Parameters<typeof seedProject>[0],
): Promise<void> {
  count += 1;
  const project = await seedProject(request, {
    body: {
      title: { en: `Synthetic modal ${Date.now()} ${count}` },
      summary: { en: text },
      role: { en: text },
      keyOutcomes: { en: text },
    },
    governance: { evidenceLabel: "personal", ndaSensitive: false },
  });
  await page.goto(`/projects/edit/?id=${project.id}`);
  await expect(field(page, "Role EN")).toBeVisible();
}

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

/** The wheel over the middle of the page; resolves to how far it scrolled. */
async function wheel(page: Page, by: number): Promise<number> {
  const before = await scrollY(page);
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, by);
  // Scrolling is asynchronous; so is not scrolling.
  await page.waitForTimeout(200);
  return (await scrollY(page)) - before;
}

const rootStyle = (page: Page) =>
  page.evaluate(() => {
    const { overflow, paddingInlineEnd } = document.documentElement.style;
    return { overflow, paddingInlineEnd };
  });
const UNLOCKED = { overflow: "", paddingInlineEnd: "" };

const actions = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" });
const imageTool = (page: Page) =>
  page
    .getByRole("toolbar", { name: "Role EN formatting" })
    .getByRole("button", { name: "Image", exact: true });

test("the page behind a confirmation, a sheet and the image dialog stays where it is", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  await open(page, request);
  await field(page, "Role EN").click();
  await page.keyboard.type("Edited. ");
  expect(await wheel(page, 300)).toBeGreaterThan(0);
  const place = await scrollY(page);

  const dialogs = [
    {
      name: /^Sign out\?/,
      show: () =>
        page.getByRole("button", { name: "Sign out", exact: true }).click(),
    },
    {
      name: /^Leave|unsaved/i,
      show: () =>
        page
          .getByRole("navigation")
          .getByRole("link", { name: "Profile", exact: true })
          .click(),
    },
    { name: "Add an image", show: () => imageTool(page).click() },
  ];
  for (const { name, show } of dialogs) {
    await show();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    // A press may first bring its own control into view.
    const held = await scrollY(page);
    expect(await wheel(page, 400)).toBe(0);
    expect(await wheel(page, -400)).toBe(0);
    // Over the backdrop as well.
    await page.mouse.move(5, 5);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(200);
    expect(await scrollY(page)).toBe(held);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await scrollY(page)).toBe(held);
    expect(await rootStyle(page)).toEqual(UNLOCKED);
  }
  expect(Math.abs((await scrollY(page)) - place)).toBeLessThan(400);
  expect(Math.abs(await wheel(page, 200))).toBeGreaterThan(0);
  await watch.expectClean();
});

test("a press outside closes a dialog as Escape does; a press that starts or ends inside does not", async ({
  page,
  request,
}) => {
  await open(page, request);
  await field(page, "Role EN").click();
  await page.keyboard.type("Edited. ");
  const dialogs = [
    {
      name: /^Sign out\?/,
      show: () =>
        page.getByRole("button", { name: "Sign out", exact: true }).click(),
    },
    {
      name: /^Leave|unsaved/i,
      show: () =>
        page
          .getByRole("navigation")
          .getByRole("link", { name: "Profile", exact: true })
          .click(),
    },
    { name: "Add an image", show: () => imageTool(page).click() },
  ];
  for (const { name, show } of dialogs) {
    await show();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    const inside = { x: box.x + box.width / 2, y: box.y + 8 };
    const outside = { x: box.x - 20, y: box.y + box.height / 2 };
    // Right after the opening it may be a double click's second press.
    await page.mouse.click(outside.x, outside.y);
    await page.waitForTimeout(550);
    await expect(dialog).toBeVisible();
    // Its own padding is inside.
    await page.mouse.click(inside.x, inside.y);
    for (const [from, to] of [
      [inside, outside],
      [outside, inside],
    ] as const) {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 3 });
      await page.mouse.up();
    }
    await expect(dialog).toBeVisible();
    // No ring around the dialog itself, whatever key follows a press in it.
    await page.keyboard.press("Shift");
    await expect(dialog).toHaveCSS("outline-style", "none");
    await page.mouse.click(outside.x, outside.y);
    await expect(dialog).toBeHidden();
    expect(await rootStyle(page)).toEqual(UNLOCKED);
  }
  await expect(field(page, "Role EN")).toContainText("Edited.");
});

test("Escape closes a dialog even when something else on the page claims the key", async ({
  page,
  request,
}) => {
  // As a browser extension does: before the page's own scripts.
  await page.addInitScript(() => {
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true,
    );
  });
  await open(page, request);
  await field(page, "Role EN").click();
  await page.keyboard.type("Edited. ");
  for (const { name, show } of [
    { name: "Add an image", show: () => imageTool(page).click() },
    {
      name: /^Sign out\?/,
      show: () =>
        page.getByRole("button", { name: "Sign out", exact: true }).click(),
    },
  ]) {
    await show();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await rootStyle(page)).toEqual(UNLOCKED);
  }
});

test("a dialog opened again at once keeps the focus where it is moved", async ({
  page,
  request,
}) => {
  await open(page, request);
  await imageTool(page).click();
  const dialog = page.getByRole("dialog", { name: "Add an image" });
  await expect(dialog).toBeVisible();
  const choose = dialog.getByRole("button", { name: "Choose a file" });
  await choose.focus();
  // The last closing's event, which a browser sends late.
  await dialog.evaluate((el) => el.dispatchEvent(new Event("close")));
  await expect(choose).toBeFocused();
});

test("leaving the page from a dialog unlocks the next page", async ({
  page,
  request,
}) => {
  await open(page, request);
  await field(page, "Role EN").click();
  await page.keyboard.type("Edited. ");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Profile", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /leave|discard/i }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Profile" }),
  ).toBeVisible();
  expect(await rootStyle(page)).toEqual(UNLOCKED);
  await expect(actions(page)).toBeVisible();
  expect(await wheel(page, 200)).toBeGreaterThan(0);
});

test("Escape, pressed again and again while a request runs, loses neither the dialog nor the page", async ({
  page,
  request,
}) => {
  await open(page, request);
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/publish", async (route) => {
    await held;
    await route.fulfill({
      status: 409,
      contentType: "application/problem+json",
      body: JSON.stringify({
        title: "Conflict",
        status: 409,
        code: "nda_publish_blocked",
      }),
    });
  });
  await actions(page)
    .getByRole("button", { name: "Publish", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: /^Publish project/ });
  await dialog.getByRole("button", { name: CONFIRM_FALLBACK }).click();
  // The browser closes it by itself after a few.
  for (let press = 0; press < 6; press += 1) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(50);
  }
  // Nor does a press outside.
  await page.waitForTimeout(550);
  await page.mouse.click(5, 300);
  await expect(dialog).toBeVisible();
  answer();
  await expect(dialog.getByRole("alert")).toContainText("Not published");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await rootStyle(page)).toEqual(UNLOCKED);
  expect(await wheel(page, 200)).toBeGreaterThan(0);
});

test("menus, tooltips and popovers never lock the page", async ({
  page,
  request,
}) => {
  await open(page, request);
  await field(page, "Role EN").click();
  await page
    .getByRole("toolbar", { name: "Role EN formatting" })
    .getByRole("button", { name: "Link", exact: true })
    .click();
  await expect(page.getByLabel("Link address")).toBeVisible();
  expect(await rootStyle(page)).toEqual(UNLOCKED);
  expect(await wheel(page, 200)).toBeGreaterThan(0);
});

test("a scrollbar that takes room leaves it: nothing moves sideways", async ({
  page,
  request,
}) => {
  // Classic scrollbars, on a system that overlays them too.
  await page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("::-webkit-scrollbar { width: 15px }");
    document.adoptedStyleSheets.push(sheet);
  });
  await open(page, request);
  const box = () =>
    page.evaluate(() => {
      const at = (selector: string) => {
        const { left, width } = document
          .querySelector(selector)!
          .getBoundingClientRect();
        return [left, width];
      };
      return [at("main"), at("h1"), at('[role="toolbar"]')];
    });
  expect(
    await page.evaluate(
      () => window.innerWidth - document.documentElement.clientWidth,
    ),
  ).toBe(15);
  const before = await box();
  await imageTool(page).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await rootStyle(page)).toEqual({
    overflow: "hidden",
    paddingInlineEnd: "15px",
  });
  expect(await box()).toEqual(before);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await box()).toEqual(before);
});

test("a closing dialog only fades: it stays where it is, at its size, also when the page's scrollbar comes back", async ({
  page,
  request,
}) => {
  await page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("::-webkit-scrollbar { width: 15px }");
    document.adoptedStyleSheets.push(sheet);
  });
  await open(page, request);
  // A centred dialog, and the full-screen sheet below 720px.
  for (const width of [1280, 600]) {
    await page.setViewportSize({ width, height: 700 });
    await actions(page)
      .getByRole("button", { name: "Publish", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: /^Publish project/ });
    await expect(dialog).toHaveCSS("opacity", "1");
    await expect(dialog).toHaveCSS("transform", "none");
    const { before, seen } = await dialog.evaluate(async (element) => {
      const place = () => {
        const box = element.getBoundingClientRect();
        return [box.left, box.top, box.width, box.height].join(" ");
      };
      const before = place();
      const seen: string[] = [];
      element.dispatchEvent(new Event("cancel", { cancelable: true }));
      for (;;) {
        await new Promise(requestAnimationFrame);
        const { display, opacity } = getComputedStyle(element);
        if (display === "none") return { before, seen };
        if (Number(opacity) < 1) seen.push(place());
      }
    });
    expect(seen.length, `${width}px: it fades`).toBeGreaterThan(1);
    expect([...new Set(seen)], `${width}px`).toEqual([before]);
  }
});

test.describe("on a phone", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 300 },
  });

  test("a finger scrolls the sheet, to its end and past it, never the page", async ({
    page,
    request,
  }) => {
    await open(page, request);
    await imageTool(page).tap();
    const dialog = page.getByRole("dialog", { name: "Add an image" });
    await expect(dialog).toBeVisible();
    const held = await scrollY(page);
    const client = await page.context().newCDPSession(page);
    const swipe = () =>
      client.send("Input.synthesizeScrollGesture", {
        x: 160,
        y: 250,
        yDistance: -200,
        speed: 2_000,
        gestureSourceType: "touch",
      });
    const inside = () => dialog.evaluate((el) => el.scrollTop);
    const end = await dialog.evaluate(
      (el) => el.scrollHeight - el.clientHeight,
    );
    expect(end).toBeGreaterThan(0);
    for (let turn = 0; turn < 12 && (await inside()) < end - 1; turn += 1) {
      await swipe();
    }
    expect(await inside()).toBeGreaterThanOrEqual(end - 1);
    await swipe();
    expect(await scrollY(page)).toBe(held);
    await dialog.getByRole("button", { name: "Cancel" }).last().tap();
    await expect(dialog).toBeHidden();
    expect(await scrollY(page)).toBe(held);
    await swipe();
    expect(await scrollY(page)).toBeGreaterThan(held);
  });
});
