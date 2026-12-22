// Public layout corrections of the maintenance pass (2026-12-16), Chromium
// only: the footer's links evenly spaced (Admin included), the mobile
// header's second row with the first row's breathing room, and a short page
// whose footer rests at the bottom of the viewport without scrolling.
// Refinement 2026-12-20: the Contact plate's keys follow the plate's own
// width, and the English Fallback notice keeps one presentation.
import { expect, test, type Page } from "@playwright/test";

test("the footer's links, Admin included, sit at one even gap", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/en/");
  const links = page.getByRole("contentinfo").getByRole("link");
  const boxes = await Promise.all(
    (await links.all()).map(async (link) => (await link.boundingBox())!),
  );
  expect(boxes.length).toBe(4);
  const gaps = boxes
    .slice(1)
    .map((box, index) => box.x - (boxes[index]!.x + boxes[index]!.width));
  for (const gap of gaps) expect(Math.abs(gap - gaps[0]!)).toBeLessThan(1);
});

test("the mobile header's second row has the first row's spacing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/");
  const banner = page.getByRole("banner");
  const header = (await banner.boundingBox())!;
  const contact = (await banner
    .getByRole("button", { name: "Contact" })
    .boundingBox())!;
  const language = (await banner
    .getByRole("link", { name: /^УКР/ })
    .boundingBox())!;
  // Row 1: Contact's space above it; row 2: the switch's space below it.
  const above = contact.y - header.y;
  const below = header.y + header.height - (language.y + language.height);
  expect(above).toBeGreaterThanOrEqual(5);
  expect(Math.abs(below - above)).toBeLessThanOrEqual(2);
});

test("a short page fills the viewport; its footer rests at the bottom", async ({
  page,
}) => {
  for (const viewport of [
    { width: 1280, height: 1100 },
    { width: 1024, height: 1366 },
  ]) {
    await page.setViewportSize(viewport);
    // The not-found page: the Homepage is no longer short (story 14.3).
    await page.goto("/en/work/not-in-fixture/");
    const footer = (await page.getByRole("contentinfo").boundingBox())!;
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= window.innerHeight,
      ),
    ).toBe(true);
    expect(Math.abs(footer.y + footer.height - viewport.height)).toBeLessThan(
      1,
    );
  }
});

/** Each Contact row's key and value boxes, and whether the page overflows. */
async function contactRows(page: Page) {
  // The Contact region's plate (the readout bay, story 13.2, is a dl too).
  return page
    .getByRole("main")
    .getByRole("region", { name: "Контакти" })
    .locator("dl")
    .evaluate((plate) => ({
      plate: plate.getBoundingClientRect().width,
      rows: [...plate.querySelectorAll("dt")].map((key) => {
        const k = key.getBoundingClientRect();
        const v = key.nextElementSibling!.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(key).lineHeight);
        return {
          keyLeft: k.left,
          keyLines: Math.round(k.height / line),
          keyBottom: k.bottom,
          valueLeft: v.left,
          valueTop: v.top,
          valueRight: v.right,
        };
      }),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
}

test("the Contact plate: one key column from the plate's own width, on one line while it fits, stacked when narrow", async ({
  page,
}) => {
  // Full content width (tablet): keys beside values, the longest Ukrainian
  // key ("Електронна пошта") on one line, every value on one left edge.
  for (const width of [820, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/uk/");
    const { rows, overflow, plate } = await contactRows(page);
    expect(rows.length).toBe(3);
    expect(overflow).toBe(false);
    for (const row of rows) {
      expect(row.keyLines, `${width}: a key on one line`).toBe(1);
      expect(row.valueLeft).toBeGreaterThan(row.keyLeft);
      expect(Math.abs(row.valueLeft - rows[0]!.valueLeft)).toBeLessThan(1);
      expect(row.valueRight).toBeLessThanOrEqual(rows[0]!.keyLeft + plate);
    }
  }
  // The narrow desktop column, and mobile: each key above its value.
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/uk/");
    const { rows, overflow } = await contactRows(page);
    expect(overflow).toBe(false);
    for (const row of rows) {
      expect(Math.abs(row.valueLeft - row.keyLeft)).toBeLessThan(1);
      expect(row.valueTop).toBeGreaterThanOrEqual(row.keyBottom - 1);
    }
  }
});

// Refinement 2026-12-22: the current page's bar. In the mobile row 2 it spans
// the label (the first cell has no start padding, so a cell-wide bar overhung
// one side); in the one-row header it fills the evenly padded cell.
for (const [locale, page_, label] of [
  ["en", "work", "Work"],
  ["en", "profile", "Profile"],
  ["uk", "work", "Роботи"],
  ["uk", "profile", "Профіль"],
] as const) {
  test(`the header's current bar is symmetric on /${locale}/${page_}/`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/${page_}/`);
    await page.evaluate(() => document.fonts.ready);
    const cell = page
      .getByRole("banner")
      .getByRole("link", { name: label, exact: true });
    await expect(cell).toHaveAttribute("aria-current", "page");
    for (const width of [320, 360, 390, 719, 720, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const { start, end, header, height } = await cell.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(element);
        const text = range.getBoundingClientRect();
        const bar = getComputedStyle(element, "::after");
        const style = getComputedStyle(element);
        const left =
          box.left +
          parseFloat(style.borderInlineStartWidth) +
          parseFloat(bar.insetInlineStart);
        // The text ends with its last letter's tracking.
        const tracking = parseFloat(style.letterSpacing);
        return {
          start: text.left - left,
          end: left + parseFloat(bar.width) - (text.right - tracking),
          header: element.closest("header")!.getBoundingClientRect(),
          height: parseFloat(bar.height),
        };
      });
      expect(height).toBe(3);
      // One-row: the tracking after the label is part of the padded cell.
      expect(Math.abs(start - end), `${width}`).toBeLessThan(1.2);
      if (width < 720) expect(Math.abs(start), `${width}`).toBeLessThan(0.5);
      else expect(start, `${width}`).toBeGreaterThan(12);
      expect(header.width).toBe(width);
    }
  });
}

test("the primary action's arrow is drawn, level with the label's capitals", async ({
  page,
}) => {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/en/");
    await page.evaluate(() => document.fonts.ready);
    const action = page.getByRole("main").getByRole("link", {
      name: "View work",
      exact: true,
    });
    const arrow = action.locator('svg[aria-hidden="true"]');
    const box = (await action.boundingBox())!;
    const mark = (await arrow.boundingBox())!;
    const size = await action.evaluate((element) =>
      parseFloat(getComputedStyle(element).fontSize),
    );
    expect(box.height).toBe(56);
    expect(mark.width / size).toBeCloseTo(17 / 15, 1);
    expect(
      Math.abs(mark.y + mark.height / 2 - (box.y + box.height / 2)),
    ).toBeLessThan(1);
  }
});
