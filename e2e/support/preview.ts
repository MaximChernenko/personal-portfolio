// Preview helpers (story 8.8): seeding a Project in any Content State on the
// editor server, the stored content equivalent to a site fixture Project,
// and the normalized DOM of a page's public composition, so the static site
// page and its Preview can be compared.
import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";
import {
  LOCALES,
  type Locale,
  type ProjectRenderModel,
} from "@portfolio/contracts";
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
  locale: Locale = "en",
  theme: "dark" | "light" = "dark",
) =>
  `/projects/preview/?id=${id}&locale=${locale}${theme === "light" ? "&theme=light" : ""}`;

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
  content: ProjectContent,
): Promise<string> {
  const response = await request.post(
    `${CMS_EDITOR_URL}/__test/e2e/seed-project`,
    { data: { state, slug, ...content } },
  );
  expect(response.status(), "seeding a Project in a state").toBe(201);
  return ((await response.json()) as { id: string }).id;
}

/**
 * The stored content a fixture Project is built from: every non-fallback
 * page's fields, its technologies and period, and its Evidence Label
 * (Commercial with the NDA flag the save tier requires).
 */
export function fixtureContent(project: ProjectRenderModel): ProjectContent {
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
  const governance =
    project.evidenceLabel === "commercial"
      ? { evidenceLabel: "commercial", ndaSensitive: true }
      : { evidenceLabel: project.evidenceLabel };
  return structuredClone({ body, governance });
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
 * public path, and this CMS's origin becomes the fixture build's CMS URL.
 *
 * New-tab markup is compared away in two designed cases only: the Admin
 * link's `target` and hidden note, on both sides (`ExternalLink` opens only
 * `https:` links in a new tab, the test CMS runs on `http://localhost`,
 * every deployed CMS origin is `https:`); and, in Preview, the links that
 * leave it for the live site (`target`, `rel`, hidden note), which open in a
 * new tab there and never on the site (story 8.8; preview.spec.ts asserts
 * that markup).
 */
export async function compositionTree(
  root: Locator,
  map: HrefMap = {},
): Promise<unknown> {
  return root.evaluate(
    (element, { map, site }) => {
      const href = (value: string): string => {
        let out = value.startsWith(site) ? value.slice(site.length) : value;
        if (map.id !== undefined && map.slug !== undefined) {
          const own =
            /^\/projects\/preview\/\?id=([^&]+)&locale=(en|uk)(?:&theme=light)?$/.exec(
              out,
            );
          if (own !== null && own[1] === map.id) {
            out = `/${own[2]}/work/${map.slug}/`;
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
      const tree = (node: Node, inAdmin = false): unknown => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent;
        if (!(node instanceof Element) || SKIP.has(node.tagName)) return null;
        if (inAdmin && node.classList.contains("visually-hidden")) return null;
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
          .map((a) => [a.name, a.name === "href" ? href(a.value) : a.value])
          .sort(([a], [b]) => String(a).localeCompare(String(b)));
        const children = [...node.childNodes]
          .map((child) => tree(child, inAdmin || admin || leaving))
          .filter((child) => child !== null && child !== "");
        return [node.tagName.toLowerCase(), attributes, children];
      };
      return [...element.children]
        .filter((child) => /^(HEADER|NAV|MAIN|FOOTER)$/.test(child.tagName))
        .map((child) => tree(child));
    },
    { map, site: PUBLIC_SITE_URL },
  );
}
