// The Homepage's featured Projects (story 14.3) on both Homepages, from the
// fixture export: three platforms (a case study with ADRs, a bilingual
// Project, an English-only one) in the Owner's order, which is not the Work
// order. What only a browser can show: the links lead to pages of the same
// build, the signal plates, and that no width, enlarged text or text
// spacing loses anything. The zero to three states and the port limit are
// unit tests (HomePage.test.tsx); smoke, CSP and axe run through PAGES.
import { expect, test, type Page } from "@playwright/test";
import { LOCALES, routePath } from "@portfolio/contracts";
import { reflowProblems } from "@e2e/support/reflow";
import { SITE_EXPORT, UI } from "./pages";

const FEATURED = SITE_EXPORT.featured.map((slug) =>
  SITE_EXPORT.projects.find((project) => project.slug === slug)!,
);

const section = (page: Page, name: string) =>
  page.getByRole("main").getByRole("region", { name, exact: true });

for (const locale of LOCALES) {
  const ui = UI[locale];
  const PATH = routePath({ kind: "home", locale });

  test.describe(`featured Projects on ${PATH}`, () => {
    test("are in the Owner's order, each from its own page, and every link opens", async ({
      page,
      request,
    }) => {
      await page.goto(PATH);
      const platforms = section(page, ui.featured).locator(":scope > ol > li");
      await expect(platforms).toHaveCount(3);
      for (const [index, project] of FEATURED.entries()) {
        const content = project.locales[locale];
        const platform = platforms.nth(index);
        const title = platform.getByRole("heading", { level: 3 });
        await expect(title.locator(`[lang="${content.lang}"]`)).toHaveText(
          content.title,
        );
        const label =
          content.caseStudy === undefined ? ui.viewProject : ui.readCaseStudy;
        const tag = content.fallback ? ` ${ui.linkTag}` : "";
        await expect(
          platform.getByRole("link", {
            name: `${label} — ${content.title}${tag}`,
            exact: true,
          }),
        ).toHaveAttribute("href", routePath(content.route));
        await expect(
          title.getByRole("link", { name: `${content.title}${tag}` }),
        ).toHaveAttribute("href", routePath(content.route));
        for (const adr of content.adrs.slice(0, 3)) {
          await expect(
            platform.getByRole("link", { name: adr.title }),
          ).toHaveAttribute("href", routePath(adr.route));
        }
      }
      const hrefs = await section(page, ui.featured)
        .getByRole("link")
        .evaluateAll((links) =>
          links.map((link) => link.getAttribute("href")!),
        );
      expect(hrefs).toHaveLength(9);
      for (const href of hrefs) {
        expect((await request.get(href)).status(), href).toBe(200);
      }
    });

    test("signal plates on the first platform's action and View work, 44px targets, equal gaps, at 320 and 1280", async ({
      page,
    }) => {
      await page.goto(PATH);
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        const main = page.getByRole("main");
        const fills = await main
          .getByRole("link", {
            name: new RegExp(
              `^(${ui.readCaseStudy}|${ui.viewProject}|${ui.viewWork})`,
            ),
          })
          .evaluateAll((links) => {
            const signal = document.createElement("i");
            // At rest: the hover's tone mixed in at 0%.
            signal.style.background =
              "color-mix(in srgb, var(--color-signal-ink) 0%, var(--color-signal))";
            document.body.append(signal);
            const fill = getComputedStyle(signal).backgroundColor;
            signal.remove();
            return links.map(
              (link) =>
                getComputedStyle(link, "::after").backgroundColor === fill,
            );
          });
        expect(fills, `${width}`).toEqual([true, false, false, true]);

        for (const link of await section(page, ui.featured)
          .getByRole("link")
          .all()) {
          // A title's target reaches past its text by a ::before band.
          const target = await link.evaluate((element) =>
            Math.max(
              element.getBoundingClientRect().height,
              Number.parseFloat(getComputedStyle(element, "::before").height) ||
                0,
            ),
          );
          expect(target).toBeGreaterThanOrEqual(44);
        }
        const boxes = await section(page, ui.featured)
          .locator(":scope > ol > li")
          .evaluateAll((items) =>
            items.map((item) => {
              const { top, bottom, left, width } = item.getBoundingClientRect();
              return { top, bottom, left, width };
            }),
          );
        const [first, second, third] = boxes;
        expect(second!.top - first!.bottom).toBeCloseTo(
          third!.top - second!.bottom,
          0,
        );
        for (const box of boxes) {
          expect(box.left).toBe(first!.left);
          expect(box.width).toBe(first!.width);
        }
      }
    });

    test("a title is underlined on hover and on keyboard focus, never at rest, and nothing moves", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(PATH);
      const link = section(page, ui.featured)
        .getByRole("heading", { level: 3 })
        .first()
        .getByRole("link");
      const state = () =>
        link.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          const name = element.firstElementChild!;
          // At rest the line is there, transparent, for the hover to ease in.
          const colour = getComputedStyle(name).textDecorationColor;
          return {
            line: /[ ,/] ?0\)$/.test(colour) ? "none" : "underline",
            box: [x + scrollX, y + scrollY, width, height],
          };
        });
      const rest = await state();
      expect(rest.line).toBe("none");
      await link.hover();
      expect(await state()).toEqual({ line: "underline", box: rest.box });
      await page.mouse.move(0, 0);
      expect(await state()).toEqual(rest);
      // The last link before the platforms, then Tab.
      await page
        .getByRole("main")
        .getByRole("link", { name: /linkedin/i })
        .focus();
      await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      expect(await state()).toEqual({ line: "underline", box: rest.box });
      expect(
        await link.evaluate(
          (element) => getComputedStyle(element).outlineStyle,
        ),
      ).toBe("solid");
    });

    test.describe("reader's own styles", () => {
      // As header.spec.ts: a user stylesheet the page's CSP does not govern.
      test.use({ bypassCSP: true });

      test("lose nothing at any width, with 200% text or with text spacing @cross-engine", async ({
        page,
      }) => {
        await page.goto(PATH);
        for (const width of [320, 719, 720, 1279, 1280, 1440]) {
          await page.setViewportSize({ width, height: 800 });
          expect(await reflowProblems(page), `${width}px`).toEqual([]);
        }
        await page.addStyleTag({
          content: "html { font-size: 200% !important; }",
        });
        for (const width of [320, 720, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          expect(await reflowProblems(page), `200%, ${width}px`).toEqual([]);
        }
        await page.setViewportSize({ width: 320, height: 800 });
        await page.goto(PATH);
        await page.addStyleTag({
          content:
            "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-block-end: 2em !important; }",
        });
        expect(await reflowProblems(page), "text spacing").toEqual([]);
      });
    });
  });
}
