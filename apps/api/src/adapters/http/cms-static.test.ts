// The static CMS routes (story 4.1): each export file is one public GET route
// with a content type from the closed map and its cache policy; everything
// else stays the guard's 404; unusable exports are refused at load time,
// naming the file.
import { symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { TEST_EXPORT_CREDENTIAL_SHA256 } from "#api/testing/test-app.js";
import {
  CMS_FIXTURE_FILES,
  writeCmsFixture,
  type CmsFixture,
} from "#api/testing/cms-fixture.js";
import { buildApp } from "./app.js";
import { createHash } from "node:crypto";
import {
  CmsStaticError,
  cmsStaticRoutes,
  inlineScriptHashes,
  inlineScripts,
  loadCmsExport,
  MAX_TOTAL_BYTES,
  scriptHash,
  urlOf,
} from "./cms-static.js";
import { PROBLEM_CONTENT_TYPE, problemBody } from "./problem.js";
import { contentSecurityPolicy, SECURITY_HEADERS } from "./security-headers.js";

const fixtures: CmsFixture[] = [];
const apps: FastifyInstance[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  for (const fixture of fixtures.splice(0)) fixture.remove();
});

function fixture(files?: Parameters<typeof writeCmsFixture>[0]): string {
  const written = writeCmsFixture(files);
  fixtures.push(written);
  return written.dir;
}

async function serve(dir: string): Promise<FastifyInstance> {
  const app = await buildApp({
    exportCredentialDigest: Buffer.from(TEST_EXPORT_CREDENTIAL_SHA256, "hex"),
    ownerAuthenticated: async () => false,
    csrfOrigin: "http://localhost",
    logStream: { write: () => undefined },
    routes: cmsStaticRoutes(await loadCmsExport(dir)),
  });
  apps.push(app);
  return app;
}

describe("urlOf", () => {
  it.each([
    ["index.html", "/"],
    ["projects/index.html", "/projects/"],
    ["a/b/index.html", "/a/b/"],
    ["404.html", "/404.html"],
    ["index.txt", "/index.txt"],
    ["_next/static/chunks/x.js", "/_next/static/chunks/x.js"],
  ])("%s -> %s", (file, url) => {
    expect(urlOf(file)).toBe(url);
  });
});

describe("serving", () => {
  it.each([
    ["/", "index.html", "text/html; charset=utf-8", "no-cache"],
    [
      "/projects/",
      "projects/index.html",
      "text/html; charset=utf-8",
      "no-cache",
    ],
    ["/index.txt", "index.txt", "text/plain; charset=utf-8", "no-cache"],
    [
      "/_next/static/chunks/app-0a1b.js",
      "_next/static/chunks/app-0a1b.js",
      "text/javascript; charset=utf-8",
      "public, max-age=31536000, immutable",
    ],
  ])("GET %s serves %s", async (url, file, type, cache) => {
    const app = await serve(fixture());
    const response = await app.inject(url);
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe(CMS_FIXTURE_FILES[file]);
    expect(response.headers["content-type"]).toBe(type);
    expect(response.headers["cache-control"]).toBe(cache);
    const head = await app.inject({ method: "HEAD", url });
    expect(head.statusCode).toBe(200);
    expect(head.body).toBe("");
    expect(head.headers["content-type"]).toBe(type);
  });

  it.each([
    "/index.html",
    "/projects",
    "/projects/index.html",
    "/nope",
    "/nope/",
    "/_next/static/chunks/missing.js",
    "/api/nope",
    "/..%2findex.html",
  ])("GET %s is the guard's 404", async (url) => {
    const app = await serve(fixture());
    const response = await app.inject(url);
    expect(response.statusCode).toBe(404);
    expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
    expect(response.body).toBe(problemBody("not_found"));
  });

  it("serves a module worker as JavaScript, with the policy of every answer (story 20.3)", async () => {
    const url = "/_next/static/media/pdf.worker.min.0a1b.mjs";
    const app = await serve(
      fixture({ ...CMS_FIXTURE_FILES, [url.slice(1)]: "export {};" }),
    );
    const response = await app.inject(url);
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe(
      "text/javascript; charset=utf-8",
    );
    expect(response.headers).toMatchObject(SECURITY_HEADERS);
  });

  it("reads the export once: later changes on disk are not served", async () => {
    const dir = fixture();
    const app = await serve(dir);
    writeFileSync(path.join(dir, "index.html"), "changed");
    writeFileSync(path.join(dir, "new.html"), "new");
    expect((await app.inject("/")).body).toBe(CMS_FIXTURE_FILES["index.html"]);
    expect((await app.inject("/new.html")).statusCode).toBe(404);
  });
});

describe("inline-script hashes (story 8.1)", () => {
  const PAGE =
    '<!doctype html><html><head><meta charSet="utf-8"/>' +
    '<script src="/_next/static/chunks/a.js" async=""></script>' +
    "<script>self.__next_f=self.__next_f||[]</script>" +
    '<script type="application/ld+json">{"a":1}</script>' +
    '<script type="application/json">{"b":2}</script>' +
    '</head><body><script>self.__next_f.push([1,"ü"])</script>' +
    "<script>self.__next_f=self.__next_f||[]</script></body></html>";

  it("finds inline scripts only: no src, no JSON data", () => {
    expect(inlineScripts(PAGE)).toEqual([
      "self.__next_f=self.__next_f||[]",
      'self.__next_f.push([1,"ü"])',
      "self.__next_f=self.__next_f||[]",
    ]);
  });

  it("hashes each script's UTF-8 text once, in document order", () => {
    const expected = (text: string) =>
      `sha256-${createHash("sha256").update(Buffer.from(text, "utf8")).digest("base64")}`;
    expect(scriptHash("x")).toBe(expected("x"));
    expect(inlineScriptHashes(PAGE)).toEqual([
      expected("self.__next_f=self.__next_f||[]"),
      expected('self.__next_f.push([1,"ü"])'),
    ]);
    expect(inlineScriptHashes("<p>no scripts</p>")).toEqual([]);
  });

  it("serves each HTML file with its own hashes in the CSP, everything else with none", async () => {
    const other = "<!doctype html><script>other()</script>";
    const app = await serve(
      fixture({
        ...CMS_FIXTURE_FILES,
        "index.html": PAGE,
        "projects/index.html": other,
      }),
    );
    const csp = async (url: string, method: "GET" | "HEAD" = "GET") =>
      (await app.inject({ method, url })).headers["content-security-policy"];
    expect(await csp("/")).toBe(
      contentSecurityPolicy(inlineScriptHashes(PAGE)),
    );
    expect(await csp("/", "HEAD")).toBe(
      contentSecurityPolicy(inlineScriptHashes(PAGE)),
    );
    expect(await csp("/projects/")).toBe(
      contentSecurityPolicy([scriptHash("other()")]),
    );
    for (const url of [
      "/index.txt",
      "/_next/static/chunks/app-0a1b.js",
      "/nope",
    ]) {
      expect(await csp(url), url).toBe(contentSecurityPolicy());
    }
    // The file itself is served unchanged.
    expect((await app.inject("/")).body).toBe(PAGE);
  });
});

describe("refusals", () => {
  const base = { "index.html": "x" };

  async function refusal(dir: string): Promise<string> {
    const error = await loadCmsExport(dir).then(
      () => new Error("expected a refusal"),
      (failure: unknown) => failure,
    );
    expect(error).toBeInstanceOf(CmsStaticError);
    return (error as Error).message;
  }

  it("a missing directory", async () => {
    expect(await refusal(path.join(fixture(), "missing"))).toBe(
      "is not a directory",
    );
  });

  it("a file instead of a directory", async () => {
    expect(await refusal(path.join(fixture(), "index.html"))).toBe(
      "is not a directory",
    );
  });

  it("no index.html", async () => {
    expect(await refusal(fixture({ "other.html": "x" }))).toBe(
      "has no index.html",
    );
  });

  it.each([
    [".env", 'unsafe file name: ".env"'],
    ["a/.hidden.js", 'unsafe file name: "a/.hidden.js"'],
    ["a b.html", 'unsafe file name: "a b.html"'],
    [":id.html", 'unsafe file name: ":id.html"'],
    ["star*.js", 'unsafe file name: "star*.js"'],
    // apps/cms/lib/build-id.ts never draws such a build id.
    [
      "_next/-vc4oLcI80xiyM15M4uRu/x.js",
      'unsafe file name: "_next/-vc4oLcI80xiyM15M4uRu"',
    ],
    ["[slug]/index.html", 'unsafe file name: "[slug]"'],
    ["ünï.html", 'unsafe file name: "ünï.html"'],
  ])("an unsafe name: %s", async (name, message) => {
    expect(await refusal(fixture({ ...base, [name]: "x" }))).toBe(message);
  });

  it.each(["data.map", "page.php", "noextension", "x.HTML"])(
    "an unknown extension: %s",
    async (name) => {
      expect(await refusal(fixture({ ...base, [name]: "x" }))).toBe(
        `unsupported file type: ${name}`,
      );
    },
  );

  it.each(["api/index.html", "api/health/index.html", "api/x.js"])(
    "a path under api/: %s",
    async (name) => {
      expect(await refusal(fixture({ ...base, [name]: "x" }))).toBe(
        `a file under api/ would shadow the API: ${name}`,
      );
    },
  );

  it("a symlink", async () => {
    const dir = fixture(base);
    symlinkSync(path.join(dir, "index.html"), path.join(dir, "link.html"));
    expect(await refusal(dir)).toBe(
      "not a regular file or directory: link.html",
    );
  });

  it("more than the size limit", async () => {
    const half = Buffer.alloc(MAX_TOTAL_BYTES / 2 + 1);
    expect(await refusal(fixture({ "index.html": half, "big.js": half }))).toBe(
      `is larger than ${MAX_TOTAL_BYTES} bytes`,
    );
  });
});
