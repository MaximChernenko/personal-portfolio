// Proxy trust (story 4.1, AD-14): with n trusted hops, `request.ip` is the
// address n hops back from the socket, so a client-supplied `X-Forwarded-For`
// prefix is ignored; with 0 the header is ignored entirely. The probe route
// exists only in this test: product code exposes no IP diagnostics.
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { TEST_EXPORT_CREDENTIAL_SHA256 } from "#api/testing/test-app.js";
import { buildApp } from "./app.js";

const SOCKET = "127.0.0.1"; // light-my-request's remote address

const apps: FastifyInstance[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

async function ipFor(
  trustProxyHops: number | undefined,
  forwardedFor?: string,
): Promise<string> {
  const app = await buildApp({
    exportCredentialDigest: Buffer.from(TEST_EXPORT_CREDENTIAL_SHA256, "hex"),
    ownerAuthenticated: async () => false,
    csrfOrigin: "http://localhost",
    trustProxyHops,
    logStream: { write: () => undefined },
    routes: async (scope) => {
      scope.get("/ip", { config: { policy: "public" } }, (request) => ({
        ip: request.ip,
      }));
    },
  });
  apps.push(app);
  const response = await app.inject({
    url: "/ip",
    headers:
      forwardedFor === undefined ? {} : { "x-forwarded-for": forwardedFor },
  });
  return (JSON.parse(response.body) as { ip: string }).ip;
}

describe("trustProxyHops", () => {
  it("1 resolves `spoof, real` to the entry the proxy appended", async () => {
    expect(await ipFor(1, "6.6.6.6, 203.0.113.7")).toBe("203.0.113.7");
  });

  it("1 with a single entry resolves to it", async () => {
    expect(await ipFor(1, "203.0.113.7")).toBe("203.0.113.7");
  });

  it("2 resolves to the entry before the nearest proxy's", async () => {
    expect(await ipFor(2, "6.6.6.6, 203.0.113.7, 10.0.0.1")).toBe(
      "203.0.113.7",
    );
  });

  it.each([0, undefined])("%s ignores the header", async (hops) => {
    expect(await ipFor(hops, "6.6.6.6, 203.0.113.7")).toBe(SOCKET);
    expect(await ipFor(hops)).toBe(SOCKET);
  });

  it.each([-1, 1.5, Number.NaN])("rejects %s", async (hops) => {
    await expect(ipFor(hops)).rejects.toThrow(
      "trustProxyHops must be a non-negative integer",
    );
  });
});
