// Profile Preview (story 13.1; AD-13, AD-24): the render model of the
// Profile's last saved Working Copy, through the one Profile builder the
// export uses. Pure and framework-free: the caller reads the item and
// authorizes the Owner. A refusal becomes one closed, content-free reason;
// the builder's issues are dropped and nothing partial is returned.
import type { ProfilePreviewResult } from "@portfolio/contracts";
import {
  buildProfileRenderModelFromWorkingCopy,
  type ProfileWorkingCopySource,
} from "./profile-render-model.js";

/** The Working Copy's render model, or why it cannot be previewed. */
export function buildProfilePreview(
  source: ProfileWorkingCopySource,
): ProfilePreviewResult {
  const built = buildProfileRenderModelFromWorkingCopy(source);
  if (built.ok) return { status: "ready", model: built.model };
  return {
    status: "unavailable",
    reason:
      built.reason === "not_publishable" ? "not_publishable" : "unrenderable",
  };
}
