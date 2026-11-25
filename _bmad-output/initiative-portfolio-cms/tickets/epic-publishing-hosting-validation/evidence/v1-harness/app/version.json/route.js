import { buildId, contentVersion, headScripts, release } from "../../lib/release.mjs";

export const dynamic = "force-static";

export function GET() {
  return Response.json({
    release: release(),
    contentVersion: contentVersion(),
    buildId: buildId(),
    headScripts: headScripts(),
  });
}
