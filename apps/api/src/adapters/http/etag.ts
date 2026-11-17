// Item ETags (story 5.2, AD-5): `"<db_epoch>.<edit_version>"`, strong and
// quoted. It changes when the item changes (edit_version) or the database is
// restored (db_epoch). Clients treat it as opaque; the If-Match parser comes
// with Save.

/** The strong ETag for an item version read in one database snapshot. */
export function formatEtag(dbEpoch: string, editVersion: string): string {
  return `"${dbEpoch}.${editVersion}"`;
}
