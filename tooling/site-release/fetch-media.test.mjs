import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchMedia, isWholeWebp, PARALLEL } from "./fetch-media.mjs";

const CREDENTIAL = "c".repeat(64);
const SHA = "a".repeat(64);

/** The smallest thing the check accepts: a RIFF header and its payload. */
function webp(payload = "synthetic!") {
  const body = Buffer.from(`WEBP${payload}`, "latin1");
  const head = Buffer.alloc(8);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

const file = (n) => ({
  assetId: `0b9f3a52-6c1d-4f7e-9a34-${String(n).padStart(12, "0")}`,
  width: 320,
  path: `/media/${SHA.slice(0, 62)}${String(n).padStart(2, "0")}/320.webp`,
});

let tmp;
let dest;
let server;
let requests;
/** Answers one request; `n` counts the requests for that address. */
let answer;

beforeEach(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fetch-media-"));
  dest = path.join(tmp, "media");
  requests = [];
  answer = (_req, res) => send(res, webp());
  server = http.createServer((req, res) => {
    requests.push({ url: req.url, authorization: req.headers.authorization });
    answer(req, res, requests.filter(({ url }) => url === req.url).length);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmp, { recursive: true, force: true });
});

function send(res, body, type = "image/webp") {
  res.writeHead(200, { "content-type": type, "content-length": body.length });
  res.end(body);
}

const run = (files, options = {}) =>
  fetchMedia({
    files,
    url: `http://127.0.0.1:${server.address().port}/api/export`,
    credential: CREDENTIAL,
    dest,
    retryDelayMs: 1,
    ...options,
  });

/** Rejects with this message, after this many requests, leaving no folder. */
async function expectFailure(promise, message, count) {
  await expect(promise).rejects.toThrow(message);
  expect(requests).toHaveLength(count);
  expect(fs.existsSync(dest)).toBe(false);
}

it("downloads exactly the listed files, with the credential, a few at a time", async () => {
  const files = Array.from({ length: 10 }, (_, n) => file(n));
  let open = 0;
  let most = 0;
  answer = (_req, res) => {
    open += 1;
    most = Math.max(most, open);
    setTimeout(() => {
      open -= 1;
      send(res, webp());
    }, 10);
  };
  expect(await run(files)).toEqual({
    count: 10,
    bytes: 10 * webp().length,
    cvBytes: 0,
  });
  expect(most).toBe(PARALLEL);
  expect(requests.map(({ url }) => url).sort()).toEqual(
    files.map(({ assetId }) => `/api/export/media/${assetId}/320`),
  );
  expect(
    requests.every((r) => r.authorization === `Bearer ${CREDENTIAL}`),
  ).toBe(true);
  expect(
    fs
      .readdirSync(dest, { recursive: true })
      .filter((name) => name.endsWith(".webp"))
      .map((name) => `/media/${name}`)
      .sort(),
  ).toEqual(files.map((each) => each.path));
});

it("an export without images leaves an empty folder and asks for nothing", async () => {
  expect(await run([])).toEqual({ count: 0, bytes: 0, cvBytes: 0 });
  expect(fs.readdirSync(dest)).toEqual([]);
  expect(requests).toEqual([]);
});

describe("the CV (story 20.3)", () => {
  const pdf = Buffer.from("%PDF-1.4 synthetic %%EOF");
  const cv = createHash("sha256").update(pdf).digest("hex");
  const serve = (body, type = "application/pdf") => {
    answer = (req, res) =>
      req.url.startsWith("/api/export/cv/")
        ? send(res, body, type)
        : send(res, webp());
  };

  it("is downloaded by its hash, beside the images", async () => {
    serve(pdf);
    expect(await run([file(1)], { cv })).toEqual({
      count: 1,
      bytes: webp().length,
      cvBytes: pdf.length,
    });
    expect(requests.map(({ url }) => url)).toContain(`/api/export/cv/${cv}`);
    expect(fs.readFileSync(path.join(dest, "cv.pdf")).equals(pdf)).toBe(true);
  });

  it("without the published bytes ends the build", async () => {
    serve(Buffer.from("%PDF-1.4 another %%EOF"));
    await expectFailure(run([], { cv }), "the CV arrived damaged", 3);
    requests = [];
    serve(pdf, "text/html");
    await expectFailure(run([], { cv }), "the CV arrived damaged", 3);
  });

  it("that a newer Publish replaced ends the build at once", async () => {
    answer = (_req, res) => res.writeHead(404).end();
    await expectFailure(
      run([], { cv }),
      "the CV answered 404: it is no longer in the published content",
      1,
    );
  });
});

describe("a refusal ends the build at once", () => {
  it.each([401, 403, 404, 429])("%i", async (status) => {
    answer = (_req, res) => res.writeHead(status).end("SECRET-UPSTREAM-TEXT");
    const failed = run([file(1)]);
    await expectFailure(failed, `an image answered ${status}`, 1);
    await expect(failed).rejects.not.toThrow(/SECRET/);
  });

  it("a redirect is not followed", async () => {
    answer = (_req, res) =>
      res.writeHead(302, { location: "/api/export/elsewhere" }).end();
    await expectFailure(run([file(1)]), "an image answered 302", 1);
  });

  it("and stops the downloads that have not started", async () => {
    answer = (_req, res) => res.writeHead(404).end();
    const files = Array.from({ length: 40 }, (_, n) => file(n));
    await expect(run(files)).rejects.toThrow("404");
    expect(requests.length).toBeLessThanOrEqual(PARALLEL * 2);
    expect(fs.existsSync(dest)).toBe(false);
  });

  it("a file over the host's limit", async () => {
    answer = (_req, res) => send(res, webp("x".repeat(100)));
    await expectFailure(run([file(1)], { maxBytes: 64 }), "larger than 64", 1);
  });
});

describe("a passing failure is tried three times", () => {
  const cut = (_req, res) => {
    res.writeHead(200, {
      "content-type": "image/webp",
      "content-length": webp().length,
    });
    res.write(webp().subarray(0, 14));
    setTimeout(() => res.destroy(), 5);
  };
  it.each([
    ["a 502", (_req, res) => res.writeHead(502).end(), "answered 502"],
    [
      "a dropped connection",
      (req) => req.socket.destroy(),
      "not be downloaded",
    ],
    ["a cut-off body", cut, "not be downloaded"],
    [
      "a body shorter than its RIFF size",
      (_req, res) => send(res, webp().subarray(0, 14)),
      "damaged",
    ],
    [
      "a body that is no WebP",
      (_req, res) => send(res, Buffer.from("<!doctype html><title>x</title>")),
      "damaged",
    ],
    [
      "another content type",
      (_req, res) => send(res, webp(), "text/html"),
      "damaged",
    ],
  ])("%s", async (_name, bad, message) => {
    answer = bad;
    await expectFailure(run([file(1)]), message, 3);

    requests = [];
    answer = (req, res, n) => (n < 3 ? bad(req, res) : send(res, webp()));
    expect(await run([file(1)])).toEqual({
      count: 1,
      bytes: webp().length,
      cvBytes: 0,
    });
  });

  it("an answer that never comes", async () => {
    answer = () => undefined;
    await expectFailure(run([file(1)], { timeoutMs: 30 }), "downloaded", 3);
  });
});

describe("before any request", () => {
  it("refuses a folder with files and leaves them", async () => {
    fs.mkdirSync(dest);
    fs.writeFileSync(path.join(dest, "old.webp"), "x");
    await expect(run([file(1)])).rejects.toThrow("not empty");
    expect(fs.readdirSync(dest)).toEqual(["old.webp"]);
    expect(requests).toEqual([]);
  });

  it.each([undefined, "", "C".repeat(64), "short"])(
    "refuses the credential %s without printing it",
    async (credential) => {
      await expect(run([file(1)], { credential })).rejects.toThrow(
        /^SITE_EXPORT_CREDENTIAL is not set/,
      );
      expect(requests).toEqual([]);
    },
  );

  it.each([
    "http://api.example.test/api/export",
    "https://api.example.test/api/export?x=1",
    "https://api.example.test/",
    "nonsense",
  ])("refuses the URL %s", async (url) => {
    await expect(run([file(1)], { url })).rejects.toThrow("--url must be");
  });
});

it("a whole WebP file's RIFF size is its length", () => {
  expect(isWholeWebp(webp())).toBe(true);
  expect(isWholeWebp(webp().subarray(0, 14))).toBe(false);
  expect(isWholeWebp(Buffer.concat([webp(), Buffer.from("x")]))).toBe(false);
  expect(isWholeWebp(Buffer.alloc(4))).toBe(false);
});
