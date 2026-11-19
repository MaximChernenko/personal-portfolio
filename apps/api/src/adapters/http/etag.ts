// Item ETags (story 5.2, AD-5): `"<db_epoch>.<edit_version>"`, strong and
// quoted. It changes when the item changes (edit_version) or the database is
// restored (db_epoch). Clients treat it as opaque; the API parses its own
// format back from `If-Match` (story 5.3).

/** The two halves of an item ETag, as decimal and UUID strings. */
export interface ItemVersion {
  /** `site_state.db_epoch`, a lowercase UUID. */
  readonly dbEpoch: string;
  /** The `bigint` edit_version as its decimal string. */
  readonly editVersion: string;
}

/** The strong ETag for an item version read in one database snapshot. */
export function formatEtag(dbEpoch: string, editVersion: string): string {
  return `"${dbEpoch}.${editVersion}"`;
}

// Exactly one strong ETag in the API's own format: a lowercase UUID (as
// PostgreSQL prints it), a dot, and a positive decimal of at most 19 digits.
const ITEM_ETAG =
  /^"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([1-9][0-9]{0,18})"$/;

/**
 * The item version an `If-Match` header names, or `undefined` when the header
 * is not exactly one strong ETag in the API's format: missing, empty, `*`,
 * weak (`W/"…"`), unquoted, a list of several, a repeated header, or any other
 * value. Surrounding spaces and tabs (HTTP optional whitespace) are ignored.
 * The parts are returned as strings and compared as strings, so a version
 * beyond the `bigint` range simply never matches.
 */
export function parseIfMatch(
  header: string | readonly string[] | undefined,
): ItemVersion | undefined {
  if (typeof header !== "string") return undefined;
  const match = ITEM_ETAG.exec(header.replace(/^[ \t]+|[ \t]+$/g, ""));
  if (match === null) return undefined;
  return { dbEpoch: match[1], editVersion: match[2] };
}
