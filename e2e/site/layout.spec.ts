// Public layout corrections of the maintenance pass (2026-12-16), Chromium
// only: the footer's links evenly spaced (Admin included), the mobile
// header's second row with the first row's breathing room, and a short page
// whose footer rests at the bottom of the viewport without scrolling.
import { expect, test } from "@playwright/test";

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
    .getByRole("link", { name: "Contact" })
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
    await page.goto("/en/");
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
