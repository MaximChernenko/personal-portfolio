// Strings more than one CMS screen shows (story 8.1). EXPERIENCE.md's CMS
// strings are used verbatim; the ones it lacks were approved by the Owner at
// the visual review (2026-12-14).

export const PRODUCT_NAME = "Portfolio CMS";

/** "‹Page› – Portfolio CMS". */
export function documentTitle(page: string): string {
  return `${page} – ${PRODUCT_NAME}`;
}

/** Owner-approved copy (2026-12-14): the network, service or invalid-response failure. */
export const UNREACHABLE_MESSAGE =
  "Could not reach the CMS. Check your connection and try again.";
