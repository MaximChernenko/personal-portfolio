// The images of published content (story 15.2; AD-16): every kind of
// rich-text field on the built pages, in both Locales, loaded from the site's
// own `/media/`, with each placement's alt text, label, width and side; the
// pages that show none; and, on every engine, the layout from 320px up.
// axe on the same pages runs in pages.spec.ts, and the reflow checks of the
// case study and the ADRs in case-study.spec.ts, images included; the
// Profile's reflow is checked here.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { LOCALES, type Locale, routePath } from "@portfolio/contracts";
import { captureCsp } from "@e2e/support/csp";
import { reflowProblems } from "@e2e/support/reflow";
import {
  adrPath,
  CASE_STUDY,
  CROSS_ENGINE,
  HOMEPAGES,
  PROFILE_PAGES,
  WORK_INDEXES,
} from "./pages";

const caseStudyPath = (locale: Locale) =>
  routePath(CASE_STUDY.locales[locale].route);
const profilePath = (locale: Locale) =>
  PROFILE_PAGES.find((page) => page.locale === locale)!.path;

interface Placement {
  readonly field: string;
  /** `null`: decorative, so no accessible image. */
  readonly alt: Record<Locale, string> | null;
  readonly illustrative?: boolean;
  /** Percent of the content column; the whole column without it. */
  readonly width?: number;
  readonly align?: "center" | "right";
}

// Written out, not derived from the fixture, so the pages and the fixture
// cannot agree on leaving something out.
/** In the page's order: the outcomes come after the Problem. */
const CASE_STUDY_IMAGES: readonly Placement[] = [
  {
    field: "Overview",
    alt: {
      en: "Synthetic photo of hills at sunset",
      uk: "Синтетичне фото пагорбів на заході сонця",
    },
  },
  {
    field: "Role",
    alt: { en: "Synthetic portrait card", uk: "Синтетична портретна картка" },
    width: 30,
    align: "right",
  },
  {
    field: "Problem",
    alt: { en: "Synthetic problem card", uk: "Синтетична картка проблеми" },
    align: "center",
  },
  { field: "Key Outcomes", alt: null, width: 50 },
  { field: "Constraints", alt: null, width: 20 },
  {
    field: "Architecture",
    alt: {
      en: "Synthetic diagram: one source, two steps, one result",
      uk: "Synthetic diagram: one source, two steps, one result",
    },
    illustrative: true,
  },
];
const ADR_1: Placement = {
  field: "ADR 1, Context",
  alt: {
    en: "Synthetic diagram of the export's path",
    uk: "Синтетична схема шляху експорту",
  },
  width: 75,
  align: "center",
};
const ADR_2: Placement = {
  field: "ADR 2, Decision",
  alt: {
    en: "Synthetic diagram of one database",
    uk: "Synthetic diagram of one database",
  },
  width: 60,
  illustrative: true,
};
const EXPERIENCE: Placement = {
  field: "Experience",
  alt: {
    en: "Synthetic photo of the working place",
    uk: "Синтетичне фото робочого місця",
  },
  width: 60,
};
const LABEL = { en: "Illustrative", uk: "Ілюстративний" } as const;

const images = (page: Page) => page.getByRole("main").locator("img");

async function loaded(image: Locator): Promise<void> {
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      image.evaluate(
        (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
      ),
    )
    .toBe(true);
}

for (const locale of LOCALES) {
  for (const [name, path, placements] of [
    ["the case study", caseStudyPath(locale), CASE_STUDY_IMAGES],
    ["ADR 1", adrPath(locale, 1), [ADR_1]],
    ["ADR 2", adrPath(locale, 2), [ADR_2]],
    ["the Profile", profilePath(locale), [EXPERIENCE]],
  ] as const) {
    test(`${name} (${locale}) shows its images from the site alone, each as placed`, async ({
      page,
    }) => {
      const csp = await captureCsp(page);
      const requested: URL[] = [];
      page.on("request", (request) => requested.push(new URL(request.url())));
      await page.goto(path);
      // As many as the fields place, in the page's order.
      await expect(images(page)).toHaveCount(placements.length);
      // Only one in the page's first text loads at once (story 19.2).
      expect(
        await images(page).evaluateAll((all) =>
          all.map((img) => img.getAttribute("loading")),
        ),
      ).toEqual(
        placements.map(({ field }) =>
          ["Overview", "ADR 1, Context"].includes(field) ? "eager" : "lazy",
        ),
      );
      for (const [index, placement] of placements.entries()) {
        const { field, alt, illustrative, width, align } = placement;
        const image = images(page).nth(index);
        await loaded(image);
        expect(
          await image.evaluate((img: HTMLImageElement) => img.currentSrc),
          field,
        ).toMatch(
          /^http:\/\/127\.0\.0\.1:3100\/media\/[0-9a-f]{64}\/\d+\.webp$/,
        );
        await expect(image, field).toHaveAttribute("alt", alt?.[locale] ?? "");
        if (alt !== null) {
          await expect(image, field).toHaveAccessibleName(alt[locale]);
        }
        const box = image.locator(
          "xpath=parent::div[@data-width or @data-align]",
        );
        if (width === undefined && align === undefined) {
          await expect(box, field).toHaveCount(0);
        } else {
          for (const [attribute, value] of [
            ["data-width", width],
            ["data-align", align],
          ] as const) {
            if (value === undefined) {
              await expect(box, field).not.toHaveAttribute(attribute, /./);
            } else {
              await expect(box, field).toHaveAttribute(
                attribute,
                String(value),
              );
            }
          }
        }
        const caption = image.locator("xpath=ancestor::figure/figcaption");
        await expect(caption, field).toHaveCount(illustrative ? 1 : 0);
        if (illustrative) await expect(caption).toContainText(LABEL[locale]);
      }
      // No API, no bucket, no other host: the static files are enough.
      expect(new Set(requested.map(({ origin }) => origin))).toEqual(
        new Set([new URL(page.url()).origin]),
      );
      expect(
        requested.filter(({ pathname }) => pathname.startsWith("/api/")),
      ).toEqual([]);
      expect(await csp.violations(), "CSP violations").toEqual([]);
    });
  }
}

test.describe("the Profile with its image, reader's own styles", () => {
  // As case-study.spec.ts: a user stylesheet the page's CSP does not govern.
  test.use({ bypassCSP: true });

  test("loses nothing at 320px or with 200% text, in either theme", async ({
    page,
  }) => {
    for (const colorScheme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto(profilePath("uk"));
      await loaded(images(page).first());
      expect(await reflowProblems(page), `320px, ${colorScheme}`).toEqual([]);
      await page.addStyleTag({
        content: "html { font-size: 200% !important; }",
      });
      for (const width of [640, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        expect(
          await reflowProblems(page),
          `200% text, ${width}px, ${colorScheme}`,
        ).toEqual([]);
      }
    }
  });
});

test("the Homepages and the Work indexes show none, though featured Projects have them", async ({
  page,
}) => {
  for (const { path } of [...HOMEPAGES, ...WORK_INDEXES]) {
    await page.goto(path);
    await expect(page.locator("img, picture"), path).toHaveCount(0);
  }
});

// Sizes from the viewport, `srcset` and the placement rules: each engine's own.
for (const theme of ["dark", "light"] as const) {
  test(
    `from 320px up every image keeps its column, its shape and its side (${theme})`,
    CROSS_ENGINE,
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      for (const width of [320, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(caseStudyPath("en"));
        for (const [index, placement] of CASE_STUDY_IMAGES.entries()) {
          const image = images(page).nth(index);
          await loaded(image);
          const { box, column, ratio, natural } = await image.evaluate(
            (img: HTMLImageElement) => {
              const placed = img.closest("[data-width], [data-align]");
              // The rich text's own box: the content column.
              const parent = (img.closest("figure") ?? placed ?? img)
                .parentElement!;
              const rect = (el: Element) => {
                const { left, right, width, height } =
                  el.getBoundingClientRect();
                return { left, right, width, height };
              };
              return {
                box: rect(img),
                column: rect(parent),
                natural: Number(img.getAttribute("width")),
                ratio:
                  Number(img.getAttribute("width")) /
                  Number(img.getAttribute("height")),
              };
            },
          );
          const what = `${placement.field} at ${width}px`;
          const shown = Math.min(
            natural,
            (column.width * (placement.width ?? 100)) / 100,
          );
          expect(Math.abs(box.width - shown), what).toBeLessThan(2);
          expect(Math.abs(ratio - box.width / box.height), what).toBeLessThan(
            0.05,
          );
          expect(box.left, what).toBeGreaterThanOrEqual(column.left - 1);
          expect(box.right, what).toBeLessThanOrEqual(column.right + 1);
          if (placement.align === "right") {
            expect(Math.abs(box.right - column.right), what).toBeLessThan(2);
          } else if (placement.align === "center") {
            const middle = (each: { left: number; right: number }) =>
              (each.left + each.right) / 2;
            expect(Math.abs(middle(box) - middle(column)), what).toBeLessThan(
              2,
            );
          } else {
            expect(Math.abs(box.left - column.left), what).toBeLessThan(2);
          }
        }
        expect(
          await page.evaluate(
            () =>
              document.documentElement.scrollWidth <=
              document.documentElement.clientWidth,
          ),
          `no sideways scrolling at ${width}px`,
        ).toBe(true);
      }
    },
  );
}
