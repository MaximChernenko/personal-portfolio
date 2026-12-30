// Preview helpers (story 8.8): seeding a Project in any Content State on the
// editor server, the stored content equivalent to a site fixture Project,
// and the normalized DOM of a page's public composition, so the static site
// page and its Preview can be compared.
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";
import {
  CSRF_HEADER,
  CV_PATH,
  LOCALES,
  type Locale,
  type MediaRef,
  mediaPath,
  ownerCvPath,
  type ProjectRenderModel,
} from "@portfolio/contracts";
import { SITE_EXPORT, UI } from "@e2e/site/pages";
import { CMS_EDITOR_URL, type ProjectContent } from "@e2e/support/cms";

/**
 * The static site host (playwright.config.ts), which the CMS servers report
 * as Preview's public origin (`--public-site-origin`).
 */
export const PUBLIC_SITE_URL = "http://127.0.0.1:3100";

/** The bar, the previewed page and the message of a Preview. */
export const previewBar = (page: Page) =>
  page.getByRole("region", { name: "Preview" });
export const previewView = (page: Page) => page.locator("[data-preview-view]");

export const previewUrl = (
  id: string,
  {
    locale = "en",
    adr,
    theme = "dark",
  }: { locale?: Locale; adr?: number; theme?: "dark" | "light" } = {},
) =>
  `/projects/preview/?id=${id}&locale=${locale}${adr === undefined ? "" : `&adr=${adr}`}${theme === "light" ? "&theme=light" : ""}`;

export const SAVED_STATUS = /^PREVIEW · Not live · Saved \d\d:\d\d$/;
export const FAILED_STATUS = "PREVIEW · Not live · Could not render";

/**
 * Seeds a Project in a published state with this slug, through the editor
 * server's test probe (`seedProject` as the migrator); returns its id.
 */
export async function seedInState(
  request: APIRequestContext,
  state: "published" | "published_with_pending_changes" | "unpublished",
  slug: string,
  content: ProjectContent & {
    readonly adrNumbers?: Readonly<Record<string, number>>;
  },
): Promise<string> {
  const response = await request.post(
    `${CMS_EDITOR_URL}/__test/e2e/seed-project`,
    { data: { state, slug, ...content } },
  );
  expect(response.status(), "seeding a Project in a state").toBe(201);
  return ((await response.json()) as { id: string }).id;
}

/** The fixture's CV, and its bytes as the static site ships them. */
export const FIXTURE_CV = SITE_EXPORT.profile.cv!;
export const FIXTURE_CV_FILE = {
  name: "Synthetic CV.pdf",
  mimeType: "application/pdf",
  buffer: readFileSync(
    path.resolve(__dirname, "../../apps/site/fixtures/media/cv.pdf"),
  ),
};

/**
 * The fixture's CV on the editor server, uploaded with the Owner's session of
 * `request`, so a stored body can name it. Repeating it changes nothing.
 */
export async function seedFixtureCv(request: APIRequestContext): Promise<void> {
  const response = await request.post(`${CMS_EDITOR_URL}/api/profile/cv`, {
    headers: {
      origin: CMS_EDITOR_URL,
      [CSRF_HEADER.name]: CSRF_HEADER.value,
      "content-type": "application/octet-stream",
      "x-file-name": encodeURIComponent(FIXTURE_CV_FILE.name),
    },
    data: FIXTURE_CV_FILE.buffer,
  });
  expect(await response.json()).toMatchObject({ sha256: FIXTURE_CV.sha256 });
}

/** The fixture's assets, each once (story 15.2). */
const FIXTURE_MEDIA: readonly MediaRef[] = [
  ...new Map(
    [SITE_EXPORT.profile, ...SITE_EXPORT.projects]
      .flatMap(({ media }) => media ?? [])
      .map((ref) => [ref.assetId, ref]),
  ).values(),
];

/**
 * The fixture's images on the editor server: the same ids, hashes and bytes
 * the static site ships, so a stored fixture body can place them. Repeating it
 * changes nothing. Call it before seeding or saving fixture content.
 */
export async function seedFixtureMedia(
  request: APIRequestContext,
): Promise<void> {
  const folder = path.resolve(__dirname, "../../apps/site/fixtures");
  for (const ref of FIXTURE_MEDIA) {
    const files = Object.fromEntries(
      ref.variantWidths.map((width) => [
        width,
        readFileSync(path.join(folder, mediaPath(ref, width)), "base64"),
      ]),
    );
    const response = await request.post(
      `${CMS_EDITOR_URL}/__test/e2e/seed-media`,
      { data: { ref, files } },
    );
    expect(response.status(), "seeding a fixture image").toBe(204);
  }
}

/**
 * Loads every image of the page, lazy ones below the fold included, and
 * leaves the page at its top; a screenshot does not wait for them.
 */
export async function loadImages(page: Page): Promise<void> {
  for (const image of await page.locator("main img").all()) {
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        image.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
      )
      .toBe(true);
    await image.evaluate((img: HTMLImageElement) => img.decode());
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

/**
 * Keeps every image of `main` at the variant the browser chose, and returns
 * the widths chosen. A full-page screenshot resizes the viewport, Chromium then
 * chooses again, and takes a larger variant if another placement of the image
 * has left it in the cache: the same page could be captured in two ways.
 */
export function holdImages(page: Page): Promise<string[]> {
  return page.locator("main img").evaluateAll((all) =>
    Promise.all(
      (all as HTMLImageElement[]).map(async (img) => {
        const chosen = img.currentSrc;
        img.removeAttribute("srcset");
        img.src = chosen;
        await img.decode();
        return /(\d+)(?:\.webp)?$/.exec(chosen)![1]!;
      }),
    ),
  );
}

/**
 * The stored content a fixture Project is built from: every non-fallback
 * page's fields, its technologies and period, and its Evidence Label
 * (Commercial with the NDA flag the save tier requires); a case study and
 * ADRs (story 14.2) with synthetic entry ids, and the ADRs' registered
 * numbers. A part the Ukrainian page shows in English has no Ukrainian text.
 */
export function fixtureContent(project: ProjectRenderModel): ProjectContent & {
  readonly adrNumbers: Readonly<Record<string, number>>;
} {
  const body: Record<string, unknown> = {
    title: {},
    summary: {},
    role: {},
    keyOutcomes: {},
    technologies: [...project.technologies],
  };
  if (project.period !== undefined) body.period = project.period;
  for (const locale of LOCALES) {
    const page = project.locales[locale];
    if (page.fallback) continue;
    for (const field of ["title", "summary", "role", "keyOutcomes"] as const) {
      (body[field] as Record<string, unknown>)[locale] = page[field];
    }
  }
  const id = (kind: string, n: number) =>
    `${kind.repeat(8)}-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const { en, uk } = project.locales;
  const adrNumbers = Object.fromEntries(
    en.adrs.map(({ number }) => [id("a", number), number]),
  );
  if (en.adrs.length > 0) {
    body.adrs = en.adrs.map((adr, index) => {
      const own = uk.adrs[index]!;
      const both = (
        part:
          "title" | "context" | "decision" | "alternatives" | "consequences",
      ) =>
        own.lang === "uk"
          ? { en: adr[part], uk: own[part] }
          : { en: adr[part] };
      return {
        id: id("a", adr.number),
        title: both("title"),
        date: adr.date,
        context: both("context"),
        decision: both("decision"),
        alternatives: both("alternatives"),
        consequences: both("consequences"),
      };
    });
  }
  if (en.caseStudy !== undefined) {
    body.problem = {
      en: en.caseStudy.problem,
      ...(uk.fallback ? {} : { uk: uk.caseStudy!.problem }),
    };
    const detail = en.caseStudy.detail!;
    const own = uk.caseStudy!.detail!;
    const both = <T>(enValue: T, ukValue: T) =>
      own.lang === "uk" ? { en: enValue, uk: ukValue } : { en: enValue };
    body.constraints = both(detail.constraints, own.constraints);
    body.architecture = both(detail.architecture, own.architecture);
    body.keyDecisions = detail.keyDecisions.map((item, index) => ({
      id: id("d", index),
      title: both(item.title, own.keyDecisions[index]!.title),
      rationale: both(item.rationale, own.keyDecisions[index]!.rationale),
      ...(item.adr === undefined ? {} : { adrId: id("a", item.adr) }),
    }));
    body.evidence = detail.evidence.map((row, index) => ({
      id: id("e", index),
      type: row.type,
      label: both(row.label, own.evidence[index]!.label),
      url: row.url,
    }));
  }
  const governance =
    project.evidenceLabel === "commercial"
      ? { evidenceLabel: "commercial", ndaSensitive: true }
      : { evidenceLabel: project.evidenceLabel };
  return structuredClone({ body, governance, adrNumbers });
}

/**
 * The fixture's featured Projects, live on the editor server, as their item
 * ids in the export's order (story 14.3). A slug can be registered once per
 * server, so a Project the parity test already seeded is reused, found by its
 * unique title; the tracer, a Draft there, is published.
 */
export async function liveFeaturedIds(
  request: APIRequestContext,
): Promise<string[]> {
  await seedFixtureMedia(request);
  const url = `${CMS_EDITOR_URL}/__test/api/projects`;
  const listed = (await (await request.get(url)).json()) as {
    items: { id: string; contentState: string; title?: { en?: string } }[];
  };
  const ids: string[] = [];
  for (const slug of SITE_EXPORT.featured) {
    const project = SITE_EXPORT.projects.find((each) => each.slug === slug)!;
    const existing = listed.items.find(
      ({ title }) => title?.en === project.locales.en.title,
    );
    if (existing === undefined) {
      ids.push(
        await seedInState(request, "published", slug, fixtureContent(project)),
      );
      continue;
    }
    if (existing.contentState === "draft") {
      const { etag } = (await request.get(`${url}/${existing.id}`)).headers();
      const published = await request.post(`${url}/${existing.id}/publish`, {
        headers: { "if-match": etag! },
      });
      expect(published.ok(), `publishing ${slug}`).toBe(true);
    }
    ids.push(existing.id);
  }
  return ids;
}

/** How one page's addresses are written for comparison. */
export interface HrefMap {
  /** The previewed item's id, the slug it was built with, and the CMS origin. */
  readonly id?: string;
  readonly slug?: string;
  readonly cmsOrigin?: string;
  /**
   * Profile Preview (story 13.1): its own routes, `/profile/preview/?locale=`,
   * are the Homepage's public paths.
   */
  readonly profile?: boolean;
}

/**
 * The public composition (header, main, footer) of `root`'s children as a
 * plain tree: tag, every attribute and the text, in order; scripts and
 * framework nodes are left out. In a Preview, links are written back as the
 * public site writes them (AD-24: only the addressing context differs): the
 * public origin is dropped, the previewed item's Preview route becomes its
 * public path, and this CMS's origin becomes the fixture build's CMS URL. An
 * image's Owner-only address becomes its public one, in `src` and `srcset`,
 * and so does the CV's.
 *
 * New-tab markup is compared away in two designed cases only: the Admin
 * link's `target` and hidden note, on both sides (`ExternalLink` opens only
 * `https:` links in a new tab, the test CMS runs on `http://localhost`,
 * every deployed CMS origin is `https:`); and, in Preview, the links that
 * leave it for the live site (`target`, `rel`, hidden note), which open in a
 * new tab there and never on the site (story 8.8; preview.spec.ts asserts
 * that markup). Only the note is left out of such a link: its other hidden
 * text (an ADR's title, a featured Project's) is compared.
 */
export async function compositionTree(
  root: Locator,
  map: HrefMap = {},
): Promise<unknown> {
  return root.evaluate(
    (element, { map, site, notes, hashes, cv }) => {
      // Only a Preview has Owner-only addresses; on the site one is a fault.
      const media = (value: string): string =>
        map.cmsOrigin === undefined
          ? value
          : value.replace(
              /\/api\/media\/([0-9a-f-]{36})\/(\d+)/g,
              (own, id: string, width: string) =>
                hashes[id] === undefined
                  ? own
                  : `/media/${hashes[id]}/${width}.webp`,
            );
      const href = (value: string): string => {
        let out = value.startsWith(site) ? value.slice(site.length) : value;
        // The CV (story 20.3): Preview's is the Owner-only file.
        if (map.cmsOrigin !== undefined && out === cv.owner) out = cv.site;
        if (map.id !== undefined && map.slug !== undefined) {
          const own =
            /^\/projects\/preview\/\?id=([^&]+)&locale=(en|uk)(?:&adr=(\d+))?(?:&theme=light)?$/.exec(
              out,
            );
          if (own !== null && own[1] === map.id) {
            const adr = own[3] === undefined ? "" : `adr/${own[3]}/`;
            out = `/${own[2]}/work/${map.slug}/${adr}`;
          }
        }
        if (map.profile === true) {
          // The Homepage view, and the Profile page view (story 13.2).
          const own =
            /^\/profile\/preview\/\?locale=(en|uk)(&view=profile)?$/.exec(out);
          if (own !== null) {
            out = own[2] === undefined ? `/${own[1]}/` : `/${own[1]}/profile/`;
          }
        }
        if (map.cmsOrigin !== undefined && out === `${map.cmsOrigin}/`) {
          out = "https://cms.example.test/";
        }
        return out;
      };
      const SKIP = new Set(["SCRIPT", "NOSCRIPT", "TEMPLATE", "LINK", "STYLE"]);
      const ADMIN = "https://cms.example.test/";
      const tree = (node: Node, inNewTab = false): unknown => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent;
        if (!(node instanceof Element) || SKIP.has(node.tagName)) return null;
        if (
          inNewTab &&
          node.classList.contains("visually-hidden") &&
          notes.includes((node.textContent ?? "").trim())
        ) {
          return null;
        }
        const raw = node.getAttribute("href") ?? "";
        const isLink = node.tagName === "A";
        const admin = isLink && href(raw) === ADMIN;
        // Only a Preview link to the live site starts with its origin.
        const leaving = isLink && raw.startsWith(site);
        const attributes = [...node.attributes]
          .filter(
            (a) =>
              !((admin || leaving) && a.name === "target") &&
              !(leaving && a.name === "rel"),
          )
          .map((a) => [
            a.name,
            a.name === "href"
              ? href(a.value)
              : a.name === "src" || a.name === "srcset"
                ? media(a.value)
                : a.value,
          ])
          .sort(([a], [b]) => String(a).localeCompare(String(b)));
        const children = [...node.childNodes]
          .map((child) => tree(child, inNewTab || admin || leaving))
          .filter((child) => child !== null && child !== "");
        return [node.tagName.toLowerCase(), attributes, children];
      };
      return [...element.children]
        .filter((child) => /^(HEADER|NAV|MAIN|FOOTER)$/.test(child.tagName))
        .map((child) => tree(child));
    },
    {
      map,
      site: PUBLIC_SITE_URL,
      notes: LOCALES.map((locale) => UI[locale].newTab as string),
      hashes: Object.fromEntries(
        FIXTURE_MEDIA.map(({ assetId, sha256 }) => [assetId, sha256]),
      ) as Record<string, string | undefined>,
      cv: { owner: ownerCvPath(FIXTURE_CV.sha256), site: CV_PATH },
    },
  );
}
