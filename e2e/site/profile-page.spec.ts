// The Profile page and the Homepage readout (story 13.2) from the fixture
// export's Profile, in both Locales: every populated field rendered where
// Design Notes place it, the Anonymized entry as its descriptor, sections in
// order with their §NN keys, the introduction not repeated (FR-2), and the
// readout's cells, entries and decorative bar. Smoke, CSP and axe run
// through PAGES; the Ukrainian English Fallback Profile is proved in the
// build test and in CMS Preview (e2e/cms/profile.spec.ts).
import { expect, test } from "@playwright/test";
import { LOCALES, routePath, type RichText } from "@portfolio/contracts";
import { PROFILE, UI } from "./pages";

/** The plain text of a rich-text document's first paragraph. */
function firstParagraph(doc: RichText): string {
  const first = doc.content?.[0];
  return first?.type === "paragraph"
    ? (first.content ?? [])
        .map((node) => (node.type === "text" ? node.text : ""))
        .join("")
    : "";
}

const years = (
  period: { start: { year: number }; end?: { year: number } },
  ongoing: string,
) =>
  period.end === undefined
    ? `${period.start.year} – ${ongoing}`
    : period.end.year === period.start.year
      ? String(period.start.year)
      : `${period.start.year} – ${period.end.year}`;

for (const locale of LOCALES) {
  const ui = UI[locale];
  const page$ = PROFILE.locales[locale];
  const PATH = routePath({ kind: "profile", locale });

  test.describe(`Profile page ${PATH}`, () => {
    test.use({ javaScriptEnabled: false });

    test("renders the Profile's fields in design order", async ({ page }) => {
      await page.goto(PATH);
      await expect(page).toHaveTitle(`${ui.profile} — ${ui.name}`);
      const breadcrumb = page.getByRole("navigation", { name: ui.breadcrumb });
      await expect(breadcrumb.getByRole("link")).toHaveCount(1);
      await expect(
        breadcrumb.getByRole("link", { name: ui.home, exact: true }),
      ).toBeVisible();
      await expect(breadcrumb.locator('[aria-current="page"]')).toContainText(
        ui.profile,
      );
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(
        page$.name,
      );

      // The lead pairs: the professional title, then primary expertise.
      const lead = main.locator("dl").first();
      await expect(lead.locator("dt")).toHaveText([...ui.profileKeys]);
      await expect(lead.locator("dd")).toHaveText([
        page$.professionalTitle,
        page$.primaryExpertise!,
      ]);

      // §01 Experience, §02 Skills, §03 Education, then the Contact plate.
      await expect(main.getByRole("heading", { level: 2 })).toHaveText([
        ...ui.profileSections,
        ui.contact,
      ]);
      await expect(
        main.locator('section [aria-hidden="true"]', { hasText: /^§\d\d$/ }),
      ).toHaveText(["§01", "§02", "§03"]);

      const experience = main.getByRole("region", {
        name: ui.profileSections[0],
      });
      const entries = experience.locator("ol > li");
      await expect(entries).toHaveCount(page$.experience.length);
      for (const [index, entry] of page$.experience.entries()) {
        const item = entries.nth(index);
        await expect(item.getByRole("heading", { level: 3 })).toHaveText(
          entry.roleTitle,
        );
        // Named: the employer; Anonymized: its neutral descriptor.
        await expect(item).toContainText(entry.employer);
        await expect(item).toContainText(firstParagraph(entry.summary));
        const { year, month } = entry.period.start;
        await expect(item.locator("time").first()).toHaveAttribute(
          "datetime",
          `${year}-${String(month).padStart(2, "0")}`,
        );
      }
      // The summary's link, to another website, in a new tab.
      await expect(
        experience.locator('a[href="https://example.org/fixture-experience"]'),
      ).toHaveAttribute("target", "_blank");

      const skills = main.getByRole("region", { name: ui.profileSections[1] });
      for (const group of page$.skills) {
        await expect(
          skills.getByRole("heading", { level: 3, name: group.name }),
        ).toBeVisible();
      }
      await expect(
        skills
          .getByRole("listitem")
          .filter({ hasNot: page.getByRole("heading") }),
      ).toHaveText(page$.skills.flatMap((group) => group.skills));

      const education = main.getByRole("region", {
        name: ui.profileSections[2],
      });
      for (const entry of page$.education) {
        await expect(
          education.getByRole("heading", { level: 3, name: entry.institution }),
        ).toBeVisible();
        await expect(education).toContainText(entry.qualification);
      }

      // The introduction is not repeated on a deep page (FR-2).
      await expect(main).not.toContainText(page$.introduction[0]!);
      // The synthetic Anonymized source name is nowhere.
      expect(await page.content()).not.toContain("Quillfeather");
    });
  });

  const HOME = routePath({ kind: "home", locale });

  test.describe(`Homepage readout ${HOME}`, () => {
    test("shows primary expertise and the newest entries, with no Role cell, then View work", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(HOME);
      const bay = page.getByRole("region", { name: ui.readout });
      await expect(bay.locator("dt")).toHaveText([...ui.readoutKeys]);
      await expect(bay.locator("dd").first()).toHaveText(
        page$.primaryExpertise!,
      );
      const entries = bay.locator("ol > li");
      await expect(entries).toHaveText(
        page$.experience
          .slice(0, 4)
          .map(
            (entry) =>
              `${entry.roleTitle} · ${entry.employer} · ${years(entry.period, ui.ongoing)}`,
          ),
      );
      // From bp-medium, with two entries, the decorative bar is drawn.
      await expect(bay.locator('svg[aria-hidden="true"]')).toHaveCount(2);
      await expect(
        bay.locator('svg[aria-hidden="true"]').first(),
      ).toBeVisible();
      const full = bay.getByRole("link", {
        name: ui.fullProfile,
        exact: true,
      });
      await expect(full).toHaveAttribute(
        "href",
        routePath({ kind: "profile", locale }),
      );
      // Its arrow is seen, not announced (as "View work"'s).
      await expect(full).toHaveText(`${ui.fullProfile} →`);
      await expect(
        page.getByRole("main").getByRole("link", { name: ui.viewWork }),
      ).toHaveAttribute("href", routePath({ kind: "work_index", locale }));

      // Below bp-medium: a text list, no bar.
      await page.setViewportSize({ width: 360, height: 800 });
      await expect(bay.locator("svg").first()).toBeHidden();
      await expect(entries.first()).toBeVisible();
    });
  });
}
