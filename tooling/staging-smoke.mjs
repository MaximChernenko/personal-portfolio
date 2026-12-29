// Unauthenticated smoke checks of a deployed API image (story 4.1; AD-15:
// no credential of any kind). Run by the main pipeline after the
// production deploy, and locally against `docker run`:
//
//   node tooling/staging-smoke.mjs https://<service>.run.app
//   node tooling/staging-smoke.mjs --allow-http http://127.0.0.1:8080
//
// Checks: the CMS shell (200 HTML), health (200, status only), unknown paths
// (404 problem+json), protected routes without a credential (401), the
// security headers on each of those, and that plain HTTP redirects to HTTPS.
// `--allow-http` accepts an http:// base URL and skips the redirect check,
// which only the real host can answer. Prints one line per check and exits 1
// naming every failed check; never prints a response body.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const PROBLEM_TYPE = "application/problem+json";

/** The headers every response must carry, exactly (or containing, for CSP). */
export const REQUIRED_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex, nofollow",
};
const CSP_DIRECTIVE = "frame-ancestors 'none'";

const TIMEOUT_MS = 20_000;

function mediaType(response) {
  return (response.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
}

/** The header problems of a response, as short phrases. */
export function headerProblems(response) {
  const problems = [];
  for (const [name, expected] of Object.entries(REQUIRED_HEADERS)) {
    const actual = response.headers.get(name);
    if (actual !== expected) {
      problems.push(`${name} is ${JSON.stringify(actual)}`);
    }
  }
  const csp = response.headers.get("content-security-policy") ?? "";
  if (!csp.split(";").some((part) => part.trim() === CSP_DIRECTIVE)) {
    problems.push(`content-security-policy lacks ${CSP_DIRECTIVE}`);
  }
  return problems;
}

/**
 * The checks for a base URL: each has a name, a path and a function that
 * returns the problems of a response (empty when it passes).
 */
function checks() {
  const expect = (status, type) => async (response) => {
    const problems = [];
    if (response.status !== status) {
      problems.push(`status ${response.status}, expected ${status}`);
    }
    if (mediaType(response) !== type) {
      problems.push(`content-type ${JSON.stringify(mediaType(response))}`);
    }
    return [...problems, ...headerProblems(response)];
  };
  return [
    { name: "CMS shell", path: "/", check: expect(200, "text/html") },
    {
      name: "health",
      path: "/api/health",
      check: async (response) => {
        const problems = await expect(200, "application/json")(response);
        const body = await response.text();
        if (body !== '{"status":"ok"}') problems.push("unexpected body");
        return problems;
      },
    },
    { name: "unknown path", path: "/nope", check: expect(404, PROBLEM_TYPE) },
    {
      name: "unknown API path",
      path: "/api/nope",
      check: expect(404, PROBLEM_TYPE),
    },
    {
      name: "owner route without a credential",
      path: "/api/projects",
      check: expect(401, PROBLEM_TYPE),
    },
    {
      name: "export route without a credential",
      path: "/api/export",
      check: expect(401, PROBLEM_TYPE),
    },
  ];
}

/** HTTP on the same host answers a redirect to the HTTPS URL. */
async function redirectProblems(base, fetchImpl) {
  const http = new URL(base);
  http.protocol = "http:";
  const response = await fetchImpl(http, {
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const location = response.headers.get("location") ?? "";
  const problems = [];
  if (response.status < 300 || response.status > 399) {
    problems.push(`status ${response.status}, expected a redirect`);
  }
  let target;
  try {
    target = new URL(location, http);
  } catch {
    target = undefined;
  }
  if (target?.protocol !== "https:" || target.host !== http.host) {
    problems.push(`location is ${JSON.stringify(location)}`);
  }
  return problems;
}

/**
 * Runs every check against `base`. Returns `{ name, problems }` per check;
 * a request error is a problem of its check, never a throw.
 * @param {string} base the deployment's origin
 * @param {{ allowHttp?: boolean, fetch?: typeof fetch }} [options]
 */
export async function runSmoke(
  base,
  { allowHttp = false, fetch: fetchImpl = fetch } = {},
) {
  const url = new URL(base);
  if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) {
    throw new Error(
      "the base URL must be https:// (or http:// with --allow-http)",
    );
  }
  if (
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error(
      "the base URL must be an origin, with no path, query or credentials",
    );
  }
  const results = [];
  for (const { name, path, check } of checks()) {
    let problems;
    try {
      const response = await fetchImpl(new URL(path, url), {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      problems = await check(response);
    } catch (error) {
      problems = [`request failed (${error?.name ?? "error"})`];
    }
    results.push({ name, problems });
  }
  if (url.protocol === "https:") {
    let problems;
    try {
      problems = await redirectProblems(url, fetchImpl);
    } catch (error) {
      problems = [`request failed (${error?.name ?? "error"})`];
    }
    results.push({ name: "HTTP redirects to HTTPS", problems });
  }
  return results;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "allow-http": { type: "boolean", default: false } },
  });
  if (positionals.length !== 1) {
    console.error(
      "usage: node tooling/staging-smoke.mjs [--allow-http] <origin>",
    );
    process.exit(2);
  }
  let results;
  try {
    results = await runSmoke(positionals[0], {
      allowHttp: values["allow-http"],
    });
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const failed = results.filter((result) => result.problems.length > 0);
  for (const { name, problems } of results) {
    console.log(
      problems.length === 0
        ? `ok      ${name}`
        : `FAILED  ${name}: ${problems.join("; ")}`,
    );
  }
  if (failed.length > 0) {
    console.error(
      `Smoke checks failed: ${failed.map((result) => result.name).join(", ")}.`,
    );
    process.exit(1);
  }
  console.log("Smoke checks passed.");
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === realpathSync(process.argv[1])
) {
  await main();
}
