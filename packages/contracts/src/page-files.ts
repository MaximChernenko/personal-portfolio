import { routePath, type RouteRef } from "./routes.js";

/*
 * The public files of a page (story 12.1): the page itself and the data files
 * the build writes beside it, which hold its whole content and which a
 * visitor's browser asks for on a client-side navigation. A removal is
 * checked on all of them. The names are Next.js's: apps/site's build test
 * fails when a build writes others.
 */
const COMMON = ["index.txt", "__next._full.txt", "__next._tree.txt"] as const;

export const PAGE_DATA_FILES = {
  project: [...COMMON, "__next.$d$locale.work.$d$slug.__PAGE__.txt"],
  adr: [...COMMON, "__next.$d$locale.work.$d$slug.adr.$d$number.__PAGE__.txt"],
} as const;

/** The public paths of a Project's or an ADR's page: the page, then its data. */
export function pageFilePaths(
  ref: Extract<RouteRef, { kind: "project" | "adr" }>,
): string[] {
  const page = routePath(ref);
  return [page, ...PAGE_DATA_FILES[ref.kind].map((file) => `${page}${file}`)];
}
