import { solidPng } from "../../../lib/png.mjs";
import { releaseColour } from "../../../lib/release.mjs";

export const dynamic = "force-static";

// The OG image output type: a release-coloured PNG at a stable path.
export function GET() {
  return new Response(solidPng(120, 63, releaseColour()), {
    headers: { "Content-Type": "image/png" },
  });
}
