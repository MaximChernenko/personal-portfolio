// `_headers` parsing and matching shared by the local server and the probe.
// Emulates the documented Cloudflare Pages merge: every matching rule applies
// and a repeated header name is joined with ", ". Supports exact paths and a
// single `*` splat, which is all the generated files use.
export function parseHeaders(text) {
  const rules = [];
  for (const line of text.split("\n")) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) rules.push({ pattern: line.trim(), headers: [] });
    else {
      const i = line.indexOf(":");
      rules.at(-1).headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
    }
  }
  return rules;
}

function matches(pattern, urlPath) {
  if (!pattern.includes("*")) return pattern === urlPath;
  const [prefix, suffix] = pattern.split("*");
  return urlPath.startsWith(prefix) && urlPath.endsWith(suffix);
}

export function headersFor(rules, urlPath) {
  const merged = new Map();
  for (const rule of rules) {
    if (!matches(rule.pattern, urlPath)) continue;
    for (const [name, value] of rule.headers) {
      const key = name.toLowerCase();
      merged.set(key, merged.has(key) ? `${merged.get(key)}, ${value}` : value);
    }
  }
  return merged;
}
