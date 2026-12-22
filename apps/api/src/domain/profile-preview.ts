// Profile Preview (story 13.1; AD-13, AD-24): the render model of the
// Profile's last saved Working Copy, through the one Profile builder the
// export uses, and the render models of the Projects it features (story
// 14.3), each from its live revision through the check and builder the export
// uses. Pure and framework-free: the caller reads the rows and authorizes the
// Owner. A refusal becomes one closed, content-free reason; the builder's
// issues are dropped and nothing partial is returned.
import {
  featuredProjectsSchema,
  type ProfilePreviewResult,
  type ProjectRenderModel,
} from "@portfolio/contracts";
import {
  buildProfileRenderModelFromWorkingCopy,
  type ProfileWorkingCopySource,
} from "./profile-render-model.js";
import { buildLiveProject, type LiveProjectRow } from "./project-export.js";

/**
 * The featured Projects' item ids of a stored body, read without trusting it
 * (Preview reads the Projects before the builder validates the body): a
 * malformed list is none, and the builder then refuses the body.
 */
export function storedFeaturedProjects(body: unknown): readonly string[] {
  const value =
    typeof body === "object" && body !== null && "featuredProjects" in body
      ? body.featuredProjects
      : undefined;
  const ids = featuredProjectsSchema.safeParse(value);
  return ids.success ? ids.data : [];
}

/**
 * What Publish would put on the Homepage, or why it cannot be previewed.
 * `live` holds the live rows of the featured Projects, in any order. The
 * order of the reasons is the order of Publish's gates: the publish tier
 * first, then a featured Project that is not live, which refuses the whole
 * Preview rather than leaving that Project out.
 */
export function buildProfilePreview(
  source: ProfileWorkingCopySource,
  live: readonly LiveProjectRow[],
): ProfilePreviewResult {
  const built = buildProfileRenderModelFromWorkingCopy(source);
  if (!built.ok) {
    return {
      status: "unavailable",
      reason:
        built.reason === "not_publishable" ? "not_publishable" : "unrenderable",
    };
  }
  const rows = built.featured.flatMap(
    (id) => live.find((row) => row.itemId === id) ?? [],
  );
  if (rows.length < built.featured.length) {
    return { status: "unavailable", reason: "featured_not_published" };
  }
  const featured: ProjectRenderModel[] = [];
  for (const row of rows) {
    const project = buildLiveProject(row);
    if (!project.ok) return { status: "unavailable", reason: "unrenderable" };
    featured.push(project.model);
  }
  return { status: "ready", model: built.model, featured };
}
