// Downloads the images and the CV of one export for deploy-site (stories 15.2
// and 20.3; AD-16, AD-24): exactly the WebP variants its pages place
// (`exportMediaFiles`), each from the API's `GET /api/export/media/:id/:width`,
// and the Profile's CV, if it has one, from `GET /api/export/cv/:sha256`, with
// the export credential, into an empty folder: `<sha256>/<width>.webp`, as the
// site serves them, and `cv.pdf`.
//
//   SITE_EXPORT_CREDENTIAL=… node tooling/site-release/fetch-media.mjs \
//     --export <export.json> --url https://<api origin>/api/export --dest <dir>
//
// The API decides again at each download whether the live set still places the
// image or names the CV. Every failure ends the build: a refusal (401, 404, any
// other answer that is not a 5xx) at once, a network error, a 5xx or a damaged
// file after three tries. For the CV, damaged is any byte that its hash in the
// export does not cover. No file is ever skipped, and a failed run leaves no
// folder.
//
// CI logs are public (AD-22): it prints counts, sizes and closed messages,
// never an asset id, a hash, a path or an upstream text.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { CV_PATH, exportMediaFiles, exportSchema } from "@portfolio/contracts";

/** Downloads at once. */
export const PARALLEL = 4;
/** Tries per file, for the failures a repeat can cure. */
export const TRIES = 3;
/** One try, its body included. */
export const TIMEOUT_MS = 30_000;
/** Cloudflare Pages' limit per file. */
export const MAX_BYTES = 25 * 1_024 * 1_024;
const RETRY_DELAY_MS = 1_000;

/** A failure whose message is safe to print. */
export class FetchMediaError extends Error {
  constructor(message, { retry = false } = {}) {
    super(message);
    this.name = "FetchMediaError";
    this.retry = retry;
  }
}

/** Whether these bytes are one whole WebP file: the RIFF size is its length. */
export function isWholeWebp(bytes) {
  return (
    bytes.length >= 12 &&
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.toString("latin1", 8, 12) === "WEBP" &&
    bytes.readUInt32LE(4) + 8 === bytes.length
  );
}

/** What a downloaded file is: its name in a message, its type and its check. */
const IMAGE = { what: "an image", type: "image/webp", isWhole: isWholeWebp };
const cvKind = (sha256) => ({
  what: "the CV",
  type: "application/pdf",
  isWhole: (bytes) =>
    createHash("sha256").update(bytes).digest("hex") === sha256,
});

/** The export route's URL: https, or http on a loopback host (tests). */
function checkedUrl(value) {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  const loopback = url?.hostname === "127.0.0.1";
  if (
    url === undefined ||
    !(url.protocol === "https:" || (url.protocol === "http:" && loopback)) ||
    !url.pathname.endsWith("/api/export") ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new FetchMediaError("--url must be https://<api origin>/api/export");
  }
  return url.href;
}

async function readBody(response, maxBytes, what) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new FetchMediaError(
        `${what} is larger than ${maxBytes} bytes, the host's limit per file`,
      );
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

/** One try. Throws `FetchMediaError`, or the caller's abort. */
async function download(
  url,
  credential,
  { what, type, isWhole },
  { signal, timeoutMs, maxBytes },
) {
  let response;
  let bytes;
  try {
    response = await fetch(url, {
      headers: { authorization: `Bearer ${credential}` },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      throw new FetchMediaError(
        response.status === 404
          ? `${what} answered 404: it is no longer in the published content`
          : `${what} answered ${response.status}`,
        { retry: response.status >= 500 },
      );
    }
    bytes = await readBody(response, maxBytes, what);
  } catch (error) {
    if (error instanceof FetchMediaError || signal.aborted) throw error;
    // Network errors, a cut-off body and the timeout, without their text.
    throw new FetchMediaError(`${what} could not be downloaded`, {
      retry: true,
    });
  }
  const received = response.headers.get("content-type")?.split(";")[0].trim();
  if (received !== type || !isWhole(bytes)) {
    throw new FetchMediaError(`${what} arrived damaged`, { retry: true });
  }
  return bytes;
}

/** Resolves after `ms`, or as soon as `signal` aborts. */
const pause = (ms, signal) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });

/**
 * Downloads `files` (`exportMediaFiles`), and the CV with the hash `cv`, into
 * `dest`, which must be empty or not exist. Resolves to the images' count and
 * bytes and the CV's bytes, 0 without one; the first failure stops the other
 * downloads, removes `dest` and rejects.
 */
export async function fetchMedia({
  files,
  cv,
  url,
  credential,
  dest,
  tries = TRIES,
  timeoutMs = TIMEOUT_MS,
  maxBytes = MAX_BYTES,
  retryDelayMs = RETRY_DELAY_MS,
}) {
  const base = checkedUrl(url);
  if (!/^[0-9a-f]{64}$/.test(credential ?? "")) {
    throw new FetchMediaError(
      "SITE_EXPORT_CREDENTIAL is not set or is not 64 lowercase hex characters",
    );
  }
  if (fs.existsSync(dest) && fs.readdirSync(dest).length > 0) {
    throw new FetchMediaError("the download folder is not empty");
  }
  fs.mkdirSync(dest, { recursive: true });

  const stop = new AbortController();
  const images = files.map(({ assetId, width, path: publicPath }) => ({
    kind: IMAGE,
    address: `${base}/media/${encodeURIComponent(assetId)}/${width}`,
    target: path.posix.relative("/media", publicPath),
  }));
  const document = cv && {
    kind: cvKind(cv),
    address: `${base}/cv/${cv}`,
    target: path.posix.relative("/", CV_PATH),
  };
  const queue = document ? [...images, document] : images.slice();
  let bytes = 0;
  let cvBytes = 0;

  async function fetchFile({ kind, address, target }) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        const body = await download(address, credential, kind, {
          signal: stop.signal,
          timeoutMs,
          maxBytes,
        });
        const file = path.join(dest, target);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, body);
        if (kind === IMAGE) bytes += body.length;
        else cvBytes = body.length;
        return;
      } catch (error) {
        if (stop.signal.aborted || !error.retry || attempt >= tries) {
          throw error;
        }
        await pause(retryDelayMs * attempt, stop.signal);
      }
    }
  }

  async function worker() {
    for (let file = queue.shift(); file; file = queue.shift()) {
      if (stop.signal.aborted) return;
      await fetchFile(file);
    }
  }

  let failure;
  await Promise.all(
    Array.from({ length: PARALLEL }, () =>
      worker().catch((error) => {
        // The first one is the reason; the others were stopped by it.
        failure ??= error;
        stop.abort();
      }),
    ),
  );
  if (failure !== undefined) {
    fs.rmSync(dest, { recursive: true, force: true });
    throw failure;
  }
  return { count: files.length, bytes, cvBytes };
}

async function main() {
  const { values } = parseArgs({
    options: {
      export: { type: "string" },
      url: { type: "string" },
      dest: { type: "string" },
    },
  });
  for (const name of ["export", "url", "dest"]) {
    if (!values[name]) throw new FetchMediaError(`--${name} is required`);
  }
  let data;
  try {
    data = JSON.parse(fs.readFileSync(values.export, "utf8"));
  } catch {
    // JSON.parse quotes the text around the error: never print it.
    throw new FetchMediaError("the export cannot be read as JSON");
  }
  const parsed = exportSchema.safeParse(data);
  if (!parsed.success) {
    throw new FetchMediaError("the export does not match its schema");
  }
  const { count, bytes, cvBytes } = await fetchMedia({
    files: exportMediaFiles(parsed.data),
    cv: parsed.data.profile.cv?.sha256,
    url: values.url,
    credential: process.env.SITE_EXPORT_CREDENTIAL,
    dest: path.resolve(values.dest),
  });
  console.log(
    `images: ${count} files, ${(bytes / 1_048_576).toFixed(2)} MiB downloaded`,
  );
  console.log(
    cvBytes === 0
      ? "CV: none published"
      : `CV: ${(cvBytes / 1_024).toFixed(0)} KiB downloaded`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(
      `images: ${error instanceof FetchMediaError ? error.message : "failed (details withheld)"}`,
    );
    process.exit(1);
  });
}
