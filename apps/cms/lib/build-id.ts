// The id Next.js names two folders of the CMS export after (`_next/<id>`).
// Its own random ids may start with `-`, about 1 in 64, and the API refuses
// such a name when it loads the export (SAFE_SEGMENT in
// apps/api/src/adapters/http/cms-static.ts), so the image would not start.
import { randomBytes } from "node:crypto";

/** 21 characters of `A-Z a-z 0-9 _ -`, the same form as Next.js's own ids. */
const randomId = () => randomBytes(16).toString("base64url").slice(0, 21);

/**
 * A random build id the API accepts: it never starts with `-`. As in Next.js,
 * an id containing "ad" is drawn again, because ad blockers match it.
 */
export function generateBuildId(draw: () => string = randomId): string {
  let id = draw();
  while (id.startsWith("-") || /ad/i.test(id)) id = draw();
  return id;
}
