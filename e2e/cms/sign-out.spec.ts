// Sign out (story 8.1): with sessions of their own (never the shared one),
// the gate shows in place with focus on its heading, and a reload stays
// signed out; a failed sign-out says so and keeps the session.
import { expect, test } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  CMS_URL,
  expectGate,
  pageAlert,
  signInWithBackupCode,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";

test("signs out to the gate, which a reload keeps", async ({
  page,
  request,
}, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
  const watch = await watchPage(page);
  await page.goto("/projects/");
  await signInWithBackupCode(page, request, CMS_URL);
  await expect(page.getByRole("table")).toBeVisible();

  const response = page.waitForResponse("**/api/auth/sign-out");
  await page
    .getByRole("navigation", { name: "CMS" })
    .getByRole("button", { name: "Sign out" })
    .click();
  expect((await response).status()).toBe(200);
  await expectGate(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in" }),
  ).toBeFocused();
  await expect(page).toHaveTitle("Sign in – Portfolio CMS");

  await page.reload();
  await expectGate(page);
  await watch.expectClean();
});

test("a failed sign-out says so and keeps the session", async ({
  page,
  request,
}, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
  const watch = await watchPage(page);
  await page.goto("/projects/");
  await signInWithBackupCode(page, request, CMS_URL);
  await expect(page.getByRole("table")).toBeVisible();

  // A network failure: the suite's aborted-request kind of interception.
  await page.route("**/api/auth/sign-out", (route) => route.abort());
  const nav = page.getByRole("navigation", { name: "CMS" });
  await nav.getByRole("button", { name: "Sign out" }).click();
  await expect(pageAlert(page)).toHaveText("Could not sign out. Try again.");
  await expect(nav).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await expectNoBlockingViolations(page);

  await page.unroute("**/api/auth/sign-out");
  await page.reload();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(nav.getByRole("button", { name: "Sign out" })).toBeVisible();
  await watch.expectClean();
});
