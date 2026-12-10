// Story 9.15: a page whose `/_next/static/` file is gone (a release deleted
// the deployment it came from) reloads once, and a repeat failure on the same
// path within the guard window does not reload again. Chromium only: the
// error-event path is standard DOM, the decision logic is unit-tested
// (apps/site/app/chunk-reload.test.ts). Against the static host, which
// answers 404 for the missing file as Pages does.
import { expect, test, type Page } from "@playwright/test";
import { hydrated } from "@e2e/support/page-health";

/** Appends a script element for a static chunk that does not exist. */
function loadMissingChunk(page: Page) {
  return page.evaluate(() => {
    const script = document.createElement("script");
    script.src = `/_next/static/chunks/missing-${Date.now()}.js`;
    document.head.append(script);
  });
}

test("a missing static chunk reloads the page once, then not again within the guard", async ({
  page,
}) => {
  await page.goto("/en/");
  await hydrated(page);

  const reloaded = page.waitForEvent("load");
  await loadMissingChunk(page);
  await reloaded;
  await hydrated(page);
  expect(
    await page.evaluate(() => sessionStorage.getItem("chunk-reload")),
  ).toMatch(/^\/en\/ \d+$/);

  let loads = 0;
  page.on("load", () => (loads += 1));
  await loadMissingChunk(page);
  // The failed request settles well within this; a reload would fire `load`.
  await page.waitForTimeout(1_000);
  expect(loads).toBe(0);
});
