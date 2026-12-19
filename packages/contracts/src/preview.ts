import { z } from "zod";
import { savedAtSchema } from "./content-item.js";
import { projectRenderModelSchema } from "./project-render-model.js";

/*
 * Project Preview as the API returns it (story 8.8; AD-13, AD-24).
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

export const projectPreviewResultSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("ready"),
    model: projectRenderModelSchema,
  }),
  z.strictObject({
    status: z.literal("unavailable"),
    reason: z.enum(PREVIEW_UNAVAILABLE_REASONS),
  }),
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
