// Signs in once with a backup code (story 8.1) and saves the browser state
// the list specs share (OWNER_STATE). Specs that sign out sign in on their
// own, so this session is never ended by another test.
import { expect, test as setup } from "@playwright/test";
import {
  CMS_URL,
  OWNER_STATE,
  signInWithBackupCode,
  useOwnClient,
} from "@e2e/support/cms";

setup(
  "signs the Owner in once for the list specs",
  async ({ page, request }, testInfo) => {
    await useOwnClient(page, testInfo.workerIndex);
    await page.goto("/projects/");
    await signInWithBackupCode(page, request, CMS_URL);
    await expect(
      page.getByRole("heading", { level: 1, name: "Projects" }),
    ).toBeVisible();
    await page.context().storageState({ path: OWNER_STATE });
  },
);
