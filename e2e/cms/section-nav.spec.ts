// The editors' in-page section navigation (refinement 2026-12-22) on the
// seeded server; nothing here saves. What only a browser can show: the list
// matches the sections on the page and follows the scrolling, a jump clears
// the sticky bar and keeps every unsaved edit, and each place it lives in
// (the nav column, the left gutter, the action bar) works by keyboard, by
// pointer and at 320px.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import { OWNER_STATE, useOwnClient } from "@e2e/support/cms";
import { expectActionBarLayout } from "@e2e/support/editor";

test.use({ storageState: OWNER_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const EDITORS = {
  Project: {
    first: "Title EN",
    sections: [
      "Overview",
      "Case study",
      "Key decisions",
      "Evidence",
      "Public ADRs",
      "Details",
    ],
  },
  Profile: {
    first: "Name EN",
    sections: [
      "Overview",
      "Contact",
      "CV",
      "Featured projects",
      "Experience",
      "Skills",
      "Education",
    ],
  },
} as const;
type Editor = keyof typeof EDITORS;

const firstField = (page: Page, editor: Editor) =>
  page.getByLabel(EDITORS[editor].first, { exact: true });
const column = (page: Page) =>
  page.getByRole("navigation", { name: "On this page" });
const jumpButton = (page: Page) =>
  page.getByRole("button", { name: "Jump to section" });
const popover = (page: Page) =>
  page.getByRole("dialog", { name: "On this page" });
const current = (list: Locator) => list.locator('[aria-current="location"]');
const region = (page: Page, name: string) =>
  page.getByRole("main").getByRole("region", { name, exact: true });
const bar = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" });

async function openEditor(page: Page, editor: Editor) {
  if (editor === "Profile") {
    await page.goto("/profile/");
  } else {
    await page.goto("/projects/");
    await page
      .getByRole("table")
      .getByRole("link", { name: "Sample project with pending changes" })
      .click();
  }
  await expect(firstField(page, editor)).toBeVisible();
}

/** The section's top, from the bottom of whatever is stuck to the top. */
async function gapAbove(page: Page, name: string): Promise<number> {
  const top = (await region(page, name).boundingBox())!.y;
  const box = (await bar(page).boundingBox())!;
  return box.y < 1 ? top - box.height : top;
}

for (const editor of ["Project", "Profile"] as const) {
  const { sections } = EDITORS[editor];

  test(`${editor}: the nav column lists the sections and follows the scrolling, one by one, without moving anything`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openEditor(page, editor);
    const list = column(page);
    await expect(list.getByRole("link")).toHaveText([...sections]);
    await expect(current(list)).toHaveText("Overview");
    const place = (await list.boundingBox())!;
    // Down in steps shorter than any section: each becomes current in turn.
    const seen = await page.evaluate(async () => {
      const names: string[] = [];
      const nav = document.querySelector('nav[aria-label="On this page"]')!;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      for (let y = 0; y <= max + 40; y += 40) {
        window.scrollTo(0, y);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const name = nav.querySelector("[aria-current]")!.textContent;
        if (names.at(-1) !== name) names.push(name);
      }
      return names;
    });
    expect(seen).toEqual([...sections]);
    // In place, but for the sticky column's subpixel rounding.
    const after = (await list.boundingBox())!;
    expect(Math.abs(after.y - place.y)).toBeLessThan(1);
    expect(after.height).toBe(place.height);
  });

  test(`${editor}: a jump clears the action bar, takes focus and keeps unsaved edits, the editors and the URL`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openEditor(page, editor);
    const first = firstField(page, editor);
    await first.fill("Synthetic unsaved edit");
    const status = bar(page).getByRole("status");
    await expect(status).toHaveText("Unsaved changes");
    // Every control of the form, by identity: none is mounted again.
    await page.evaluate(() => {
      const store = window as unknown as { __controls: Element[] };
      store.__controls = [
        ...document.querySelectorAll("form :is(input, [contenteditable])"),
      ];
    });
    const url = page.url();
    const entries = await page.evaluate(() => window.history.length);
    for (const name of [...sections].reverse()) {
      const link = column(page).getByRole("link", { name });
      await link.click();
      await expect(region(page, name)).toBeFocused();
      await expect(link).toHaveAttribute("aria-current", "location");
      await expect(current(column(page))).toHaveCount(1);
      expect(await gapAbove(page, name), name).toBeGreaterThanOrEqual(8);
    }
    // The first two can reach the top: they rest just under the bar.
    expect(await gapAbove(page, "Overview")).toBeLessThan(32);
    expect(page.url()).toBe(url);
    expect(await page.evaluate(() => window.history.length)).toBe(entries);
    await expect(first).toHaveValue("Synthetic unsaved edit");
    await expect(status).toHaveText("Unsaved changes");
    expect(
      await page.evaluate(() =>
        (window as unknown as { __controls: Element[] }).__controls.every(
          (element) => element.isConnected,
        ),
      ),
    ).toBe(true);
    // Tab goes on from the section's first control.
    await page.keyboard.press("Tab");
    expect(
      await region(page, "Overview").evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
  });

  test(`${editor}: with the nav column hidden, the gutter's button opens the list by keyboard`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openEditor(page, editor);
    await page.getByRole("button", { name: "Hide navigation" }).click();
    await expect(column(page)).toBeHidden();
    const button = jumpButton(page);
    await expect(button).toHaveCount(1);
    await button.focus();
    await page.keyboard.press("Enter");
    const list = popover(page);
    await expect(list.getByRole("link")).toHaveText([...sections]);
    await expect(current(list)).toBeFocused();
    await expectNoBlockingViolations(page);
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(current(list)).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(list).toBeHidden();
    await expect(region(page, sections[1])).toBeFocused();
    await expect(button).toBeInViewport();
    await expect(
      page.getByRole("button", { name: "Show navigation" }),
    ).toBeVisible();
  });

  test(`${editor}: on a phone the action bar keeps the control in reach, in two rows, down to 320px`, async ({
    page,
  }) => {
    for (const [width, height] of [
      [390, 664],
      [375, 553],
      [320, 568],
    ] as const) {
      await page.setViewportSize({ width, height });
      await openEditor(page, editor);
      // Unsaved: the Profile's bar gives its reason up, as a Project's.
      await firstField(page, editor).fill("Synthetic unsaved edit");
      await expectActionBarLayout(page);
      await page.evaluate(() => window.scrollTo(0, 600));
      const button = jumpButton(page);
      await expect(button).toBeInViewport({ ratio: 1 });
      const target = (await button.boundingBox())!;
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
      expect((await bar(page).boundingBox())!.height).toBeLessThan(120);
      await button.click();
      const list = popover(page);
      await expect(list).toBeInViewport({ ratio: 1 });
      await expect(list.getByRole("link")).toHaveText([...sections]);
      await list.getByRole("link", { name: sections[1] }).click();
      await expect(list).toBeHidden();
      await expect(region(page, sections[1])).toBeFocused();
      const gap = await gapAbove(page, sections[1]);
      expect(gap, `${width}`).toBeGreaterThanOrEqual(8);
      expect(gap, `${width}`).toBeLessThan(32);
      await expect(button).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      // Scrolled on while the list was closed: it opens on the section there.
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      await button.click();
      await expect(current(list)).toHaveText(sections.at(-1)!);
      await page.keyboard.press("Escape");
      // Leave without the browser's unsaved-changes prompt.
      page.once("dialog", (dialog) => void dialog.accept());
    }
  });
}

test("a page without sections has no section navigation", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/projects/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(column(page)).toHaveCount(0);
    await expect(jumpButton(page)).toHaveCount(0);
  }
});
