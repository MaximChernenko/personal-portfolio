// Section-aware navigation (story 8.5; DESIGN.md "Interaction and layout
// conventions"): a nav item is current on its own page and on every route
// nested under it (the Projects list, the editor, creating a Project),
// whatever the query string. The pathname never carries the query, and the
// static export's trailing slash is ignored.

/** A pathname without its trailing slashes ("/" stays "/"). */
const trimmed = (path: string) => path.replace(/\/+$/, "") || "/";

/**
 * The `aria-current` of the nav item linking to `href` on `pathname`:
 * `"page"` on the item's own page, `"true"` on a route nested under it,
 * `undefined` elsewhere. The root item ("/") owns no section.
 */
export function navCurrent(
  pathname: string,
  href: string,
): "page" | "true" | undefined {
  const path = trimmed(pathname);
  const page = trimmed(href);
  if (path === page) return "page";
  if (page !== "/" && path.startsWith(`${page}/`)) return "true";
  return undefined;
}
