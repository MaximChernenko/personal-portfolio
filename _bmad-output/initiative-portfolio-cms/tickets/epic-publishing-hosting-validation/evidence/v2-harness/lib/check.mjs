// Version identity and the two decisions of the site-sync shape (AD-10,
// AD-11), as pure functions:
// - Decide: desired version vs production → in-sync | build | not-confirmed;
// - the pre-promotion check in Deploy: production version <= ours and
//   production commit ancestor-or-equal of ours, else refuse; an unreadable
//   production identity is not-confirmed, never a promotion.
// The production identity is read from the project's canonical_deployment
// (deployment_trigger.metadata: commit_message "cv=<N>", commit_hash),
// the mechanism V1 recorded (evidence C5).

const PREFIX = "cv=";

/** The commit message the harness writes on every deployment. */
export function commitMessage(version) {
  if (!Number.isInteger(version) || version < 0) throw new RangeError("version must be a non-negative integer");
  return `${PREFIX}${version}`;
}

/**
 * Production identity from a GET project response. `response` is
 * { status, body } or null (network error). Returns
 * { readable: true, empty: true } when no production deployment exists yet,
 * { readable: true, version, commit } when the metadata parses, and
 * { readable: false, reason } otherwise (HTTP error, unknown metadata).
 */
export function parseIdentity(response) {
  if (!response) return { readable: false, reason: "network error" };
  if (response.status !== 200 || response.body?.success === false) {
    return { readable: false, reason: `HTTP ${response.status}` };
  }
  const canonical = response.body?.result?.canonical_deployment;
  if (!canonical) return { readable: true, empty: true };
  const meta = canonical.deployment_trigger?.metadata ?? {};
  const match = /^cv=(\d+)$/.exec(meta.commit_message ?? "");
  if (!match || !/^[0-9a-f]{40}$/.test(meta.commit_hash ?? "")) {
    return { readable: false, reason: "production metadata is not harness metadata" };
  }
  return { readable: true, version: Number(match[1]), commit: meta.commit_hash };
}

/** Decide: what this run should do for the desired version. */
export function decide(desired, production) {
  if (!production.readable) return { action: "not-confirmed", reason: `production unreadable (${production.reason})` };
  if (production.empty) return { action: "build", reason: "no production deployment yet" };
  if (production.version === desired.version) return { action: "in-sync", reason: `production serves ${desired.version}` };
  if (production.version > desired.version) {
    return { action: "in-sync", reason: `production ${production.version} is newer than desired ${desired.version}; nothing to promote` };
  }
  return { action: "build", reason: `production ${production.version} < desired ${desired.version}` };
}

/**
 * The pre-promotion check. `ours`: { version, commit }. `production`: an
 * identity from parseIdentity. `isAncestor`: whether production.commit is an
 * ancestor of or equal to ours.commit (true/false), or null when unknown.
 * Returns { promote: boolean, outcome: "promote" | "refuse" | "not-confirmed", reason }.
 */
export function prePromotion(ours, production, isAncestor) {
  if (!production.readable) {
    return { promote: false, outcome: "not-confirmed", reason: `production unreadable (${production.reason})` };
  }
  if (production.empty) return { promote: true, outcome: "promote", reason: "no production deployment yet" };
  if (production.version > ours.version) {
    return { promote: false, outcome: "refuse", reason: `production ${production.version} > ours ${ours.version}` };
  }
  if (production.commit === ours.commit) return { promote: true, outcome: "promote", reason: "same commit" };
  if (isAncestor === null || isAncestor === undefined) {
    return { promote: false, outcome: "not-confirmed", reason: "ancestry unknown" };
  }
  if (!isAncestor) {
    return { promote: false, outcome: "refuse", reason: "production commit is not an ancestor of ours" };
  }
  return { promote: true, outcome: "promote", reason: `production ${production.version} <= ours ${ours.version}, ancestor` };
}

/** Maps a GitHub compare status (base = production, head = ours) to ancestry. */
export function ancestryFromCompare(status) {
  if (status === "identical" || status === "ahead") return true;
  if (status === "behind" || status === "diverged") return false;
  return null;
}
