// The media routes without a database (story 15.1; AD-16): the order of the
// checks, the upload slot over real sockets, and the refusals. The processor
// is a stand-in that a test holds, fails or lets through; storing, listing and
// serving are in media.integration.test.ts.
import { randomBytes } from "node:crypto";
import { request as httpRequest, type ClientRequest } from "node:http";
import type { AddressInfo } from "node:net";
import {
  MEDIA_DAMAGED_MESSAGE,
  MEDIA_LIMITS,
  MEDIA_TOO_LARGE_MESSAGE,
  MEDIA_TYPE_MESSAGE,
  problemDocumentSchema,
} from "@portfolio/contracts";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { createDatabase } from "#api/adapters/db/client.js";
import {
  ImageRefusedError,
  processImage,
  type ImageProcessor,
} from "#api/adapters/image-processing.js";
import { MemoryMediaStore } from "#api/testing/media-store.js";
import { TEST_AUTH_ORIGIN, TEST_CSRF_HEADERS } from "#api/testing/test-app.js";
import { buildApp } from "./app.js";
import { mediaRoutes } from "./media.js";
import { UPLOAD_RETRY_SECONDS } from "./uploads.js";

const refuse: ImageProcessor = () =>
  Promise.reject(new ImageRefusedError("damaged"));

let app: FastifyInstance | undefined;
let lines: string[] = [];

/** The routes on the real frame; the session cookie `owner` is the Owner. */
async function serve(processor: ImageProcessor = refuse): Promise<number> {
  lines = [];
  // Never reached: every upload here is refused before it is stored.
  const database = createDatabase("postgres://probe@127.0.0.1:9/probe");
  app = await buildApp({
    routes: async (scope) => {
      scope.addHook("onClose", () => database.destroy());
      await scope.register(
        mediaRoutes({
          database,
          storage: new MemoryMediaStore(),
          processImage: processor,
        }),
        { prefix: "/api" },
      );
      scope.get("/other", { config: { policy: "public" } }, async () => "ok");
    },
    exportCredentialDigest: randomBytes(32),
    ownerAuthenticated: async (request) => {
      // A slow session check that ends only once its client has left.
      if (request.headers["x-leaves-during-check"] !== undefined) {
        // Not `events.once`, which rejects on the reset that comes first.
        await new Promise((resolve) =>
          request.raw.socket.once("close", resolve),
        );
        // Later than every event of the disconnect.
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      return request.headers.cookie === "owner";
    },
    csrfOrigin: TEST_AUTH_ORIGIN,
    logStream: { write: (line) => lines.push(line) },
  });
  await app.listen({ port: 0, host: "127.0.0.1" });
  return (app.server.address() as AddressInfo).port;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const OWNER = { ...TEST_CSRF_HEADERS, cookie: "owner" };

interface Answer {
  readonly status: number;
  readonly headers: Record<string, unknown>;
  readonly body: string;
}

/** Opens an upload; the test writes or ends its body, or destroys it. */
function open(port: number, headers: Record<string, string> = OWNER) {
  const request: ClientRequest = httpRequest({
    port,
    host: "127.0.0.1",
    method: "POST",
    path: "/api/media",
    headers,
    agent: false,
  });
  const answer = new Promise<Answer>((resolve, reject) => {
    request.on("error", reject);
    request.on("response", (response) => {
      let body = "";
      response.on("data", (chunk) => (body += String(chunk)));
      response.on("end", () =>
        resolve({
          status: response.statusCode ?? 0,
          headers: response.headers,
          body,
        }),
      );
    });
  });
  answer.catch(() => undefined);
  request.flushHeaders();
  return { request, answer };
}

const send = (port: number, body: Buffer, headers?: Record<string, string>) => {
  const { request, answer } = open(port, headers);
  request.end(body);
  return answer;
};

const problem = (answer: Answer) =>
  problemDocumentSchema.parse(JSON.parse(answer.body));

/** A processor the test finishes itself. */
function held() {
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<never>();
  finish.promise.catch(() => undefined);
  let running = 0;
  const processor: ImageProcessor = async () => {
    running += 1;
    started.resolve();
    try {
      return await finish.promise;
    } finally {
      running -= 1;
    }
  };
  return {
    processor,
    started: started.promise,
    finish: () => finish.reject(new ImageRefusedError("damaged")),
    running: () => running,
  };
}

/** Polls until the slot takes an upload again. */
async function untilFree(port: number): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if ((await send(port, Buffer.from("x"))).status !== 429) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("the slot was never freed");
}

describe("a refused request's body is never read", () => {
  // Only the headers are sent, with a body announced: an answer proves that
  // the server did not wait for it.
  const announced = (headers: Record<string, string>, bytes = 1_000_000) => ({
    ...headers,
    "content-length": String(bytes),
  });

  it.each([
    ["without the CSRF headers", { cookie: "owner" }, 403],
    ["signed out", { ...TEST_CSRF_HEADERS }, 401],
  ])("%s", async (_name, headers, status) => {
    const port = await serve();
    const { request, answer } = open(port, announced(headers));
    const refused = await answer;
    expect(refused.status).toBe(status);
    expect(refused.headers["cache-control"]).toBe("private, no-store");
    request.destroy();
  });

  it("while another upload runs: 429 with a retry time, at once", async () => {
    const hold = held();
    const port = await serve(hold.processor);
    const first = send(port, Buffer.from("x"));
    await hold.started;
    const { request, answer } = open(port, announced(OWNER));
    const refused = await answer;
    expect(problem(refused).code).toBe("rate_limited");
    expect(refused.headers["retry-after"]).toBe(String(UPLOAD_RETRY_SECONDS));
    expect(refused.headers["cache-control"]).toBe("private, no-store");
    request.destroy();
    // Everything else still answers.
    const other = await fetch(`http://127.0.0.1:${port}/other`);
    expect(await other.text()).toBe("ok");
    expect(hold.running()).toBe(1);
    hold.finish();
    expect((await first).status).toBe(422);
    await untilFree(port);
  });

  it("declared over the limit: 413 naming both limits", async () => {
    const port = await serve();
    const { request, answer } = open(
      port,
      announced(OWNER, MEDIA_LIMITS.maxBytes + 1),
    );
    expect(problem(await answer)).toMatchObject({
      code: "payload_too_large",
      detail: MEDIA_TOO_LARGE_MESSAGE,
    });
    request.destroy();
    await untilFree(port);
  });
});

describe("the body", () => {
  it("is counted while it is read, whatever was declared", async () => {
    let seen = 0;
    const port = await serve((file) => {
      seen = file.length;
      return refuse(file);
    });
    // Chunked: no declared size. Kept alive, so the early answer does not
    // close the connection under the chunks still being written.
    const { request, answer } = open(port, {
      ...OWNER,
      connection: "keep-alive",
    });
    const chunk = Buffer.alloc(1_024 * 1_024);
    for (let sent = 0; sent <= MEDIA_LIMITS.maxBytes; sent += chunk.length) {
      request.write(chunk);
    }
    // Refused before the body ended.
    expect(problem(await answer).code).toBe("payload_too_large");
    request.destroy();
    expect(seen).toBe(0);
    await untilFree(port);

    expect((await send(port, Buffer.alloc(MEDIA_LIMITS.maxBytes))).status).toBe(
      422,
    );
    expect(seen).toBe(MEDIA_LIMITS.maxBytes);
  });

  it("reaches the processor whatever type it claims", async () => {
    const files: string[] = [];
    const port = await serve((file) => {
      files.push(file.toString());
      return refuse(file);
    });
    for (const type of ["application/json", "text/plain", "image/heic", ""]) {
      const answer = await send(port, Buffer.from(`{"a":1} ${type}`), {
        ...OWNER,
        ...(type === "" ? {} : { "content-type": type }),
      });
      expect(answer.status).toBe(422);
    }
    expect(files).toHaveLength(4);
  });

  it("may be missing altogether: an empty file like any other", async () => {
    const port = await serve(processImage);
    const types: Record<string, string>[] = [
      {},
      { "content-type": "image/png" },
    ];
    for (const headers of types) {
      const answer = await send(port, Buffer.alloc(0), {
        ...OWNER,
        ...headers,
        "content-length": "0",
      });
      expect(problem(answer)).toMatchObject({
        code: "unsupported_media_type",
        detail: MEDIA_TYPE_MESSAGE,
      });
    }
  });

  it("is refused by the real checks, in words", async () => {
    const port = await serve(processImage);
    expect(
      problem(await send(port, Buffer.from("GIF89a, or so"))),
    ).toMatchObject({
      code: "unsupported_media_type",
      detail: MEDIA_TYPE_MESSAGE,
    });
    const damaged = Buffer.from("ffd8ffe000104a464946000101", "hex");
    expect(problem(await send(port, damaged))).toMatchObject({
      code: "validation_failed",
      detail: MEDIA_DAMAGED_MESSAGE,
    });
  });
});

describe("the slot is free again", () => {
  it("after an error nobody expected, which stays a 500", async () => {
    const port = await serve(() => Promise.reject(new Error("planted text")));
    const answer = await send(port, Buffer.from("x"));
    expect(problem(answer).code).toBe("internal_error");
    expect(answer.body).not.toContain("planted");
    expect((await send(port, Buffer.from("x"))).status).toBe(500);
  });

  it("after the client leaves in the middle of the body", async () => {
    const port = await serve();
    const { request, answer } = open(port, {
      ...OWNER,
      "content-length": "1000",
    });
    request.write("some");
    await new Promise((resolve) => setTimeout(resolve, 50));
    // It holds the slot while its body arrives.
    expect((await send(port, Buffer.from("x"))).status).toBe(429);
    request.destroy();
    await expect(answer).rejects.toThrow();
    await untilFree(port);
  });

  it("after the client leaves during the processing, once that has ended", async () => {
    const hold = held();
    const port = await serve(hold.processor);
    const { request } = open(port);
    request.end("x");
    await hold.started;
    request.destroy();
    await new Promise((resolve) => setTimeout(resolve, 50));
    // The client is gone; the work is not, and its memory is still in use.
    expect(hold.running()).toBe(1);
    expect((await send(port, Buffer.from("x"))).status).toBe(429);
    hold.finish();
    await untilFree(port);
  });

  it.each<[string, (request: ClientRequest) => void]>([
    ["only its headers", () => undefined],
    ["a part of its body", (request) => request.write("some")],
    ["its whole body", (request) => request.write("x".repeat(1_000))],
  ])(
    "after the client leaves during the Owner check, having sent %s",
    async (_name, write) => {
      const port = await serve();
      const { request, answer } = open(port, {
        ...OWNER,
        "content-length": "1000",
        "x-leaves-during-check": "1",
      });
      write(request);
      await new Promise((resolve) => setTimeout(resolve, 50));
      request.destroy();
      await expect(answer).rejects.toThrow();
      // The check has ended by then, and the request with it.
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect((await send(port, Buffer.from("x"))).status).toBe(422);
    },
  );

  it("after a request the frame refuses before the handler runs", async () => {
    const port = await serve();
    const answer = await send(port, Buffer.from("x"), {
      ...OWNER,
      "content-type": "not a media type",
    });
    expect(answer.status).toBeGreaterThanOrEqual(400);
    await untilFree(port);
  });
});

it("logs neither the file's name nor its bytes", async () => {
  const port = await serve();
  await send(port, Buffer.from("planted-bytes"), {
    ...OWNER,
    "x-file-name": "planted-name.png",
  });
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.join("")).not.toContain("planted");
});
