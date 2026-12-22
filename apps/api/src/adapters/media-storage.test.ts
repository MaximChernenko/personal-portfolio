// The Cloud Storage adapter (story 15.1; AD-16): the exact requests, the
// token's reuse, every failure as a closed cause, and nothing secret in one.
import { buffer } from "node:stream/consumers";
import { describe, expect, it } from "vitest";
import {
  createMediaStorage,
  MediaStorageError,
  METADATA_TOKEN_URL,
} from "./media-storage.js";

const TOKEN = "ya29.sentinel-token";
const BODY_SENTINEL = "upstream-body-sentinel";
const KEY = "variants/an-id-a-hash/320.webp";
const ENCODED = "variants%2Fan-id-a-hash%2F320.webp";

interface Call {
  readonly url: string;
  readonly init: RequestInit;
}

function stub(
  answer: (call: Call) => Response | Promise<Response>,
  tokenAnswer: () => Response = () =>
    Response.json({ access_token: TOKEN, expires_in: 3600 }),
) {
  const calls: Call[] = [];
  let tokens = 0;
  const fetchImpl: typeof fetch = async (input, init = {}) => {
    const call = { url: String(input), init };
    if (call.url === METADATA_TOKEN_URL) {
      tokens += 1;
      expect(new Headers(init.headers).get("metadata-flavor")).toBe("Google");
      return tokenAnswer();
    }
    calls.push(call);
    return answer(call);
  };
  return {
    storage: createMediaStorage({
      bucket: "synthetic-media",
      fetch: fetchImpl,
    }),
    calls,
    tokens: () => tokens,
  };
}

const failure = async (work: Promise<unknown>) => {
  const error = await work.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(MediaStorageError);
  const text = `${JSON.stringify(error)} ${String((error as Error).stack)}`;
  for (const secret of [TOKEN, BODY_SENTINEL, KEY]) {
    expect(text).not.toContain(secret);
  }
  return error as MediaStorageError;
};

describe("requests", () => {
  it("writes, reads and deletes one object by its key", async () => {
    const { storage, calls, tokens } = stub(({ init }) =>
      init.method === "GET"
        ? new Response("bytes", { headers: { "content-length": "5" } })
        : init.method === "DELETE"
          ? new Response(null, { status: 204 })
          : Response.json({}),
    );
    await storage.put(KEY, Buffer.from("bytes"));
    const read = await storage.get(KEY);
    expect(read?.size).toBe(5);
    expect((await buffer(read!.body)).toString()).toBe("bytes");
    await storage.delete(KEY);

    const base = "https://storage.googleapis.com";
    expect(calls.map(({ url, init }) => `${init.method} ${url}`)).toEqual([
      `POST ${base}/upload/storage/v1/b/synthetic-media/o?uploadType=media&name=${ENCODED}`,
      `GET ${base}/storage/v1/b/synthetic-media/o/${ENCODED}?alt=media`,
      `DELETE ${base}/storage/v1/b/synthetic-media/o/${ENCODED}`,
    ]);
    for (const { init } of calls) {
      expect(new Headers(init.headers).get("authorization")).toBe(
        `Bearer ${TOKEN}`,
      );
      expect(init.redirect).toBe("manual");
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
    expect(new Headers(calls[0]!.init.headers).get("content-type")).toBe(
      "image/webp",
    );
    // One token for all three.
    expect(tokens()).toBe(1);
  });

  it("asks for one token for calls made at once, and again near its end", async () => {
    const ok = () => new Response(null, { status: 204 });
    const once = stub(ok);
    await Promise.all(["a", "b", "c"].map((key) => once.storage.delete(key)));
    expect(once.tokens()).toBe(1);

    const short = stub(ok, () =>
      Response.json({ access_token: TOKEN, expires_in: 59 }),
    );
    await short.storage.delete("a");
    await short.storage.delete("a");
    expect(short.tokens()).toBe(2);
  });

  it("recovers from a failed token request", async () => {
    let answers = 0;
    const { storage } = stub(
      () => new Response(null, { status: 204 }),
      () => {
        answers += 1;
        return answers === 1
          ? new Response(BODY_SENTINEL, { status: 500 })
          : Response.json({ access_token: TOKEN, expires_in: 3600 });
      },
    );
    expect((await failure(storage.delete(KEY))).code).toBe(
      "media_storage_server_error_500",
    );
    await storage.delete(KEY);
  });
});

describe("answers", () => {
  it("a missing object reads as none and is already deleted", async () => {
    const { storage } = stub(
      () => new Response(BODY_SENTINEL, { status: 404 }),
    );
    expect(await storage.get(KEY)).toBeUndefined();
    await expect(storage.delete(KEY)).resolves.toBeUndefined();
    // A write answered 404 means the bucket is not there.
    expect((await failure(storage.put(KEY, Buffer.from("x")))).status).toBe(
      404,
    );
  });

  it.each([
    [403, "refused"],
    [429, "refused"],
    [302, "refused"],
    [503, "server_error"],
  ])("%i fails every call as %s", async (status, reason) => {
    const { storage } = stub(() => new Response(BODY_SENTINEL, { status }));
    for (const work of [
      () => storage.put(KEY, Buffer.from("x")),
      () => storage.get(KEY),
      () => storage.delete(KEY),
    ]) {
      expect(await failure(work())).toMatchObject({ reason, status });
    }
  });

  it("a thrown fetch is a timeout or a network failure", async () => {
    const throwing = (error: Error) =>
      stub(() => {
        throw error;
      }).storage;
    const timeout = Object.assign(new Error(TOKEN), { name: "TimeoutError" });
    expect((await failure(throwing(timeout).get(KEY))).reason).toBe("timeout");
    expect(
      (await failure(throwing(new TypeError(TOKEN)).get(KEY))).reason,
    ).toBe("network");
  });

  it("a token answer without a token is invalid", async () => {
    const { storage, calls } = stub(
      () => Response.json({}),
      () => Response.json({ error: BODY_SENTINEL }),
    );
    expect((await failure(storage.get(KEY))).reason).toBe("invalid_body");
    expect(calls).toEqual([]);
  });
});
