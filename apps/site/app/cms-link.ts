// The footer's Admin link target (story 8.1 follow-up): the CMS of the
// environment the site is built for, read once at build time from
// SITE_CMS_URL. deploy-site derives it from the environment's own
// SITE_EXPORT_URL (the API serves the CMS on its origin), so staging links
// to the staging CMS and production to its own; nothing is hard-coded. Unset
// (local and fixture builds without it): no link. Set but malformed: the
// build fails, never a broken link. Only the URL reaches the page; no CMS
// code, request or session state does.
export const SITE_CMS_URL = "SITE_CMS_URL";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The CMS URL (`<origin>/`) for the Admin link, or `undefined` when unset. */
export function cmsUrl(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | undefined {
  const value = env[SITE_CMS_URL];
  if (value === undefined || value === "") return undefined;
  const refuse = () =>
    new Error(
      `${SITE_CMS_URL} must be an https:// origin (http:// only on a loopback host), with no path, query, fragment or credentials.`,
    );
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw refuse();
  }
  const scheme =
    url.protocol === "https:" ||
    (url.protocol === "http:" && LOOPBACK.has(url.hostname));
  if (
    !scheme ||
    url.username !== "" ||
    url.password !== "" ||
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== "" ||
    value.includes("?") ||
    value.includes("#")
  ) {
    throw refuse();
  }
  return `${url.origin}/`;
}
