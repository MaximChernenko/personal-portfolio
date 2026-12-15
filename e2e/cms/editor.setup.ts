// Signs in once on the editor server with its backup code (story 8.3) and
// saves the browser state the editor specs share (EDITOR_STATE). The
// serial specs (editor-serial.spec.ts) sign in on their own.
import { expect, test as setup } from "@playwright/test";
import {
  CMS_EDITOR_URL,
  EDITOR_STATE,
  signInWithBackupCode,
  useOwnClient,
} from "@e2e/support/cms";

setup(
  "signs the Owner in once for the editor specs",
  async ({ page, request }, testInfo) => {
    await useOwnClient(page, testInfo.workerIndex);
    await page.goto("/projects/");
    await signInWithBackupCode(page, request, CMS_EDITOR_URL);
    await expect(
      page.getByRole("heading", { level: 1, name: "Projects" }),
    ).toBeVisible();
    await page.context().storageState({ path: EDITOR_STATE });
  },
);
