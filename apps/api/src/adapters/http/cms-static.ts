// The static CMS export, served by the API on its own origin (story 4.1;
// AD-1, AD-13, AD-20). The export is read into memory once, at startup, and
// each file becomes one explicit `public` GET route (with its generated HEAD
// twin), so the AD-15 guard still answers every other path with its 404 and
// nothing is resolved from the file system per request.
//
// URLs follow the export's trailing-slash form: `index.html` is served at
// `/`, `<dir>/index.html` at `/<dir>/`, any other file at its own path.
// Loading refuses, naming the file: a name outside a conservative character
// set, a dotfile, a symlink or any other non-regular entry, an extension
// outside the closed content-type map, anything under `api/` (the API's own
// prefix), a missing root `index.html`, and more than MAX_TOTAL_BYTES in all.
//
// Story 8.1: each HTML file's inline scripts are hashed at load (SHA-256, as
// tooling/site-release/csp.mjs does for the public site) and its route
// declares them as `config.scriptHashes`; security-headers.ts puts them in
// that response's CSP. Nothing else is rewritten in the file.
import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyPluginAsync } from "fastify";

/** Upper bound of the whole export held in memory. */
export const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

/** The only extensions served, with their content types. */
export const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  // Next.js RSC payloads of a static export.
  ".txt": "text/plain; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  // pdf.js's worker, a file of its own (story 20.3).
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

/** Content-hashed build output, never changed in place. */
const IMMUTABLE_PREFIX = "/_next/static/";
const IMMUTABLE = "public, max-age=31536000, immutable";
const REVALIDATE = "no-cache";

// One path segment: letters, digits, `_`, `.` and `-`, not starting with a
// dot. Excludes `:` and `*`, which the router would read as parameters.
const SAFE_SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;

/** Startup failure for an unusable export. Names a file, never its content. */
export class CmsStaticError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CmsStaticError";
  }
}

export interface CmsFile {
  /** The URL the file is served at. */
  readonly url: string;
  readonly body: Buffer;
  readonly contentType: string;
  readonly cacheControl: string;
  /**
   * The CSP hash sources of the file's inline scripts, in document order
   * without duplicates; empty for anything but HTML.
   */
  readonly scriptHashes: readonly string[];
}

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;

/**
 * The text of every inline script a CSP must allow in `html`: no `src`, not
 * JSON data. Ported from tooling/site-release/csp.mjs (`inlineScripts`).
 */
export function inlineScripts(html: string): string[] {
  const scripts: string[] = [];
  for (const [, attributes, text] of html.matchAll(SCRIPT)) {
    if (/\bsrc=/.test(attributes)) continue;
    if (/\btype="application\/(ld\+)?json"/.test(attributes)) continue;
    scripts.push(text);
  }
  return scripts;
}

/** The `sha256-…` CSP source of a script's text (UTF-8). */
export function scriptHash(text: string): string {
  return `sha256-${createHash("sha256").update(text, "utf8").digest("base64")}`;
}

/** The distinct hash sources of `html`'s inline scripts, in order. */
export function inlineScriptHashes(html: string): string[] {
  return [...new Set(inlineScripts(html).map(scriptHash))];
}

/** The URL a file at `relative` (POSIX separators) is served at. */
export function urlOf(relative: string): string {
  if (relative === "index.html") return "/";
  if (relative.endsWith("/index.html")) {
    return `/${relative.slice(0, -"index.html".length)}`;
  }
  return `/${relative}`;
}

/** Every regular file under `root`, as POSIX paths relative to it. */
async function listFiles(root: string, relative = ""): Promise<string[]> {
  const entries = await readdir(path.join(root, relative), {
    withFileTypes: true,
  });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const name = relative === "" ? entry.name : `${relative}/${entry.name}`;
    if (!SAFE_SEGMENT.test(entry.name)) {
      throw new CmsStaticError(`unsafe file name: ${JSON.stringify(name)}`);
    }
    if (entry.isDirectory()) {
      files.push(...(await listFiles(root, name)));
    } else if (entry.isFile()) {
      files.push(name);
    } else {
      throw new CmsStaticError(`not a regular file or directory: ${name}`);
    }
  }
  return files;
}

/**
 * Reads the export at `dir` into memory. Throws a `CmsStaticError` naming the
 * problem (and the file, where there is one) when it cannot be served.
 */
export async function loadCmsExport(dir: string): Promise<readonly CmsFile[]> {
  const root = path.resolve(dir);
  const stat = await lstat(root).catch(() => undefined);
  if (stat === undefined || !stat.isDirectory()) {
    throw new CmsStaticError("is not a directory");
  }
  const names = await listFiles(root);
  if (!names.includes("index.html")) {
    throw new CmsStaticError("has no index.html");
  }
  let total = 0;
  const files: CmsFile[] = [];
  for (const name of names) {
    if (name === "api" || name.startsWith("api/")) {
      throw new CmsStaticError(
        `a file under api/ would shadow the API: ${name}`,
      );
    }
    const contentType = CONTENT_TYPES[path.posix.extname(name)];
    if (contentType === undefined) {
      throw new CmsStaticError(`unsupported file type: ${name}`);
    }
    const body = await readFile(path.join(root, name));
    total += body.length;
    if (total > MAX_TOTAL_BYTES) {
      throw new CmsStaticError(`is larger than ${MAX_TOTAL_BYTES} bytes`);
    }
    const url = urlOf(name);
    files.push({
      url,
      body,
      contentType,
      cacheControl: url.startsWith(IMMUTABLE_PREFIX) ? IMMUTABLE : REVALIDATE,
      scriptHashes:
        path.posix.extname(name) === ".html"
          ? inlineScriptHashes(body.toString("utf8"))
          : [],
    });
  }
  return files;
}

/**
 * One public GET route (and its HEAD twin) per loaded file, declaring the
 * file's inline-script hashes for its CSP.
 */
export function cmsStaticRoutes(files: readonly CmsFile[]): FastifyPluginAsync {
  return async (app) => {
    for (const file of files) {
      const config = {
        policy: "public",
        scriptHashes: file.scriptHashes,
      } as const;
      app.get(file.url, { config }, (_request, reply) =>
        reply
          .header("cache-control", file.cacheControl)
          .type(file.contentType)
          .send(file.body),
      );
    }
  };
}
