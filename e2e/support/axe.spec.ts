// Proves the axe gate itself (axe-gate project, Chromium): serious and critical
// violations fail with rule id and element named; moderate findings pass.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  AXE_TAGS,
  blockingViolations,
  expectNoBlockingViolations,
} from "./axe";

const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";

function fixture(body: string): string {
  return `<!doctype html><html lang="en"><head><title>Fixture</title></head><body>${body}</body></html>`;
}

test("names serious and critical violations with their elements", async ({
  page,
}) => {
  await page.setContent(
    fixture(
      `<main><h1>Fixture</h1><img src="${PIXEL}"><button></button></main>`,
    ),
  );

  const violations = await blockingViolations(page);
  const imageAlt = violations.find((line) => line.includes("image-alt"));
  const buttonName = violations.find((line) => line.includes("button-name"));

  expect(imageAlt).toMatch(
    /^\[critical\] image-alt: .+ \(https:\/\/dequeuniversity\.com\/.+\) targets: .*img/,
  );
  expect(buttonName).toMatch(
    /^\[critical\] button-name: .+ \(https:\/\/dequeuniversity\.com\/.+\) targets: .*button/,
  );
  await expect(expectNoBlockingViolations(page)).rejects.toThrow(/image-alt/);
});

test("does not report moderate findings", async ({ page }) => {
  await page.setContent(fixture("<main><p>No heading</p></main>"));

  // axe does find the missing <h1> (moderate), but the gate ignores it.
  const all = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  const headingOne = all.violations.find(
    (violation) => violation.id === "page-has-heading-one",
  );
  expect(headingOne?.impact).toBe("moderate");

  expect(await blockingViolations(page)).toEqual([]);
  await expectNoBlockingViolations(page);
});

test("checks the colours of the other theme too, then restores the first (story 17.1)", async ({
  page,
}) => {
  const html = fixture(
    `<main><h1>Fixture</h1><p>Readable in Dark only</p></main>`,
  )
    .replace("<html", '<html data-theme="dark"')
    .replace(
      "</head>",
      `<style>body { background: #000; color: #fff; }
       [data-theme="light"] p { background: #fff; color: #ddd; }</style></head>`,
    );
  await page.setContent(html);
  expect(await blockingViolations(page)).toEqual([]);
  await expect(expectNoBlockingViolations(page)).rejects.toThrow(
    /\(other theme\) \[serious\] color-contrast/,
  );
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
