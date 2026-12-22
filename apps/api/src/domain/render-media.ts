// The `media` of a render model (story 15.1; AD-16, AD-24): the assets the
// built pages really place, out of those the caller read. Shared by the
// Project and the Profile builder. Pure: it imports only
// `@portfolio/contracts`.
import { mediaRefSchema, type MediaRef } from "@portfolio/contracts";

/** Adds the asset id of every image node anywhere under `value`. */
function collectAssetIds(value: unknown, ids: Set<string>): void {
  if (typeof value !== "object" || value === null) return;
  const { type, attrs } = value as { type?: unknown; attrs?: unknown };
  const id = (attrs as { assetId?: unknown } | null | undefined)?.assetId;
  if (type === "image" && typeof id === "string") ids.add(id);
  for (const entry of Object.values(value)) collectAssetIds(entry, ids);
}

/**
 * The refs of `available` that `pages` place, or `undefined` for none, so a
 * model without images has no `media` key. An image whose asset is missing
 * from `available` gets no ref here, and the model's schema then refuses it.
 */
export function pageMedia(
  pages: unknown,
  available: unknown,
): MediaRef[] | undefined {
  const ids = new Set<string>();
  collectAssetIds(pages, ids);
  if (ids.size === 0) return undefined;
  const refs = mediaRefSchema.array().safeParse(available);
  const media = (refs.data ?? []).filter(({ assetId }) => ids.has(assetId));
  return media.length === 0 ? undefined : media;
}
