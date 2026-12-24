// The removal probe (story 12.1): what it sends, where it may go, and what
// each answer means.
import { describe, expect, it } from "vitest";
import { createRemovalProbe, probeUrl } from "./removal-probe.js";

const ORIGIN = "https://site.example";
const PATH = "/en/work/x/__next.$d$locale.work.$d$slug.__PAGE__.txt";

function probe(answer: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const ask = createRemovalProbe({
    origin: ORIGIN,
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return answer();
    }) as unknown as typeof fetch,
  });
  return { ask, calls };
}

const answering = (status: number, location?: string) =>
  probe(
    () =>
      new Response(null, {
        status,
        headers: location === undefined ? {} : { location },
      }),
  );

describe("what it asks", () => {
  it("the path on the configured origin; past the cache with a new query each time", async () => {
    const { ask, calls } = answering(404);
    await ask(PATH, "plain", 5_000);
    await ask(PATH, "past_cache", 5_000);
    await ask(PATH, "past_cache", 5_000);
    expect(calls[0]!.url).toBe(`${ORIGIN}${PATH}`);
    for (const { url } of calls.slice(1)) {
      expect(url).toMatch(/\?removal=[0-9a-f-]{36}$/);
      expect(new URL(url).pathname).toBe(PATH);
    }
    expect(calls[1]!.url).not.toBe(calls[2]!.url);
  });

  it("anonymously, without following redirects or asking caches for anything", async () => {
    const { ask, calls } = answering(404);
    await ask(PATH, "plain", 5_000);
    const { init } = calls[0]!;
    expect(init).toMatchObject({
      method: "GET",
      redirect: "manual",
      credentials: "omit",
    });
    expect(init.cache).toBeUndefined();
    expect(Object.keys(init.headers as object).sort()).toEqual([
      "accept",
      "user-agent",
    ]);
  });

  it.each([
    "https://evil.example/en/",
    "//evil.example/en/",
    "/\\evil.example/",
    "en/work/x/",
    "/en/../api",
    "/en/?x=1",
    "/en/#x",
    "",
  ])("refuses %j: not a path of the site", (path) => {
    expect(() => probeUrl(ORIGIN, path, "plain")).toThrow();
  });
});

describe("what an answer means", () => {
  const LOGIN = "https://team.cloudflareaccess.com/cdn-cgi/access/login/x";
  it.each([
    [404, undefined, { kind: "gone" }],
    [200, undefined, { kind: "reachable" }],
    [206, undefined, { kind: "reachable" }],
    [301, "/en/", { kind: "reachable" }],
    [302, "https://cloudflareaccess.com.evil.example/", { kind: "reachable" }],
    [308, undefined, { kind: "reachable" }],
    [302, LOGIN, { kind: "doubtful", cause: "access" }],
    [401, undefined, { kind: "doubtful", cause: "access" }],
    [403, undefined, { kind: "doubtful", cause: "access" }],
    [410, undefined, { kind: "doubtful", cause: "unexpected" }],
    [429, undefined, { kind: "doubtful", cause: "unexpected" }],
    [500, undefined, { kind: "doubtful", cause: "server_error" }],
    [522, undefined, { kind: "doubtful", cause: "server_error" }],
  ])("%i (to %s)", async (status, location, expected) => {
    expect(await answering(status, location).ask(PATH, "plain", 5_000)).toEqual(
      expected,
    );
  });

  it("none in time, or a network error: no answer", async () => {
    const failing = probe(() => Promise.reject(new TypeError("network")));
    expect(await failing.ask(PATH, "plain", 5_000)).toEqual({
      kind: "doubtful",
      cause: "no_answer",
    });
    const hanging = createRemovalProbe({
      origin: ORIGIN,
      fetch: ((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener("abort", () =>
            reject(init.signal!.reason as Error),
          );
        })) as unknown as typeof fetch,
    });
    expect(await hanging(PATH, "plain", 10)).toEqual({
      kind: "doubtful",
      cause: "no_answer",
    });
  });
});
