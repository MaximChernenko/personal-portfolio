// Release switches for the V1 fixture. RELEASE=R1|R2|R3 changes the content
// and version.json; R3 drops page b and its media file. HEAD_SCRIPTS=external
// moves the theme and locale head scripts to /v1-head/*.js (CSP option C).
export const RELEASES = ["R1", "R2", "R3"];
export const LOCALES = ["en", "uk"];

export function release() {
  const value = process.env.RELEASE ?? "R1";
  if (!RELEASES.includes(value)) {
    throw new Error(`RELEASE must be one of ${RELEASES.join(", ")}`);
  }
  return value;
}

export function headScripts() {
  const value = process.env.HEAD_SCRIPTS ?? "inline";
  if (value !== "inline" && value !== "external") {
    throw new Error("HEAD_SCRIPTS must be inline or external");
  }
  return value;
}

export function contentVersion() {
  return RELEASES.indexOf(release()) + 1;
}

export function buildId() {
  return `v1-${release()}`;
}

export function workSlugs() {
  return release() === "R3" ? ["a"] : ["a", "b"];
}

export function siteOrigin() {
  return process.env.SITE_ORIGIN ?? "https://example.invalid";
}

// One colour per release so the media file and OG image change between releases.
export function releaseColour() {
  return { R1: [200, 40, 40], R2: [40, 160, 60], R3: [40, 80, 200] }[release()];
}
