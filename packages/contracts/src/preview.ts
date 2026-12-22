import { z } from "zod";
import { savedAtSchema } from "./content-item.js";
import { PROFILE_LIMITS } from "./profile.js";
import { profileRenderModelSchema } from "./profile-render-model.js";
import { projectRenderModelSchema } from "./project-render-model.js";

/*
 * Project Preview (story 8.8) and Profile Preview (story 13.1) as the API
 * returns them (AD-13, AD-24).
 */

// A lowercase DNS name (punycode included), an optional port 1–65535 with no
// leading zero. Written out, because this package has no `URL` typing (it
// stays free of DOM and Node types), and an origin is all it needs.
const LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const PORT = "(?::([1-9][0-9]{0,4}))?";
const HTTPS_ORIGIN = new RegExp(`^https://${LABEL}(?:\\.${LABEL})*${PORT}$`);
const LOOPBACK_ORIGIN = new RegExp(
  `^http://(?:localhost|127\\.0\\.0\\.1|\\[::1\\])${PORT}$`,
);

/**
 * Whether `value` is a serialized web origin: exactly `https://host[:port]`,
 * lowercase, with no path, query, fragment, credentials or default port;
 * `http://` only for a loopback host (local development and tests). The API
 * checks `AUTH_ORIGIN` and `PUBLIC_SITE_ORIGIN` with it; the CMS checks the
 * public origin Preview returns.
 */
export function isWebOrigin(value: string): boolean {
  const https = HTTPS_ORIGIN.exec(value);
  const match = https ?? LOOPBACK_ORIGIN.exec(value);
  if (match === null) return false;
  const port = match[1];
  if (port === undefined) return true;
  // A scheme's default port is not part of its serialized origin.
  const defaultPort = https === null ? "80" : "443";
  return port !== defaultPort && Number(port) <= 65535;
}

export const webOriginSchema = z
  .string()
  .refine(isWebOrigin, { message: "Must be an https:// origin." });

/**
 * Why a saved Working Copy cannot be previewed (UX-H8; 8.7 D2). Closed and
 * content-free: `not_publishable` when it does not meet the publish tier,
 * `unrenderable` for any other builder refusal.
 */
export const PREVIEW_UNAVAILABLE_REASONS = [
  "not_publishable",
  "unrenderable",
] as const;

export type PreviewUnavailableReason =
  (typeof PREVIEW_UNAVAILABLE_REASONS)[number];

/**
 * The Profile's reasons (story 14.3): also `featured_not_published`, when the
 * saved selection holds a Project that is not published, so a Publish of it
 * would be refused.
 */
export const PROFILE_PREVIEW_UNAVAILABLE_REASONS = [
  ...PREVIEW_UNAVAILABLE_REASONS,
  "featured_not_published",
] as const;

export type ProfilePreviewUnavailableReason =
  (typeof PROFILE_PREVIEW_UNAVAILABLE_REASONS)[number];

const unavailableSchema = z.strictObject({
  status: z.literal("unavailable"),
  reason: z.enum(PREVIEW_UNAVAILABLE_REASONS),
});

/**
 * A Project's Preview renders its saved Working Copy inside the live
 * identity: `profile` is the live Profile's render model, never its Working
 * Copy (story 13.1).
 */
export const projectPreviewResultSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("ready"),
    model: projectRenderModelSchema,
    profile: profileRenderModelSchema,
  }),
  unavailableSchema,
]);

/**
 * `GET /api/projects/:id/preview`: the last saved Working Copy's render
 * model, or why there is none, with when it was saved and the public site's
 * origin, the target of every link that leaves the previewed item.
 */
export const projectPreviewSchema = z.strictObject({
  savedAt: savedAtSchema,
  publicOrigin: webOriginSchema,
  result: projectPreviewResultSchema,
});

export type ProjectPreview = z.infer<typeof projectPreviewSchema>;
export type ProjectPreviewResult = z.infer<typeof projectPreviewResultSchema>;

/**
 * The Profile's Preview renders its saved Working Copy everywhere: the
 * Homepage, the header, the footer and the contacts (Owner, 2026-12-19).
 * `featured` holds the render models of the Projects that Working Copy
 * features, in its order, each from its live revision (story 14.3).
 */
export const profilePreviewResultSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("ready"),
    model: profileRenderModelSchema,
    featured: z
      .array(projectRenderModelSchema)
      .max(PROFILE_LIMITS.featuredProjectsMaxItems),
  }),
  z.strictObject({
    status: z.literal("unavailable"),
    reason: z.enum(PROFILE_PREVIEW_UNAVAILABLE_REASONS),
  }),
]);

/**
 * `GET /api/profile/preview`: the last saved Working Copy's render model, or
 * why there is none, with when it was saved and the public site's origin.
 */
export const profilePreviewSchema = z.strictObject({
  savedAt: savedAtSchema,
  publicOrigin: webOriginSchema,
  result: profilePreviewResultSchema,
});

export type ProfilePreview = z.infer<typeof profilePreviewSchema>;
export type ProfilePreviewResult = z.infer<typeof profilePreviewResultSchema>;
