// The served version.json read (story 9.12; Owner D1): cache bypass, the
// Access headers when configured, and `unreadable` for anything else.
import { describe, expect, it } from "vitest";
import { createSiteVersion } from "./site-version.js";

const ACCESS = {
  clientId: "client-id-sentinel-0123456789.access",
  clientSecret: "client-secret-sentinel-0123456789abcdef",
};
const COMMIT = "a".repeat(40);

interface Call {
  readonly url: string;
  readonly init: RequestInit;
}

function stub(
  answer: (call: Call) => Response | Promise<Response>,
  access: typeof ACCESS | null = ACCESS,
) {
  const calls: Call[] = [];
  const site = createSiteVersion({
    origin: "https://site.example",
    access: access ?? undefined,
    fetch: async (input, init = {}) => {
      const call = { url: String(input), init };
      calls.push(call);
      return answer(call);
    },
    timeoutMs: 50,
  });
  return { site, calls };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

describe("createSiteVersion", () => {
  it("reads version.json with cache bypass and the Access pair", async () => {
    const { site, calls } = stub(() =>
      json(200, { contentVersion: 7, commit: COMMIT }),
    );
    expect(await site.read()).toEqual({
      kind: "served",
      contentVersion: 7,
      commit: COMMIT,
    });
    const [{ url, init }] = calls as [Call];
    expect(url).toMatch(
      /^https:\/\/site\.example\/version\.json\?cms=[0-9a-f-]{36}$/,
    );
    expect(init.cache).toBe("no-store");
    expect(init.redirect).toBe("manual");
    const headers = new Headers(init.headers);
    expect(headers.get("cf-access-client-id")).toBe(ACCESS.clientId);
    expect(headers.get("cf-access-client-secret")).toBe(ACCESS.clientSecret);
  });

  it("sends no Access headers when none are configured", async () => {
    const { site, calls } = stub(
      () => json(200, { contentVersion: 0, commit: COMMIT }),
      null,
    );
    await site.read();
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.has("cf-access-client-id")).toBe(false);
    expect(headers.has("cf-access-client-secret")).toBe(false);
  });

  it("uses a new query on every read", async () => {
    const { site, calls } = stub(() =>
      json(200, { contentVersion: 1, commit: COMMIT }),
    );
    await site.read();
    await site.read();
    expect(calls[0]?.url).not.toBe(calls[1]?.url);
  });

  it.each<[string, () => Response | Promise<Response>, string]>([
    ["Access refusing", () => json(403, {}), "refused"],
    [
      "Access redirecting to its login",
      () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://x.cloudflareaccess.com/" },
        }),
      "unexpected_status",
    ],
    ["nothing deployed yet", () => json(404, {}), "refused"],
    ["a 5xx", () => json(503, {}), "server_error"],
    [
      "a malformed body",
      () => json(200, { contentVersion: "7" }),
      "invalid_body",
    ],
    [
      "a negative version",
      () => json(200, { contentVersion: -1, commit: COMMIT }),
      "invalid_body",
    ],
    ["HTML", () => new Response("<html>", { status: 200 }), "invalid_body"],
    [
      "a network error",
      () => {
        throw new TypeError("fetch failed");
      },
      "network",
    ],
  ])("is unreadable for %s", async (_name, answer, cause) => {
    const { site } = stub(answer);
    const result = await site.read();
    expect(result).toMatchObject({ kind: "unreadable", cause });
    expect(JSON.stringify(result)).not.toContain(ACCESS.clientSecret);
  });

  it("is unreadable after its bound", async () => {
    const { site } = stub(
      ({ init }) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );
    expect(await site.read()).toEqual({ kind: "unreadable", cause: "timeout" });
  });
});
