// Project Preview (story 8.8; AD-13, AD-24, 8.7 Owner D1 and D2): the
// render model of one Project's last saved Working Copy, through the one
// render-model builder the export uses. Pure and framework-free, like the
// builder: the caller reads the item and authorizes the Owner.
//
// The slug (D1): the item's registry slug when it has one; otherwise, for a
// never-published item, a provisional slug from the slug function. The
// provisional slug is a Preview concern only: nothing registers or stores
// it, Preview shows no URL built from it, and the CMS resolves the item's
// own routes to its Preview route, never to a public page that may hold the
// same slug.
//
// The ADR numbers (story 14.2) work the same way: a registered ADR shows its
// permanent number, any other the number the next Publish would give it, by
// the rule Publish itself uses. Nothing is written.
//
// A refusal (D2) becomes one closed, content-free reason; the builder's
// issues are dropped, so no path, code or value of refused content leaves
// the API. Nothing partial is returned.
import {
  slugify,
  type ProfileRenderModel,
  type ProjectPreviewResult,
} from "@portfolio/contracts";
import {
  assignAdrNumbers,
  storedAdrIds,
  type AdrNumbers,
} from "#api/domain/adr-numbers.js";
import { buildProjectRenderModelFromWorkingCopy } from "#api/domain/project-render-model.js";

/** A Working Copy as stored: every value untrusted. */
export interface ProjectPreviewSource {
  readonly schemaVersion: unknown;
  readonly body: unknown;
  readonly governance: unknown;
  /** The item's `slug_registry` slug; `null` when it was never published. */
  readonly registrySlug: string | null;
  /** The item's registered ADR numbers; `{}` when it was never published. */
  readonly registeredAdrNumbers: AdrNumbers;
  /** The media assets the Working Copy places (story 15.1). */
  readonly media?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The slug Preview builds with: the registry slug, or `slugify` of the stored
 * English title (any non-string title counts as none). Never written.
 */
export function previewSlug(source: ProjectPreviewSource): string {
  if (source.registrySlug !== null) return source.registrySlug;
  const title = isRecord(source.body) ? source.body.title : undefined;
  const en = isRecord(title) ? title.en : undefined;
  return slugify(typeof en === "string" ? en : "");
}

/**
 * The Working Copy's render model, with the live Profile's (story 13.1:
 * the header and footer show the live identity, never the Profile's
 * Working Copy), or why it cannot be previewed. Without a live Profile
 * model (`null`: none, or one the builder refused) nothing can be rendered.
 */
export function buildProjectPreview(
  source: ProjectPreviewSource,
  profile: ProfileRenderModel | null,
): ProjectPreviewResult {
  const built = buildProjectRenderModelFromWorkingCopy({
    schemaVersion: source.schemaVersion,
    body: source.body,
    governance: source.governance,
    slug: previewSlug(source),
    adrNumbers: assignAdrNumbers(
      storedAdrIds(source.body),
      source.registeredAdrNumbers,
    ).numbers,
    media: source.media,
  });
  if (built.ok) {
    return profile === null
      ? { status: "unavailable", reason: "unrenderable" }
      : { status: "ready", model: built.model, profile };
  }
  return {
    status: "unavailable",
    reason:
      built.reason === "not_publishable" ? "not_publishable" : "unrenderable",
  };
}
