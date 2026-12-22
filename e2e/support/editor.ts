// Helpers for the Project editor's controls (story 8.3 UX upgrade): the
// per-field EN / УКР switch, the rich-text editor, technology chips, the
// month-and-year picker and the Evidence Label select. They drive the real
// controls the way the Owner does (keyboard and pointer), never the DOM.
import { expect, type Locator, type Page } from "@playwright/test";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * A field's control by its name: "Title EN", "Summary УКР" (each locale's
 * control is labelled "‹Field› ‹EN|УКР›"), "Add a technology", "Ongoing".
 */
export const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });

/** Shows one locale of a localized field with its own EN / УКР switch. */
export async function showLocale(
  page: Page,
  name: string,
  token: "EN" | "УКР",
): Promise<void> {
  await page
    .getByRole("group", { name: `${name} language` })
    .getByRole("button", { name: new RegExp(`^${token}`) })
    .click();
}

/** The text of each top-level block of a rich-text editor, in order. */
export function blockTexts(editor: Locator): Promise<string[]> {
  return editor.evaluate((element) =>
    [...element.children].map((child) => child.textContent ?? ""),
  );
}

/** Asserts a rich-text editor's blocks read `lines` (polls). */
export async function expectBlocks(
  editor: Locator,
  lines: readonly string[],
): Promise<void> {
  await expect.poll(() => blockTexts(editor)).toEqual(lines);
}

/**
 * Replaces a rich-text editor's content by typing: each line a paragraph,
 * "" an empty one; no lines leaves it empty.
 */
export async function typeRichText(
  page: Page,
  editor: Locator,
  ...lines: string[]
): Promise<void> {
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  for (const [index, line] of lines.entries()) {
    if (index > 0) await page.keyboard.press("Enter");
    if (line !== "") await page.keyboard.insertText(line);
  }
}

/** Adds technologies through the add input, each with Enter. */
export async function addTechnologies(
  page: Page,
  ...names: string[]
): Promise<void> {
  const input = field(page, "Add a technology");
  for (const name of names) {
    await input.fill(name);
    await input.press("Enter");
  }
}

/** The technology chips' names, in order. */
export const chipNames = (page: Page) =>
  page
    .getByRole("list", { name: "Technologies" })
    .getByRole("listitem")
    .allInnerTexts()
    .then((texts) => texts.map((text) => text.trim()));

/** A date picker's trigger, named "‹label› ‹shown value›". */
export const datePicker = (
  scope: Page | Locator,
  label: "Start date" | "End date",
) => scope.getByRole("button", { name: new RegExp(`^${label} `) });

/**
 * Opens a date picker and chooses a month of a year, through the year grid;
 * the picker inside `scope` when given (one Profile entry, story 13.3).
 */
export async function chooseMonth(
  page: Page,
  label: "Start date" | "End date",
  year: number,
  month: number,
  scope: Page | Locator = page,
): Promise<void> {
  await datePicker(scope, label).click();
  const popover = page.getByRole("dialog", { name: label });
  await popover.getByRole("button", { name: /choose another year$/ }).click();
  const target = popover.getByRole("button", {
    name: String(year),
    exact: true,
  });
  for (let page = 0; page < 20 && !(await target.isVisible()); page += 1) {
    const range = await popover.getByText(/^\d{4}–\d{4}$/).innerText();
    const first = Number(range.slice(0, 4));
    await popover
      .getByRole("button", {
        name: year < first ? "Earlier years" : "Later years",
      })
      .click();
  }
  await target.click();
  await popover
    .getByRole("button", { name: `${MONTHS[month - 1]} ${year}` })
    .click();
  await expect(popover).toBeHidden();
}

/**
 * Whether every match inside an open popover can be pressed: nothing is
 * painted over its centre (story 14.2, popovers in entity cards).
 */
export const uncovered = (items: Locator) =>
  items.evaluateAll((elements) =>
    elements.every((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      const top = document.elementFromPoint(x + width / 2, y + height / 2);
      return top !== null && element.contains(top);
    }),
  );

/** Chooses an Evidence Label option with the pointer. */
export async function chooseEvidenceLabel(
  page: Page,
  label: "Not chosen yet" | "Commercial" | "Personal",
): Promise<void> {
  await page.getByRole("combobox", { name: "Evidence label" }).click();
  await page.getByRole("option", { name: label, exact: true }).click();
}

/**
 * The shared action bar's layout rules (refinements 2026-12-21 and
 * 2026-12-22), at the current viewport: every button keeps the 44px target
 * and a one-line label; the DOM, and so Tab, follows the order the bar reads
 * in, left to right, top to bottom; each row of buttons ends at the bar's
 * right edge; the status is beside the buttons or on a row above them;
 * nothing overflows horizontally. Below 640px: [Jump to section] and Save on
 * one row, Preview and Publish across the whole next one; wider: Preview,
 * Publish, Save.
 */
export async function expectActionBarLayout(page: Page): Promise<void> {
  // After a viewport change the bar may still be moving between its top
  // and bottom places: check once it has settled.
  await expect(() => checkActionBarLayout(page)).toPass({ timeout: 5_000 });
}

async function checkActionBarLayout(page: Page): Promise<void> {
  const bar = page.getByRole("region", { name: "Editor actions" });
  const layout = await bar.evaluate((element) => {
    const style = getComputedStyle(element);
    const right =
      element.getBoundingClientRect().right - parseFloat(style.paddingRight);
    const left =
      element.getBoundingClientRect().left + parseFloat(style.paddingLeft);
    // [Show message] and [Jump to section] too, for the order alone.
    const controls = [...element.querySelectorAll("a, button")]
      .map((control) => control.getBoundingClientRect())
      .map(({ top, left, height }) => ({ middle: top + height / 2, left }));
    const actions = [...element.querySelectorAll("a, button")].filter(
      (control) => /^(Preview|Publish|Sav)/.test(control.textContent ?? ""),
    );
    const buttons = actions.map((button) => {
      const box = button.getBoundingClientRect();
      return {
        label: (button.textContent ?? "").trim(),
        top: box.top,
        left: box.left,
        right: box.right,
        height: box.height,
        clipped: button.scrollWidth > button.clientWidth + 1,
      };
    });
    const status = element.querySelector("[role=status]")!;
    const statusBox = status.getBoundingClientRect();
    return {
      twoRows: !window.matchMedia("(min-width: 40rem)").matches,
      left,
      right,
      controls,
      buttons,
      status: {
        text: (status.textContent ?? "").trim(),
        top: statusBox.top,
        bottom: statusBox.bottom,
        right: statusBox.right,
      },
      overflow:
        document.documentElement.scrollWidth > window.innerWidth ||
        element.scrollWidth > element.clientWidth + 1,
    };
  });
  expect(layout.overflow, "horizontal overflow").toBe(false);
  const save: unknown = expect.stringMatching(/^Sav/);
  const open: unknown[] = ["Preview", expect.stringMatching(/^Publish/)];
  expect(layout.buttons.map((button) => button.label)).toEqual(
    layout.twoRows ? [save, ...open] : [...open, save],
  );
  // Rows are at least a button apart.
  const reading = [...layout.controls].sort((a, b) =>
    Math.abs(a.middle - b.middle) > 22 ? a.middle - b.middle : a.left - b.left,
  );
  expect(reading, "Tab moves in reading order").toEqual(layout.controls);
  if (layout.twoRows) {
    const [first, preview, publish] = layout.buttons;
    expect(preview!.top).toBeGreaterThanOrEqual(first!.top + first!.height);
    expect(publish!.top).toBeCloseTo(preview!.top, 0);
    expect(Math.abs(preview!.left - layout.left)).toBeLessThan(1);
    expect(publish!.left - preview!.right).toBeLessThan(12);
  }
  for (const button of layout.buttons) {
    expect(button.height, `${button.label}: one line, 44px`).toBeLessThan(46);
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.clipped, `${button.label}: label not clipped`).toBe(false);
  }
  // Each row's last button at the bar's right edge.
  const rows = new Map<number, number>();
  for (const button of layout.buttons) {
    const row = Math.round(button.top);
    rows.set(row, Math.max(rows.get(row) ?? 0, button.right));
  }
  for (const end of rows.values()) {
    expect(Math.abs(end - layout.right)).toBeLessThan(1);
  }
  const first = layout.buttons[0]!;
  if (layout.status.text !== "" && layout.status.bottom > first.top) {
    // On a row of buttons: before the first one there (a phone's two rows put
    // it beside Save).
    const beside = layout.buttons.find(
      (button) => button.top + button.height > layout.status.top,
    )!;
    expect(layout.status.right).toBeLessThanOrEqual(beside.left);
  }
}
