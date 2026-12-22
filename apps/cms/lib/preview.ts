// Project Preview (story 8.8; AD-13, AD-24, EXPERIENCE.md Preview bar and
// UX-H8): loading the last saved Working Copy's render model from the
// Owner-only, no-store API route, the Preview's addressing, and its copy.
// Nothing here holds or renders unsaved editor content: Preview shows only
// what the API has saved.
import {
  type Locale,
  ownerMediaPath,
  type PreviewUnavailableReason,
  type ProjectPreview,
  projectPreviewSchema,
  routePath,
  type RouteRef,
} from "@portfolio/contracts";
import type { MediaHref } from "@portfolio/public-ui";
import type { Theme } from "@portfolio/public-ui/theme";
import { apiRequest } from "./api";

/** What a Preview shows the page in: its address holds both. */
export interface PreviewView {
  readonly locale: Locale;
  readonly theme: Theme;
}

export interface PreviewAddress {
  readonly id: string;
  /** English by default. */
  readonly locale?: Locale;
  /** One of the item's ADRs, by number (story 14.2); else the Project page. */
  readonly adr?: number;
  /** Dark by default (story 17.1). */
  readonly theme?: Theme;
}

/** The `theme` parameter; Dark, the default, is left out. */
export const themeParam = (theme: Theme | undefined): string =>
  theme === "light" ? "&theme=light" : "";

/**
 * The Preview's address: one static route, with the id, the Locale, an ADR's
 * number and the theme in the query.
 */
export function previewPath({
  id,
  locale = "en",
  adr,
  theme,
}: PreviewAddress): string {
  const query = `id=${encodeURIComponent(id)}&locale=${locale}`;
  const record = adr === undefined ? "" : `&adr=${adr}`;
  return `/projects/preview/?${query}${record}${themeParam(theme)}`;
}

/**
 * The previewed ADR's number: `undefined` without the parameter (the Project
 * page), `null` for a value that is no number an ADR can have.
 */
export function previewAdr(value: string | null): number | null | undefined {
  if (value === null) return undefined;
  return /^[1-9][0-9]{0,8}$/.test(value) ? Number(value) : null;
}

/** The previewed theme (story 17.1): Dark unless Light is asked for. */
export function previewTheme(value: string | null): Theme {
  return value === "light" ? "light" : "dark";
}

/** The previewed Locale: `uk` when asked for, otherwise English. */
export function previewLocale(value: string | null): Locale {
  return value === "uk" ? "uk" : "en";
}

/** Whether a ref is the previewed Project's own page or one of its ADRs. */
const isOwnRoute = (ref: RouteRef, slug: string) =>
  (ref.kind === "project" || ref.kind === "adr") && ref.slug === slug;

/**
 * Preview's addressing function (AD-24, AD-13). The previewed item's own
 * routes (the Language Switch, its ADRs and the way back from them) stay in Preview, on the protected route; every
 * other internal ref goes to the live public page, on the public origin the
 * API is configured with. The slug is the one the model was built with,
 * provisional for a never-published item: it never leads to a public page,
 * which may belong to another item with the same slug. `theme` is the
 * previewed theme, which its own routes keep (story 17.1).
 */
export function previewRouteHref(
  id: string,
  slug: string,
  publicOrigin: string,
  theme?: Theme,
): (ref: RouteRef) => string {
  return (ref) =>
    isOwnRoute(ref, slug)
      ? previewPath({
          id,
          locale: ref.locale,
          adr: ref.kind === "adr" ? ref.number : undefined,
          theme,
        })
      : `${publicOrigin}${routePath(ref)}`;
}

/**
 * Both Previews' addressing function for media (Owner decision D3): the
 * private route, which answers the signed-in Owner only. A page on the public
 * site has its own copies (AD-16).
 */
export const previewMediaHref: MediaHref = (ref, width) =>
  ownerMediaPath(ref.assetId, width);

/**
 * Whether a ref's link leaves Preview for the live site (story 8.8, Owner):
 * every ref but the previewed item's own routes, which stay in this tab, as
 * [Back to editor] and same-page anchors do. Those links open in a new tab.
 */
export function previewOpensInNewTab(slug: string): (ref: RouteRef) => boolean {
  return (ref) => !isOwnRoute(ref, slug);
}

export type PreviewLoad =
  | { readonly kind: "loading" }
  | { readonly kind: "loaded"; readonly preview: ProjectPreview }
  /** 409: the item has no Working Copy; its saved version is the live one. */
  | { readonly kind: "nothing" }
  | { readonly kind: "not_found" }
  /** The request failed, the service failed, or the response was not valid. */
  | { readonly kind: "failed" };

/** `GET /api/projects/:id/preview`, or `expired` on a 401. */
export async function fetchPreview(
  id: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PreviewLoad | "expired"> {
  const result = await apiRequest(
    {
      method: "GET",
      path: `/api/projects/${encodeURIComponent(id)}/preview`,
      schema: projectPreviewSchema,
    },
    fetchImpl,
  );
  switch (result.kind) {
    case "ok":
      return { kind: "loaded", preview: result.data };
    case "unauthenticated":
      return "expired";
    case "not_found":
      return { kind: "not_found" };
    case "rejected":
      return result.status === 409 ? { kind: "nothing" } : { kind: "failed" };
    default:
      return { kind: "failed" };
  }
}

/**
 * EXPERIENCE.md copy (the bar's status, [Back to editor], the failure and
 * unavailable messages); the reasons and the loading line are Draft copy for
 * the Owner's review.
 */
export const PREVIEW_COPY = {
  barLabel: "Preview",
  /** The bar's status prefix; the saved time or the failure follows. */
  status: "PREVIEW · Not live",
  savedStatus: (time: string) => `PREVIEW · Not live · Saved ${time}`,
  failedStatus: "PREVIEW · Not live · Could not render",
  backToEditor: "Back to editor",
  /** The bar's view options (story 17.1); the disclosure below bp-medium. */
  viewOptions: "View options",
  theme: "Theme",
  themes: { dark: "Dark", light: "Light" },
  language: "Language",
  loading: "Loading preview…",
  /** EXPERIENCE.md verbatim: the message is the heading that takes focus. */
  failed: (reason: string) =>
    `Preview could not be shown: ${reason}. Your saved content is unchanged.`,
  nothing:
    "Nothing to preview: the published version matches your saved version.",
  /** The editor's own wording (EDITOR_COPY). */
  notFoundHeading: "Project not found.",
  adrNotFound: "The saved version has no such ADR.",
  backToProjects: "Back to projects",
  tryAgain: "Try again",
} as const;

/** Draft copy: why Preview could not be shown, never naming content. */
export const PREVIEW_REASONS: Readonly<
  Record<PreviewUnavailableReason | "unreachable", string>
> = {
  not_publishable:
    "it does not meet the publish requirements yet: an English title, summary, role and key outcomes, an Evidence Label, an English problem when there is a case study, and every case-study entry and ADR complete in English",
  unrenderable: "the saved content could not be turned into a page",
  unreachable: "the CMS could not be reached",
};
