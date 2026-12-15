// Loading the Project list (story 8.1): the list's state, or `expired` on a
// 401, which the page turns into the sign-in gate in place. The API result is
// reduced by `apiRequest`; nothing here acts on the session itself.
import { projectListSchema, type ProjectListItem } from "@portfolio/contracts";
import { apiRequest } from "./api";

export type ListState =
  | { readonly kind: "loading" }
  | { readonly kind: "failed" }
  | { readonly kind: "loaded"; readonly items: readonly ProjectListItem[] };

/** `GET /api/projects`: loaded items, `failed`, or `expired` on a 401. */
export async function fetchList(
  fetchImpl: typeof fetch = fetch,
): Promise<ListState | "expired"> {
  const result = await apiRequest(
    { method: "GET", path: "/api/projects", schema: projectListSchema },
    fetchImpl,
  );
  if (result.kind === "unauthenticated") return "expired";
  return result.kind === "ok"
    ? { kind: "loaded", items: result.data.items }
    : { kind: "failed" };
}

/** Owner-approved copy (2026-12-14): a row whose English title is missing or blank. */
export const UNTITLED = "Untitled project";

/**
 * A list row's title: its English title, else the untitled label (also for
 * a whitespace-only title, which a Save accepts).
 */
export function rowTitle(item: ProjectListItem): string {
  const title = item.title?.en;
  return title !== undefined && title.trim() !== "" ? title : UNTITLED;
}

/** The editor's address for a Project, or for a new one (story 8.3, D1). */
export function editorPath(id: string | null): string {
  return id === null ? "/projects/edit/" : `/projects/edit/?id=${id}`;
}
