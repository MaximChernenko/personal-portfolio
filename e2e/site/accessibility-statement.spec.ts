// The accessibility statement (FR-43, story 19.2): reached from the footer of
// every page, in the page's Locale, dated, with its sections and a way to
// write to the Owner. Smoke, CSP, axe and layout run through PAGES. Chromium
// only: ordinary text and a link.
import { expect, test } from "@playwright/test";
import { LOCALES, routePath } from "@portfolio/contracts";
import { reflowProblems } from "@e2e/support/reflow";
import { NOT_FOUND, PAGES, PROFILE, UI } from "./pages";

const HEADINGS = {
  en: [
    "Target",
    "Accessibility features",
    "What was checked",
    "Known limitations",
    "Report a problem",
  ],
  uk: [
    "Мета",
    "Можливості доступності",
    "Що перевірено",
    "Відомі обмеження",
    "Повідомити про проблему",
  ],
} as const;
const DATE = {
  en: /^Last updated: \d{1,2} [A-Z][a-z]+ \d{4}$/,
  uk: /^Останнє оновлення: \d{1,2} \p{Ll}+ \d{4}$/u,
} as const;

test("every page's footer leads to the statement in its Locale", async ({
  request,
}) => {
  for (const { path, locale } of [...PAGES, ...NOT_FOUND]) {
    const html = await (await request.get(path)).text();
    const footer = html.slice(html.indexOf("<footer"));
    const href = routePath({ kind: "accessibility", locale });
    expect(footer, path).toMatch(
      new RegExp(`<a[^>]* href="${href}"[^>]*>${UI[locale].accessibility}</a>`),
    );
  }
});

for (const locale of LOCALES) {
  test(`the ${locale} statement is dated and says what was checked`, async ({
    page,
  }) => {
    await page.goto(routePath({ kind: "home", locale }));
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: UI[locale].accessibility, exact: true })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`${routePath({ kind: "accessibility", locale })}$`),
    );
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(
      UI[locale].accessibility,
    );
    await expect(main.getByText(DATE[locale])).toBeVisible();
    await expect(main).toContainText(/WCAG\)? 2\.2/);
    for (const name of HEADINGS[locale]) {
      await expect(main.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    await expect(main.getByRole("link").first()).toHaveAttribute(
      "href",
      PROFILE.contact.email!.href,
    );
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await reflowProblems(page)).toEqual([]);
  });
}
