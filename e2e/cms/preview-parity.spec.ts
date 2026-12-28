// The permanent Preview parity test (story 8.8; AD-13 FR-28 proof, AD-24).
// The four fixture Projects the static site is built from are seeded on the
// editor server, each in a state Preview serves (the tracer as a Draft with
// its provisional slug, the bilingual one and the case study with Pending
// Changes and the Commercial one Unpublished, with their registry slugs, and
// the case study with its registered ADR numbers, story 14.2). Every page,
// in both Locales, and one ADR page are compared with the static page:
//
// - DOM: the header, main and footer as plain trees (tags, every attribute,
//   text), equal once Preview's addresses are written back as the site's
//   (`compositionTree`; the addressing context is the one designed
//   difference). Class names are compared as they are.
// - Pixels: one page at 1280×800, the static page and the Preview (its bar
//   hidden, so the page is drawn at the same offsets: AD-13 compares without
//   the bar) screenshotted in the same run and browser, byte for byte. No
//   committed baseline. The case study and the ADR hold images (story 15.2).
//   Once in each theme (story 17.1): the Light Preview is
//   shown by a Dark CMS, so nothing of the CMS's theme reaches the page.
//
// Serial, and seeded once per server: a fixture slug can be registered only
// once, so a second run on the same server (a new worker, --repeat-each)
// reuses the Projects already there, found by their unique fixture titles.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { LOCALES } from "@portfolio/contracts";
import { SITE_EXPORT } from "@e2e/site/pages";
import {
  CMS_EDITOR_URL,
  EDITOR_STATE,
  seedProject,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import {
  compositionTree,
  fixtureContent,
  holdImages,
  loadImages,
  previewBar,
  previewUrl,
  previewView,
  PUBLIC_SITE_URL,
  SAVED_STATUS,
  seedFixtureMedia,
  seedInState,
} from "@e2e/support/preview";

test.describe.configure({ mode: "serial" });
test.use({ storageState: EDITOR_STATE });

const ids = new Map<string, string>();

test.beforeAll(async ({ request }) => {
  // The case study and its ADRs place the fixture's images (story 15.2).
  await seedFixtureMedia(request);
  const listed = await request.get(`${CMS_EDITOR_URL}/__test/api/projects`);
  expect(listed.ok()).toBe(true);
  const { items } = (await listed.json()) as {
    items: { id: string; title?: { en?: string } }[];
  };
  for (const project of SITE_EXPORT.projects) {
    const existing = items.find(
      (item) => item.title?.en === project.locales.en.title,
    );
    if (existing !== undefined) {
      ids.set(project.slug, existing.id);
      continue;
    }
    const content = fixtureContent(project);
    const id =
      project.slug === "fixture-tracer-project"
        ? (
            await seedProject(request, {
              body: content.body,
              governance: content.governance,
            })
          ).id
        : await seedInState(
            request,
            project.evidenceLabel === "commercial"
              ? "unpublished"
              : "published_with_pending_changes",
            project.slug,
            content,
          );
    ids.set(project.slug, id);
  }
});

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

async function openPreview(
  page: Page,
  id: string,
  locale: string,
  options: { adr?: number; theme?: "dark" | "light" } = {},
) {
  await page.goto(
    previewUrl(id, { locale: locale as "en" | "uk", ...options }),
  );
  await expect(previewBar(page).getByText(SAVED_STATUS)).toBeVisible();
  await expect(previewView(page).getByRole("main")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function openStatic(
  page: Page,
  slug: string,
  locale: string,
  adr?: number,
) {
  const record = adr === undefined ? "" : `adr/${adr}/`;
  await page.goto(`${PUBLIC_SITE_URL}/${locale}/work/${slug}/${record}`);
  await expect(page.getByRole("main")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/**
 * The public metadata each fixture page must show (story 8.8), written out
 * rather than derived, so DOM equality cannot pass with both renderers
 * leaving the same data out.
 */
const METADATA: Record<
  string,
  Record<"en" | "uk", { label: string; period: string }> & { tech: string[] }
> = {
  "fixture-tracer-project": {
    en: { label: "Evidence label: Personal", period: "January 2026 – present" },
    uk: { label: "Тип доказу: Особистий", period: "січень 2026 – дотепер" },
    tech: ["Synthetic Tech A", "Synthetic Tech B"],
  },
  "fixture-complete-project": {
    en: {
      label: "Evidence label: Commercial",
      period: "March 2024 – November 2025",
    },
    uk: {
      label: "Тип доказу: Комерційний",
      period: "березень 2024 – листопад 2025",
    },
    tech: ["Synthetic Tech C", "Synthetic Tech D", "Synthetic Tech E"],
  },
  "fixture-bilingual-project": {
    en: { label: "Evidence label: Personal", period: "June 2025 – present" },
    uk: { label: "Тип доказу: Особистий", period: "червень 2025 – дотепер" },
    tech: ["Synthetic Tech F"],
  },
  "fixture-case-study": {
    en: {
      label: "Evidence label: Personal",
      period: "January 2023 – February 2024",
    },
    uk: {
      label: "Тип доказу: Особистий",
      period: "січень 2023 – лютий 2024",
    },
    tech: ["TypeScript", "PostgreSQL"],
  },
};

/** The populated metadata is rendered: label, period and technologies. */
async function expectMetadata(
  root: Locator,
  slug: string,
  locale: "en" | "uk",
) {
  const want = METADATA[slug];
  const main = root.getByRole("main");
  const meta = main.locator("p").first();
  await expect(meta).toContainText(want[locale].label.split(": ")[1]);
  expect(
    (await meta.evaluate((p) => p.textContent ?? "")).replace(/\s+/g, " "),
  ).toContain(want[locale].label);
  await expect(meta.locator("time").first()).toBeVisible();
  expect((await meta.innerText()).replace(/\s+/g, " ").toLowerCase()).toContain(
    want[locale].period.toLowerCase(),
  );
  const technologies = main.getByRole("region", {
    name: locale === "en" ? "Technologies" : "Технології",
  });
  await expect(technologies.getByRole("listitem")).toHaveText(want.tech);
  // Nothing internal reaches the page.
  expect(await main.innerHTML()).not.toMatch(/nda|sensitive|governance/i);
}

test("the fixture's slugs are the ones Preview builds with", () => {
  // In the Work order (story 13.2): ongoing, newest start first, then ended.
  expect(SITE_EXPORT.projects.map((p) => p.slug)).toEqual([
    "fixture-tracer-project",
    "fixture-bilingual-project",
    "fixture-complete-project",
    "fixture-case-study",
  ]);
});

for (const project of SITE_EXPORT.projects) {
  for (const locale of LOCALES) {
    test(`${project.slug} (${locale}): the Preview's DOM equals the static page's`, async ({
      page,
      context,
    }) => {
      const watch = await watchPage(page);
      const id = ids.get(project.slug) ?? "";
      await openPreview(page, id, locale);
      const preview = await compositionTree(previewView(page), {
        id,
        slug: project.slug,
        cmsOrigin: CMS_EDITOR_URL,
      });
      await expect(previewView(page)).toHaveAttribute("lang", locale);
      await expectMetadata(previewView(page), project.slug, locale);
      await watch.expectClean();

      const site = await context.newPage();
      await openStatic(site, project.slug, locale);
      expect(await site.locator("html").getAttribute("lang")).toBe(locale);
      await expectMetadata(site.locator("body"), project.slug, locale);
      const published = await compositionTree(site.locator("body"));
      await site.close();

      expect(preview).toEqual(published);
    });
  }
}

// An English record on a Ukrainian page: the notice, the tag on a sibling,
// the gap in the numbers and the way back, all under Preview's addresses.
test("fixture-case-study ADR 2 (uk): the Preview's DOM equals the static page's", async ({
  page,
  context,
}) => {
  const slug = "fixture-case-study";
  const watch = await watchPage(page);
  const id = ids.get(slug) ?? "";
  await openPreview(page, id, "uk", { adr: 2 });
  await expect(previewView(page).getByRole("heading", { level: 1 })).toHaveText(
    "Keep content and revisions in one relational database",
  );
  const preview = await compositionTree(previewView(page), {
    id,
    slug,
    cmsOrigin: CMS_EDITOR_URL,
  });
  // The way back and the siblings stay in Preview, in this tab.
  const nav = previewView(page).getByRole("navigation", {
    name: "Записи про рішення",
  });
  await expect(nav.getByRole("link")).toHaveCount(3);
  for (const link of await nav.getByRole("link").all()) {
    await expect(link).toHaveAttribute("href", /^\/projects\/preview\/\?/);
    await expect(link).not.toHaveAttribute("target", /./);
  }
  await watch.expectClean();

  const site = await context.newPage();
  await openStatic(site, slug, "uk", 2);
  const published = await compositionTree(site.locator("body"));
  await site.close();
  expect(preview).toEqual(published);
});

// One page per template (story 14.2: the case study and an ADR, in Light).
for (const { slug, locale, adr, theme } of [
  { slug: "fixture-bilingual-project", locale: "en", theme: "dark" },
  { slug: "fixture-bilingual-project", locale: "en", theme: "light" },
  { slug: "fixture-case-study", locale: "uk", theme: "light" },
  { slug: "fixture-case-study", locale: "uk", adr: 2, theme: "light" },
] as const satisfies readonly {
  slug: string;
  locale: "en" | "uk";
  adr?: number;
  theme: "dark" | "light";
}[]) {
  const what = adr === undefined ? slug : `${slug} ADR ${adr}`;
  test(`${what} (${locale}, ${theme}) at 1280×800: the Preview's pixels equal the static page's`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const id = ids.get(slug) ?? "";
    await openPreview(page, id, locale, { adr, theme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const map = { id, slug, cmsOrigin: CMS_EDITOR_URL };
    const tree = await compositionTree(previewView(page), map);
    // Drawn 60px lower, gradients anti-alias differently (±1 in a channel), so
    // the bar is taken out of the flow rather than the comparison loosened.
    await previewBar(page).evaluate((bar) => {
      (bar as HTMLElement).style.display = "none";
    });

    const site = await context.newPage();
    await site.setViewportSize({ width: 1280, height: 800 });
    await site.emulateMedia({ colorScheme: theme });
    await openStatic(site, slug, locale, adr);
    await expect(site.locator("html")).toHaveAttribute("data-theme", theme);
    expect(tree).toEqual(await compositionTree(site.locator("body")));
    await loadImages(site);
    await loadImages(page);
    expect(await holdImages(page)).toEqual(await holdImages(site));
    const height = await site.evaluate(
      () => document.documentElement.scrollHeight,
    );
    // Taller than the viewport on both, so the bar only shifts the page.
    expect(height).toBeGreaterThan(800);
    const published = await site.screenshot({
      fullPage: true,
      animations: "disabled",
      caret: "hide",
    });
    await site.close();

    expect(
      await page.evaluate(() => document.documentElement.scrollHeight),
    ).toBe(height);
    const previewed = await page.screenshot({
      fullPage: true,
      animations: "disabled",
      caret: "hide",
    });
    expect(previewed.equals(published), "identical PNG bytes").toBe(true);
  });
}
