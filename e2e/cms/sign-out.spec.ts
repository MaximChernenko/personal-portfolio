// Backup-code sessions on the seeded server (story 8.1): signing in with a
// backup code at the requested URL, and Sign out with sessions of their own
// (never the shared one): it asks first, in one dialog that also names
// unsaved changes (story 8.5), and Cancel keeps everything; then the gate
// shows in place with focus on its heading, a reload stays signed out, and a
// failed sign-out says so and keeps the session. Every test here verifies a backup code for the same Owner, and the
// API serializes that with a compare-and-swap (a concurrent loser gets 409),
// so these tests run one at a time; no other seeded-server spec uses a
// backup code (auth.setup.ts runs before all of them).
import { expect, test, type Page } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  backupCode,
  CMS_URL,
  expectGate,
  pageAlert,
  signInWithBackupCode,
  submitPassword,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";

test.describe.configure({ mode: "serial" });

/** Every request path the page makes, in order. */
function recordPaths(page: Page): string[] {
  const paths: string[] = [];
  page.on("request", (request) => paths.push(new URL(request.url()).pathname));
  return paths;
}

test("signs in with password and an unhyphenated backup code", async ({
  page,
  request,
}, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
  const watch = await watchPage(page);
  const paths = recordPaths(page);
  await page.goto("/projects/?x=1");
  await submitPassword(page);
  await page.getByRole("button", { name: "Use a backup code" }).click();
  const code = page.getByLabel("Backup code");
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute("autocomplete", "off");
  await expectNoBlockingViolations(page);

  expect(paths, "no Owner request before sign-in").not.toContain(
    "/api/projects",
  );

  await code.fill((await backupCode(request, CMS_URL)).replace("-", ""));
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Projects" }),
  ).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  expect(new URL(page.url()).search).toBe("?x=1");
  const signedIn = paths.indexOf("/api/auth/two-factor/verify-backup-code");
  expect(signedIn).toBeGreaterThan(-1);
  expect(paths.indexOf("/api/projects")).toBeGreaterThan(signedIn);
  await watch.expectClean();
});

test("signs out to the gate, which a reload keeps", async ({
  page,
  request,
}, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
  const watch = await watchPage(page);
  await page.goto("/projects/");
  await signInWithBackupCode(page, request, CMS_URL);
  await expect(page.getByRole("table")).toBeVisible();

  // Unsaved changes in the editor (the Draft; nothing is saved).
  await page.getByRole("link", { name: "Untitled project" }).click();
  const title = page.getByLabel("Title EN", { exact: true });
  await title.fill("Unsaved before sign-out");
  await expect(page).toHaveTitle("• Portfolio CMS");
  const url = page.url();
  const nav = page.getByRole("navigation", { name: "CMS" });
  const dialog = page.getByRole("dialog", { name: "Sign out?" });
  const signOutPaths = recordPaths(page);

  // Cancel keeps the session, the route and the editor state.
  await nav.getByRole("button", { name: "Sign out" }).click();
  await expect(dialog).toHaveAccessibleDescription(
    "You will need to sign in again using your password and two-factor authentication. Your unsaved changes on this page will be lost.",
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(page.url()).toBe(url);
  await expect(title).toHaveValue("Unsaved before sign-out");
  expect(signOutPaths).not.toContain("/api/auth/sign-out");

  // Confirmed once: no second (leave) dialog, straight to the gate.
  const response = page.waitForResponse("**/api/auth/sign-out");
  await nav.getByRole("button", { name: "Sign out" }).click();
  await dialog.getByRole("button", { name: "Sign out" }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectGate(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in" }),
  ).toBeFocused();
  await expect(page).toHaveTitle("Portfolio CMS");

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
  // Without unsaved changes the dialog says only what signing out means.
  const dialog = page.getByRole("dialog", { name: "Sign out?" });
  await expect(dialog).toHaveAccessibleDescription(
    "You will need to sign in again using your password and two-factor authentication.",
  );
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expectNoBlockingViolations(page);
  await dialog.getByRole("button", { name: "Sign out" }).click();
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
