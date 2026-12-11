// pnpm install hooks (story 7.1). better-auth declares every framework it
// can integrate with as an optional peer dependency, and pnpm resolves the
// ones the workspace happens to hold (next, react, react-dom, vitest) for it.
// That would put Next.js, React, Babel, SWC and sharp into the API's
// production deploy (`pnpm deploy --prod`, Dockerfile), although the API
// imports none of them. Only better-auth's optional peers are dropped, except
// `pg`, which the API depends on itself.
const KEEP = new Set(["pg"]);

function readPackage(pkg) {
  if (pkg.name === "better-auth" && pkg.peerDependencies) {
    for (const name of Object.keys(pkg.peerDependencies)) {
      if (KEEP.has(name)) continue;
      if (pkg.peerDependenciesMeta?.[name]?.optional !== true) continue;
      delete pkg.peerDependencies[name];
      delete pkg.peerDependenciesMeta[name];
    }
  }
  return pkg;
}

module.exports = { hooks: { readPackage } };
