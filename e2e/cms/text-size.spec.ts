// The reader's font size at 200% in the CMS (story 17.2; see
// e2e/site/text-size.spec.ts), on the seeded server: the list with its longest
// chips, an editor and sign-in's sibling pages, at 320 and 1280.
import { expect, test } from "@playwright/test";
import { OWNER_STATE, SEEDED_ROWS, useOwnClient } from "@e2e/support/cms";
import { reflowProblems } from "@e2e/support/reflow";
import { enlargeText, textThatDoesNotGrow } from "@e2e/support/text-size";

test.use({ storageState: OWNER_STATE });

test("every text grows and nothing is lost", async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
  const pending = SEEDED_ROWS[2].title;
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/projects/");
    const link = page.getByRole("link", { name: pending });
    await expect(link).toBeVisible();
    const check = async (label: string) => {
      const grown = await textThatDoesNotGrow(page, () => enlargeText(page));
      expect(grown, label).toEqual([]);
      expect(await reflowProblems(page), label).toEqual([]);
    };
    await check(`${width}px, list`);
    await link.click();
    await expect(page.getByLabel("Title EN", { exact: true })).toBeVisible();
    expect(await reflowProblems(page), `${width}px, editor`).toEqual([]);
    await page.goto("/profile/");
    await expect(
      page.getByRole("heading", { level: 1, name: "Profile" }),
    ).toBeVisible();
    await check(`${width}px, profile`);
  }
});
