// The Profile Singleton in the CMS (story 13.1): its API calls, its editor
// and Preview addresses, Preview's addressing, and the flows built from its
// form (lib/profile-form.ts). The Singleton always exists, so the editor
// has no create, no list and no id in its address; the item's id travels
// only in the flows' signatures, which the routes ignore.
import {
  profileItemSchema,
  profilePreviewSchema,
  routePath,
  type Locale,
  type ProfileItem,
  type ProfilePreview,
  type ProfileSave,
  type PublishRequest,
  type RouteRef,
} from "@portfolio/contracts";
import type { Theme } from "@portfolio/public-ui/theme";
import { apiRequest, type ApiResult } from "./api";
import { conflictFlowFor } from "./conflict-flow";
import { themeParam } from "./preview";
import { PROFILE_FORM_KIND } from "./profile-form";
import { publishFlowFor } from "./publish-flow";
import { saveFlowFor, type ItemApi } from "./save-flow";

/** The editor's address. */
export const PROFILE_EDITOR_PATH = "/profile/";

/**
 * What Profile Preview renders (story 13.2): the Working Copy as the
 * Homepage, or as the Profile page.
 */
export type ProfilePreviewView = "home" | "profile";

/** The previewed view: `profile` when asked for, otherwise the Homepage. */
export function profilePreviewView(value: string | null): ProfilePreviewView {
  return value === "profile" ? "profile" : "home";
}

/**
 * The Profile Preview's address: one static route, the Locale, the view and
 * the theme in the query (the Homepage view keeps its story 13.1 address).
 */
export function profilePreviewPath(
  locale: Locale = "en",
  view: ProfilePreviewView = "home",
  theme?: Theme,
): string {
  const page = view === "home" ? "" : `&view=${view}`;
  return `/profile/preview/?locale=${locale}${page}${themeParam(theme)}`;
}

/** The Profile's API calls, same-origin (lib/api.ts). */
export function httpProfileApi(
  fetchImpl: typeof fetch = fetch,
): ItemApi<ProfileSave, ProfileItem> {
  const write = (
    method: "PUT" | "POST",
    path: string,
    ifMatch: string,
    body?: ProfileSave | PublishRequest,
  ): Promise<ApiResult<ProfileItem>> =>
    apiRequest(
      {
        method,
        path,
        schema: profileItemSchema,
        headers: { "if-match": ifMatch },
        ...(body === undefined ? {} : { body }),
      },
      fetchImpl,
    );
  return {
    read: () =>
      apiRequest(
        { method: "GET", path: "/api/profile", schema: profileItemSchema },
        fetchImpl,
      ),
    save: (_id, ifMatch, payload) =>
      write("PUT", "/api/profile", ifMatch, payload),
    discard: (_id, ifMatch) => write("POST", "/api/profile/discard", ifMatch),
    publish: (_id, ifMatch, ndaConfirmation) =>
      write(
        "POST",
        "/api/profile/publish",
        ifMatch,
        ndaConfirmation === undefined ? undefined : { ndaConfirmation },
      ),
  };
}

/** The Profile's Save, conflict and Publish flows. */
export const profileSaveFlow = saveFlowFor(PROFILE_FORM_KIND);
export const profileConflictFlow = conflictFlowFor(PROFILE_FORM_KIND);
export const profilePublishFlow = publishFlowFor(PROFILE_FORM_KIND);

/** Whether a ref is one of the Profile's own pages, which Preview renders. */
function isProfileView(ref: RouteRef): ref is RouteRef & {
  kind: ProfilePreviewView;
} {
  return ref.kind === "home" || ref.kind === "profile";
}

/**
 * Profile Preview's addressing (AD-24, AD-13): the Profile's own pages, the
 * Homepage and the Profile page (story 13.2) of either Locale, stay in
 * Preview (the Language Switch, the header's identity link and Profile
 * cell, "Full profile →"); every other internal ref goes to the live public
 * page. Its own pages keep the previewed `theme` (story 17.1).
 */
export function profilePreviewRouteHref(
  publicOrigin: string,
  theme?: Theme,
): (ref: RouteRef) => string {
  return (ref) =>
    isProfileView(ref)
      ? profilePreviewPath(ref.locale, ref.kind, theme)
      : `${publicOrigin}${routePath(ref)}`;
}

/** Links that leave Profile Preview for the live site open in a new tab. */
export const profilePreviewOpensInNewTab = (ref: RouteRef) =>
  !isProfileView(ref);

export type ProfilePreviewLoad =
  | { readonly kind: "loading" }
  | { readonly kind: "loaded"; readonly preview: ProfilePreview }
  /** 409: no Working Copy; the saved version is the live one. */
  | { readonly kind: "nothing" }
  /** The request failed, the service failed, or the response was not valid. */
  | { readonly kind: "failed" };

/** `GET /api/profile/preview`, or `expired` on a 401. */
export async function fetchProfilePreview(
  fetchImpl: typeof fetch = fetch,
): Promise<ProfilePreviewLoad | "expired"> {
  const result = await apiRequest(
    {
      method: "GET",
      path: "/api/profile/preview",
      schema: profilePreviewSchema,
    },
    fetchImpl,
  );
  switch (result.kind) {
    case "ok":
      return { kind: "loaded", preview: result.data };
    case "unauthenticated":
      return "expired";
    case "rejected":
      return result.status === 409 ? { kind: "nothing" } : { kind: "failed" };
    default:
      return { kind: "failed" };
  }
}

/** Draft copy: why Profile Preview could not be shown, never naming content. */
export const PROFILE_PREVIEW_REASONS = {
  not_publishable:
    "it does not meet the publish requirements yet: a name, a professional title and an introduction in English",
  featured_not_published: "a featured project is not published",
  unrenderable: "the saved content could not be turned into a page",
  unreachable: "the CMS could not be reached",
} as const;
