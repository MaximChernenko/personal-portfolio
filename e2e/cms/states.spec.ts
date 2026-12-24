// Interactive states in the CMS (story 17.2; DESIGN.md "Interactive states"),
// on the seeded server: one representative control of each family in each
// theme, the same tones and timing as the public site's
// (e2e/site/states.spec.ts), and a disabled control that answers nothing.
import { expect, test } from "@playwright/test";
import { OWNER_STATE, SEEDED_ROWS, useOwnClient } from "@e2e/support/cms";
import { expectNoStates, expectStates } from "@e2e/support/states";
import { storeTheme } from "@e2e/support/theme";

test.use({ storageState: OWNER_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const [, published] = SEEDED_ROWS;

for (const theme of ["dark", "light"] as const) {
  test(`every family answers hover and press in ${theme}; a disabled control does not`, async ({
    page,
  }) => {
    await storeTheme(page, theme);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/projects/");
    const nav = page.getByRole("navigation", { name: "CMS" });
    const title = page.getByRole("link", { name: published.title });
    await title.waitFor();
    await expectStates(page, {
      "nav item": nav.getByRole("link", { name: "Profile" }),
      "current nav item": nav.getByRole("link", { name: "Projects" }),
      "theme row": nav.getByRole("button", { name: "Dark theme" }),
      secondary: page.getByRole("link", { name: "New project" }),
      "linked title": title,
      disclosure: page.getByRole("button", { name: "What the states mean" }),
    });

    await title.click();
    const bold = page.getByRole("button", { name: /^Bold/ }).first();
    await bold.waitFor();
    const locale = page.getByRole("group", { name: "Title language" });
    await expectStates(page, {
      "data link": page.getByRole("link", { name: "Back to projects" }),
      field: page.getByLabel("Title EN", { exact: true }).locator(".."),
      "locale option": locale.getByRole("button", { name: /^УКР/ }),
      "chosen locale": locale.getByRole("button", { name: /^EN/ }),
      tool: bold,
      select: page.getByRole("combobox", { name: "Evidence label" }),
      "nav toggle": page.getByRole("button", { name: "Hide navigation" }),
    });

    await page.getByLabel("Title EN", { exact: true }).fill("Synthetic edit");
    const save = page.getByRole("button", { name: "Save", exact: true });
    await expectStates(page, { primary: save });
    await page.getByLabel("Title EN", { exact: true }).fill(published.title);
    await expect(save).toHaveAttribute("aria-disabled", "true");
    await expectNoStates(page, save);
  });
}
