// The two build settings that tell one environment's site from another's
// (story 18.1, Owner D1), read once at build time:
// - SITE_ORIGIN, required: the site's own origin, for every absolute address
//   (canonical, alternates, sitemap, link previews);
// - SITE_INDEXABLE, `true` or absent: whether search engines may list the
//   site. No workflow or default sets it (G4): the Owner does, at Launch
//   sign-off (20.2).
// Anything else, or `true` for an address that is not a public site's own
// domain, fails the build: a mistake never yields an indexable site. The
// release refuses the contradictions only it can see
// (tooling/site-release/release.mjs).
import { isWebOrigin } from "@portfolio/contracts";

export const SITE_ORIGIN = "SITE_ORIGIN";
export const SITE_INDEXABLE = "SITE_INDEXABLE";

export interface SiteSettings {
  /** `https://host`, with no trailing slash. */
  readonly origin: string;
  readonly indexable: boolean;
}

/** Hosts that are never a public site's own domain. */
const NOT_A_DOMAIN =
  /^(?:.+\.)?(?:pages\.dev|localhost)$|^\[|^\d+(?:\.\d+){3}$|^[^.]+$/;

export function siteSettings(
  env: Readonly<Record<string, string | undefined>> = process.env,
): SiteSettings {
  const origin = env[SITE_ORIGIN] ?? "";
  if (!isWebOrigin(origin)) {
    throw new Error(
      `${SITE_ORIGIN} must be the site's https:// origin (http:// only on a loopback host), lowercase, with no path or trailing slash.`,
    );
  }
  // GitHub passes an unset variable as an empty string.
  const value = env[SITE_INDEXABLE] ?? "";
  if (value !== "" && value !== "true") {
    throw new Error(`${SITE_INDEXABLE} must be "true" or absent.`);
  }
  const indexable = value === "true";
  const { protocol, hostname } = new URL(origin);
  if (indexable && (protocol !== "https:" || NOT_A_DOMAIN.test(hostname))) {
    throw new Error(
      `${SITE_INDEXABLE} is refused: ${SITE_ORIGIN} is not a public domain over https.`,
    );
  }
  return { origin, indexable };
}
