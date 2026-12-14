// The footer's Admin link to the CMS (story 8.1 follow-up), on the fixture
// build (apps/site `build` sets SITE_CMS_URL=https://cms.example.test/): an
// ordinary link after the contact group, in each Locale, opening in a new tab
// without an opener, named with its visually hidden new-tab note. It stays
// out of the header navigation. Chromium only (no engine-sensitive markup).
import { expect, test } from "@playwright/test";
import { reflowProblems } from "@e2e/support/reflow";

const CMS = "https://cms.example.test/";

const LOCALES = [
  { path: "/en/", name: "Admin (opens in a new tab)", text: "Admin" },
  {
    path: "/uk/",
    name: "Адмін (відкривається в новій вкладці)",
    text: "Адмін",
  },
] as const;

for (const { path, name, text } of LOCALES) {
  test(`the footer links to the CMS in a new tab on ${path}`, async ({
    page,
  }) => {
    await page.goto(path);
    const footer = page.getByRole("contentinfo");
    const admin = footer.getByRole("link", { name, exact: true });
    await expect(admin).toHaveAttribute("href", CMS);
    await expect(admin).toHaveAttribute("target", "_blank");
    await expect(admin).toHaveAttribute("rel", "noopener noreferrer");
    await expect(admin).toHaveText(new RegExp(`^${text}`));
    // A 44px target, after the contact links in reading order.
    expect((await admin.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const links = await footer
      .getByRole("link")
      .evaluateAll((all) => all.map((a) => a.getAttribute("href")));
    expect(links.at(-1)).toBe(CMS);
    // Not part of the site navigation.
    await expect(
      page.getByRole("banner").getByRole("link", { name: /admin|адмін/i }),
    ).toHaveCount(0);
  });
}

test("the footer with the Admin link reflows at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/uk/");
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: /^Адмін/ }),
  ).toBeVisible();
  expect(await reflowProblems(page)).toEqual([]);
});
