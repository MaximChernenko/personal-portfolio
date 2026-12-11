// Cookie allowlisting for the auth mount and the owner check (story 7.1).
// Better Auth reads whatever cookies a request carries (the session, the
// sign-in challenge, `trust_device`, `dont_remember`, the session-data cache);
// each caller forwards only the cookies its endpoint needs, so the others
// cannot reach the framework. A name that appears more than once is dropped:
// which copy the framework would read is not ours to guess.

/**
 * The `Cookie` header holding only the allowed cookies, in their original
 * form, or `undefined` when none is present exactly once.
 */
export function allowedCookieHeader(
  header: string | readonly string[] | undefined,
  allowed: readonly string[],
): string | undefined {
  if (header === undefined) return undefined;
  const pairs = [header]
    .flat()
    .flatMap((line) => line.split(";"))
    .map((pair) => pair.trim())
    .filter((pair) => pair.includes("="));
  const kept: string[] = [];
  for (const name of allowed) {
    const matching = pairs.filter((pair) => cookieName(pair) === name);
    if (matching.length === 1) kept.push(matching[0]);
  }
  return kept.length > 0 ? kept.join("; ") : undefined;
}

/** The name of a `name=value` pair (the whole pair when it has no `=`). */
function cookieName(pair: string): string {
  const equals = pair.indexOf("=");
  return (equals === -1 ? pair : pair.slice(0, equals)).trim();
}

/** The cookie name of one `Set-Cookie` line. */
export function setCookieName(line: string): string {
  return cookieName(line.split(";", 1)[0] ?? "");
}
