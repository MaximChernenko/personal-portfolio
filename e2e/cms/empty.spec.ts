// The empty list (story 8.1), on the server seeded with no Project, signed
// in with that server's own Owner.
import { expect, test } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  CMS_EMPTY_URL,
  signInWithBackupCode,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";

test.use({ baseURL: CMS_EMPTY_URL });

test("says there are no projects yet", async ({ page, request }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
  const watch = await watchPage(page);
  await page.goto("/projects/");
  await signInWithBackupCode(page, request, CMS_EMPTY_URL);
  await expect(page.getByText("No projects yet.")).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: "New project" }),
  ).toHaveAttribute("href", "/projects/edit/");
  await expect(page.getByRole("table")).toHaveCount(0);
  await expectNoBlockingViolations(page);
  await watch.expectClean();
});
