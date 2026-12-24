// What opens and closes in the CMS (story 17.2; EXPERIENCE.md Motion), on the
// seeded server: dialogs, popups and panels move in, and closing one is done at
// once, whatever still fades: focus is back, and neither a key nor a press
// reaches it. Nothing moves under reduced motion.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { OWNER_STATE, SEEDED_ROWS, useOwnClient } from "@e2e/support/cms";

test.use({ storageState: OWNER_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const [, , pending] = SEEDED_ROWS;

async function openPending(page: Page) {
  await page.goto("/projects/");
  await page.getByRole("link", { name: pending.title }).click();
  await expect(page.getByLabel("Title EN", { exact: true })).toBeVisible();
}

const discard = (page: Page) =>
  page.getByRole("button", { name: "Discard changes" }).first();
const evidence = (page: Page) =>
  page.getByRole("combobox", { name: "Evidence label" });

/** Every opacity the element was painted with from now until `settled`. */
async function opacities(page: Page, selector: string) {
  await page.evaluate((css) => {
    const seen: number[] = [];
    (window as unknown as { __seen: number[] }).__seen = seen;
    const start = performance.now();
    const sample = () => {
      const element = document.querySelector(css);
      if (element && getComputedStyle(element).display !== "none") {
        seen.push(Number(getComputedStyle(element).opacity));
      }
      if (performance.now() - start < 400) requestAnimationFrame(sample);
    };
    sample();
  }, selector);
  return async () => {
    await page.waitForTimeout(420);
    return page.evaluate(
      () => (window as unknown as { __seen: number[] }).__seen,
    );
  };
}
const between = (values: readonly number[]) =>
  values.filter((value) => value > 0 && value < 1).length;

test("a dialog and a listbox fade in and out", async ({ page }) => {
  await openPending(page);
  for (const [trigger, layer] of [
    [discard(page), "dialog[open], dialog[inert]"],
    [evidence(page), "[role='listbox']"],
  ] as const satisfies readonly (readonly [Locator, string])[]) {
    const entering = await opacities(page, layer);
    await trigger.click();
    expect(between(await entering()), `${layer} in`).toBeGreaterThan(1);
    const leaving = await opacities(page, layer);
    await page.keyboard.press("Escape");
    expect(between(await leaving()), `${layer} away`).toBeGreaterThan(1);
    await expect(page.locator(layer).filter({ visible: true })).toHaveCount(0);
  }
});

test("closing returns focus and the page at once, and what still fades takes no key or press", async ({
  page,
}) => {
  await openPending(page);
  await evidence(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  // Escape and Tab with nothing between: the next stop is not in the list.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await expect(evidence(page)).not.toBeFocused();
  expect(
    await page.evaluate(
      () => document.activeElement?.closest("[role='listbox']") ?? null,
    ),
  ).toBeNull();
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(false);

  await discard(page).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const state = await page.evaluate(async () => {
    const open = document.querySelector<HTMLDialogElement>("dialog[open]")!;
    open.dispatchEvent(new Event("cancel", { cancelable: true }));
    await new Promise(requestAnimationFrame);
    // A frame later: closed, however much of it still shows.
    const { left, top, width, height } = open.getBoundingClientRect();
    return {
      open: open.open,
      inert: open.inert,
      scrolls: document.documentElement.style.overflow !== "hidden",
      focus: document.activeElement?.textContent,
      under: open.contains(
        document.elementFromPoint(left + width / 2, top + height / 2),
      ),
    };
  });
  expect(state).toEqual({
    open: false,
    inert: true,
    scrolls: true,
    focus: "Discard changes",
    under: false,
  });
  // Straight back in: the same dialog, live again.
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a popup reopened while it fades away is whole and usable again", async ({
  page,
}) => {
  await openPending(page);
  const trigger = evidence(page);
  await trigger.focus();
  await page.keyboard.press("Enter");
  const list = page.getByRole("listbox");
  await expect(list).toHaveCSS("opacity", "1");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await expect(list).toHaveCSS("opacity", "1");
  // Playwright refuses to click what is inert.
  await list.getByRole("option", { name: "Commercial" }).click();
  await expect(trigger).toHaveText("Commercial");
  await expect(list).toHaveCount(0);
});

test("nothing moves under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPending(page);
  const moving = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("*")].flatMap((element) =>
        [null, "::before", "::after", "::backdrop"].flatMap((pseudo) => {
          const style = getComputedStyle(element, pseudo);
          const moves =
            style.animationName !== "none" ||
            style.transitionDuration
              .split(",")
              .some((value) => parseFloat(value) !== 0);
          return moves ? [`${element.tagName}.${element.className}`] : [];
        }),
      ),
    );
  expect(await moving()).toEqual([]);
  await evidence(page).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  expect(await moving()).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await discard(page).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await moving()).toEqual([]);
});
