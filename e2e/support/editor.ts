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

/** Chooses an Evidence Label option with the pointer. */
export async function chooseEvidenceLabel(
  page: Page,
  label: "Not chosen yet" | "Commercial" | "Personal",
): Promise<void> {
  await page.getByRole("combobox", { name: "Evidence label" }).click();
  await page.getByRole("option", { name: label, exact: true }).click();
}
