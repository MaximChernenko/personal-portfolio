// Public layout corrections of the maintenance pass (2026-12-16), Chromium
// only: the footer's links evenly spaced (Admin included), the mobile
// header's second row with the first row's breathing room, and a short page
// whose footer rests at the bottom of the viewport without scrolling.
// Refinement 2026-12-20: the Contact plate's keys follow the plate's own
// width, and the English Fallback notice keeps one presentation.
import { expect, test, type Page } from "@playwright/test";
import { reflowProblems } from "@e2e/support/reflow";
import { LANGUAGE_GROUP } from "./pages";

test("the footer's links, Admin included, sit at one even gap", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/en/");
  const links = page.getByRole("contentinfo").getByRole("link");
  const boxes = await Promise.all(
    (await links.all()).map(async (link) => (await link.boundingBox())!),
  );
  // Three contacts, the accessibility statement (story 19.2) and Admin.
  expect(boxes.length).toBe(5);
  const gaps = boxes
    .slice(1)
    .map((box, index) => box.x - (boxes[index]!.x + boxes[index]!.width));
  for (const gap of gaps) expect(Math.abs(gap - gaps[0]!)).toBeLessThan(1);
});

// The footer's own target size (Owner, 2026-12-31), above WCAG 2.5.8's 24px.
for (const [path, width] of [
  ["/en/", 390],
  ["/uk/", 390],
  ["/uk/", 320],
] as const) {
  test(`wrapped footer links on ${path} at ${width}px stand 32px apart, each its own target`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(path);
    const links = await page.getByRole("contentinfo").getByRole("link").all();
    const boxes = await Promise.all(
      links.map(async (link) => (await link.boundingBox())!),
    );
    for (const [index, a] of boxes.entries()) {
      expect(a.height).toBe(32);
      expect(a.width).toBeGreaterThanOrEqual(24);
      for (const b of boxes.slice(index + 1)) {
        const apart =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        expect(apart).toBe(true);
      }
    }
    const rows = [...new Set(boxes.map(({ y }) => Math.round(y)))];
    expect(rows).toHaveLength(2);
    expect(rows[1]! - rows[0]!).toBe(32);
  });
}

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

// The page cells (Owner, 2026-12-22; story 17.2). In the narrow header's row 2
// Work and Profile share the free width equally, labels centred, and the
// current page's bar spans the label; in the one-row header each cell is as
// wide as its padded label and the bar fills it.
for (const [locale, page_, label] of [
  ["en", "work", "Work"],
  ["en", "profile", "Profile"],
  ["uk", "work", "Роботи"],
  ["uk", "profile", "Профіль"],
] as const) {
  test(`the header's cells and current bar on /${locale}/${page_}/`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/${page_}/`);
    await page.evaluate(() => document.fonts.ready);
    const nav = page.getByRole("banner").getByRole("navigation");
    const cell = nav.getByRole("link", { name: label, exact: true });
    await expect(cell).toHaveAttribute("aria-current", "page");
    for (const [width, oneRow] of [
      [320, false],
      [360, false],
      [719, false],
      [863, false],
      [864, true],
      [1280, true],
    ] as const) {
      await page.setViewportSize({ width, height: 800 });
      const { cells, bar } = await nav.evaluate((element) => {
        const cells = [...element.querySelectorAll("a")].map((link) => {
          const box = link.getBoundingClientRect();
          const border = parseFloat(
            getComputedStyle(link).borderInlineStartWidth,
          );
          const range = document.createRange();
          range.selectNodeContents(link);
          const text = range.getBoundingClientRect();
          return {
            left: box.left,
            width: box.width,
            height: box.height,
            before: text.left - box.left - border,
            after: box.right - text.right,
          };
        });
        const current = element.querySelector("[aria-current]")!;
        const drawn = [current, current.firstElementChild!]
          .map((host) => ({ host, style: getComputedStyle(host, "::after") }))
          .filter(({ style }) => style.content !== "none");
        const { host, style } = drawn[0]!;
        const box = host.getBoundingClientRect();
        return {
          cells,
          bar: {
            count: drawn.length,
            acrossCell: host === current,
            width: parseFloat(style.width),
            hostWidth: box.width,
            tracking: parseFloat(getComputedStyle(host).letterSpacing),
            height: parseFloat(style.height),
            bottomGap: current.getBoundingClientRect().bottom - box.bottom,
          },
        };
      });
      for (const { before, after, height } of cells) {
        expect(Math.abs(before - after), `${width}: centred`).toBeLessThan(1);
        expect(height).toBeGreaterThanOrEqual(44);
      }
      if (!oneRow) {
        const [work, profile] = cells;
        expect(
          Math.abs(work!.width - profile!.width),
          `${width}: equal cells`,
        ).toBeLessThan(1);
        // No free space is left before the switches.
        const language = (await page.locator(LANGUAGE_GROUP).boundingBox())!;
        expect(language.x - (profile!.left + profile!.width)).toBeCloseTo(8, 0);
      }
      expect(bar.count).toBe(1);
      expect(bar.height).toBe(3);
      expect(bar.bottomGap).toBeCloseTo(0, 0);
      expect(bar.acrossCell, `${width}`).toBe(oneRow);
      const spans = oneRow ? bar.hostWidth : bar.hostWidth - bar.tracking;
      expect(Math.abs(bar.width - spans), `${width}`).toBeLessThan(1.1);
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

// A ledger's key column and gap take 25 to 30% of the row on a tablet (they
// were a fixed 288px, 44% at 768px) and the same 288px on a wide screen.
for (const path of ["/en/profile/", "/uk/profile/", "/uk/accessibility/"]) {
  test(`the ledgers on ${path} leave a tablet's width to their content`, async ({
    page,
  }) => {
    for (const [width, least, most] of [
      [768, 0.25, 0.3],
      [820, 0.25, 0.3],
      [1024, 0.25, 0.3],
      [1440, 288 / 1344, 288 / 1344],
    ] as const) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(path);
      // The Contact plate's rows have a key column of their own.
      const contents = page.locator(
        'main section:not([aria-labelledby$="contact-heading"]) :is(li > h3 + p, li > h3 + div, dl > div > dd)',
      );
      const shares = await contents.evaluateAll((elements) =>
        elements.map((element) => {
          const row = element.parentElement!.getBoundingClientRect();
          return (element.getBoundingClientRect().x - row.x) / row.width;
        }),
      );
      expect(shares.length).toBeGreaterThan(3);
      for (const share of shares) {
        expect(share).toBeGreaterThanOrEqual(least - 0.001);
        expect(share).toBeLessThanOrEqual(most + 0.001);
      }
      expect(await reflowProblems(page)).toEqual([]);
      if (path.endsWith("/accessibility/")) {
        // The Contact plate stands in line with the text above it.
        const plate = page.locator("main").getByRole("region").last();
        const text = (await contents.last().boundingBox())!;
        expect((await plate.boundingBox())!.x).toBeCloseTo(text.x, 0);
      }
    }
  });
}
