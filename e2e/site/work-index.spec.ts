// The Work index (story 13.2): /en/work/ and /uk/work/ from the fixture
// export, in the export's order (the Work order the API applies), each row
// with its Evidence Label, period, title link and summary as authored; an
// English Fallback Project's row in the Ukrainian UI carries `lang="en"`
// and the "англійською" tag. Smoke, CSP and axe run through PAGES; the
// empty state is proved in the build test (invalid-export.test.ts).
import { expect, test } from "@playwright/test";
import { LOCALES, routePath } from "@portfolio/contracts";
import { SITE_EXPORT, UI } from "./pages";

for (const locale of LOCALES) {
  const ui = UI[locale];
  const PATH = routePath({ kind: "work_index", locale });

  test.describe(`Work index ${PATH}`, () => {
    test.use({ javaScriptEnabled: false });

    test("lists every Project in the export's order, each row complete", async ({
      page,
    }) => {
      await page.goto(PATH);
      await expect(page).toHaveTitle(`${ui.work} — ${ui.name}`);
      const breadcrumb = page.getByRole("navigation", { name: ui.breadcrumb });
      await expect(breadcrumb.getByRole("link")).toHaveCount(1);
      await expect(
        breadcrumb.getByRole("link", { name: ui.home, exact: true }),
      ).toBeVisible();
      await expect(breadcrumb.locator('[aria-current="page"]')).toContainText(
        ui.work,
      );
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(ui.work);

      const rows = main.getByRole("list").first().locator(":scope > li");
      await expect(rows).toHaveCount(SITE_EXPORT.projects.length);
      for (const [index, project] of SITE_EXPORT.projects.entries()) {
        const content = project.locales[locale];
        const row = rows.nth(index);
        const link = row.getByRole("heading", { level: 2 }).getByRole("link");
        await expect(link).toHaveAttribute("href", routePath(content.route));
        const title = link.locator(`[lang="${content.lang}"]`).first();
        await expect(title).toHaveText(content.title);
        // The chip, with its hidden prefix.
        await expect(row).toContainText(
          `${ui.evidenceLabel.prefix} ${ui.evidenceLabel[project.evidenceLabel]}`,
        );
        // The period, only when supplied.
        if (project.period !== undefined) {
          const { year, month } = project.period.start;
          await expect(row.locator("time").first()).toHaveAttribute(
            "datetime",
            `${year}-${String(month).padStart(2, "0")}`,
          );
        }
        // The summary as authored: its first paragraph's text.
        const first = content.summary.content?.[0];
        const text =
          first?.type === "paragraph"
            ? (first.content ?? [])
                .map((node) => (node.type === "text" ? node.text : ""))
                .join("")
            : "";
        await expect(
          row.locator(`p[lang="${content.lang}"]`).first(),
        ).toHaveText(text);
        // An English-only Project in the Ukrainian UI: the link tag.
        if (content.fallback) {
          expect(ui.linkTag).toBeDefined();
          await expect(link).toContainText(ui.linkTag!);
          await expect(link.locator('[lang="en"]')).toHaveText(content.title);
        } else {
          await expect(link).toHaveAccessibleName(content.title);
        }
        // Case study and ADR availability (story 14.2), only when it exists.
        const availability = row.getByText(/ADR/);
        if (content.caseStudy === undefined) {
          await expect(availability).toHaveCount(0);
        } else {
          await expect(availability).toHaveText(ui.availability);
        }
        // The persistent "→" inside the one link, hidden from the name.
        const arrow = link.locator('[aria-hidden="true"]');
        await expect(arrow).toHaveText("→");
        await expect(arrow).toBeVisible();
      }
      // No ranking numbers and no sorting controls.
      await expect(main.locator("ol, select, button")).toHaveCount(0);
    });
  });
}
