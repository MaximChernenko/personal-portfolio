// The delayed session-loading indicator (story 8.1 follow-up) on the real
// API. Fast checks: the indicator is never revealed and the resolved page
// renders at once. Slow checks: the real `get-session` request is held (then
// continued unchanged, or aborted for the failure case), the indicator fades
// in after the delay, and the resolved page replaces it as soon as the
// answer arrives. Nothing here fakes a response.
import { expect, test, type Page } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  expectGate,
  OWNER_STATE,
  pageAlert,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";

const LOADER = "[data-session-loading]";

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

/** Records whether the indicator is ever revealed, from the first paint on. */
async function recordReveal(page: Page): Promise<() => Promise<boolean>> {
  await page.addInitScript(() => {
    const flag = window as unknown as { __revealed?: boolean };
    flag.__revealed = false;
    new MutationObserver(() => {
      if (document.querySelector('[data-session-loading="revealed"]')) {
        flag.__revealed = true;
      }
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-session-loading"],
    });
  });
  return () =>
    page.evaluate(
      () => (window as unknown as { __revealed: boolean }).__revealed,
    );
}

/** Holds `get-session` until released; then continues or aborts it. */
async function holdSession(page: Page, outcome: "continue" | "abort") {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/auth/get-session", async (route) => {
    await held;
    await (outcome === "abort" ? route.abort() : route.continue());
  });
  return release;
}

/** The indicator is shown: revealed and fully opaque, with its status. */
async function expectRevealed(page: Page) {
  const loader = page.locator(LOADER);
  await expect(loader).toHaveAttribute("data-session-loading", "revealed");
  await expect(loader).toHaveCSS("opacity", "1");
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Loading…",
  );
}

test.describe("fast session check", () => {
  test("signed out: the gate renders and the indicator is never shown", async ({
    page,
  }) => {
    const revealed = await recordReveal(page);
    const watch = await watchPage(page);
    await page.goto("/projects/");
    await expectGate(page);
    await expect(page.locator(LOADER)).toHaveCount(0);
    // Past the reveal delay: the cleared timer never shows it late.
    await page.waitForTimeout(400);
    expect(await revealed()).toBe(false);
    await watch.expectClean();
  });

  test.describe("signed in", () => {
    test.use({ storageState: OWNER_STATE });

    test("the list renders and the indicator is never shown", async ({
      page,
    }) => {
      const revealed = await recordReveal(page);
      const watch = await watchPage(page);
      await page.goto("/projects/");
      await expect(page.getByRole("table")).toBeVisible();
      await page.waitForTimeout(400);
      expect(await revealed()).toBe(false);
      await expect(page.locator(LOADER)).toHaveCount(0);
      await watch.expectClean();
    });
  });
});

test.describe("slow session check", () => {
  test("signed out: the indicator fades in, then the gate replaces it", async ({
    page,
  }) => {
    const release = await holdSession(page, "continue");
    await page.goto("/projects/?x=1");
    await expectRevealed(page);
    await expect(page.locator(LOADER)).toHaveCSS(
      "transition-duration",
      "0.16s",
    );
    await expect(page.getByRole("navigation", { name: "CMS" })).toHaveCount(0);
    await expectNoBlockingViolations(page);
    release();
    await expectGate(page);
    await expect(page.locator(LOADER)).toHaveCount(0);
  });

  test("failure: the indicator gives way to the network message", async ({
    page,
  }) => {
    const release = await holdSession(page, "abort");
    await page.goto("/projects/");
    await expectRevealed(page);
    release();
    await expect(pageAlert(page)).toHaveText(
      "Could not reach the CMS. Check your connection and try again.",
    );
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page.locator(LOADER)).toHaveCount(0);
  });

  test("reduced motion: the indicator appears without a fade", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const release = await holdSession(page, "continue");
    await page.goto("/");
    await expectRevealed(page);
    await expect(page.locator(LOADER)).toHaveCSS("transition-duration", "0s");
    release();
    await expectGate(page);
  });

  test.describe("signed in", () => {
    test.use({ storageState: OWNER_STATE });

    test("the indicator fades in, then the list replaces it", async ({
      page,
    }) => {
      const release = await holdSession(page, "continue");
      await page.goto("/projects/");
      await expectRevealed(page);
      await expect(page.getByRole("table")).toHaveCount(0);
      release();
      await expect(page.getByRole("table")).toBeVisible();
      await expect(page.locator(LOADER)).toHaveCount(0);
    });
  });
});
