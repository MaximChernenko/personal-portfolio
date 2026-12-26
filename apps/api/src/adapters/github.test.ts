// The GitHub adapter (story 9.12; Owner D5, D6): the pinned request, the
// documented 200 and every defensive answer, and nothing secret in results.
import { describe, expect, it } from "vitest";
import {
  createGitHub,
  GITHUB_API_VERSION,
  type DeployEnvironment,
  type DispatchResult,
} from "./github.js";

const TOKEN = "github_pat_sentinel_0123456789abcdef";
const BODY_SENTINEL = "upstream-body-sentinel";

interface Call {
  readonly url: string;
  readonly init: RequestInit;
}

function stub(
  answer: (call: Call) => Response | Promise<Response>,
  environment: DeployEnvironment = "staging",
) {
  const calls: Call[] = [];
  const fetchImpl: typeof fetch = async (input, init = {}) => {
    const call = { url: String(input), init };
    calls.push(call);
    return answer(call);
  };
  const github = createGitHub({
    repository: "owner/repo",
    token: TOKEN,
    environment,
    fetch: fetchImpl,
    timeoutMs: 50,
  });
  return { github, calls };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const DOCUMENTED = {
  workflow_run_id: 987654321,
  run_url: "https://api.github.com/repos/owner/repo/actions/runs/987654321",
  html_url: "https://github.com/owner/repo/actions/runs/987654321",
};

function expectNothingSecret(result: unknown) {
  const text = JSON.stringify(result);
  expect(text).not.toContain(TOKEN);
  expect(text).not.toContain(BODY_SENTINEL);
}

describe("dispatch", () => {
  it("sends one pinned POST of {ref: main} with its environment and returns the run id", async () => {
    const { github, calls } = stub(() => json(200, DOCUMENTED));
    expect(await github.dispatch()).toEqual({
      kind: "dispatched",
      runId: "987654321",
    });
    expect(calls).toHaveLength(1);
    const [{ url, init }] = calls as [Call];
    expect(url).toBe(
      "https://api.github.com/repos/owner/repo/actions/workflows/deploy-site.yml/dispatches",
    );
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      ref: "main",
      inputs: { environment: "staging" },
    });
    const headers = new Headers(init.headers);
    expect(headers.get("x-github-api-version")).toBe(GITHUB_API_VERSION);
    expect(GITHUB_API_VERSION).toBe("2026-03-10");
    expect(headers.get("accept")).toBe("application/vnd.github+json");
    expect(headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(init.redirect).toBe("manual");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("deploys its own environment's site: production's API names production (story 19.1)", async () => {
    const { github, calls } = stub(() => json(200, DOCUMENTED), "production");
    await github.dispatch();
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      ref: "main",
      inputs: { environment: "production" },
    });
  });

  it.each<[string, () => Response | Promise<Response>, DispatchResult]>([
    [
      "an unexpected 204",
      () => new Response(null, { status: 204 }),
      { kind: "unknown", cause: "unexpected_status", status: 204 },
    ],
    [
      "a 200 without a run id",
      () => json(200, { message: BODY_SENTINEL }),
      { kind: "unknown", cause: "invalid_body", status: 200 },
    ],
    [
      "a 200 with a malformed id",
      () => json(200, { ...DOCUMENTED, workflow_run_id: "1" }),
      { kind: "unknown", cause: "invalid_body", status: 200 },
    ],
    [
      "a 200 that is not JSON",
      () => new Response(BODY_SENTINEL, { status: 200 }),
      { kind: "unknown", cause: "invalid_body", status: 200 },
    ],
    [
      "a 5xx",
      () => json(502, { message: BODY_SENTINEL }),
      { kind: "unknown", cause: "server_error", status: 502 },
    ],
    [
      "a redirect",
      () => new Response(null, { status: 307, headers: { location: "x" } }),
      { kind: "unknown", cause: "unexpected_status", status: 307 },
    ],
    [
      "a 4xx",
      () => json(422, { message: BODY_SENTINEL }),
      { kind: "failed", status: 422 },
    ],
    [
      "a 401",
      () => json(401, { message: BODY_SENTINEL }),
      { kind: "failed", status: 401 },
    ],
    [
      "a network error",
      () => {
        throw new TypeError(`fetch failed ${BODY_SENTINEL}`);
      },
      { kind: "unknown", cause: "network" },
    ],
  ])("treats %s defensively, once", async (_name, answer, expected) => {
    const { github, calls } = stub(answer);
    const result = await github.dispatch();
    expect(result).toEqual(expected);
    expect(calls).toHaveLength(1);
    expectNothingSecret(result);
  });

  it("times out after its bound as an unknown outcome", async () => {
    const { github, calls } = stub(
      ({ init }) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );
    expect(await github.dispatch()).toEqual({
      kind: "unknown",
      cause: "timeout",
    });
    expect(calls).toHaveLength(1);
  });
});

describe("readRun", () => {
  it("reads one run by its id with the pinned headers", async () => {
    const { github, calls } = stub(() =>
      json(200, { id: 42, status: "in_progress", conclusion: null }),
    );
    expect(await github.readRun("42")).toEqual({
      kind: "run",
      status: "in_progress",
      conclusion: null,
    });
    const [{ url, init }] = calls as [Call];
    expect(url).toBe("https://api.github.com/repos/owner/repo/actions/runs/42");
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("x-github-api-version")).toBe(
      "2026-03-10",
    );
  });

  it.each<[string, () => Response]>([
    ["a 404", () => json(404, { message: BODY_SENTINEL })],
    ["a 5xx", () => json(503, { message: BODY_SENTINEL })],
    [
      "another run",
      () => json(200, { id: 43, status: "queued", conclusion: null }),
    ],
    ["a malformed body", () => json(200, { id: 42, status: 7 })],
  ])("is unavailable for %s", async (_name, answer) => {
    const { github } = stub(answer);
    const result = await github.readRun("42");
    expect(result.kind).toBe("unavailable");
    expectNothingSecret(result);
  });

  it("never requests a malformed id", async () => {
    const { github, calls } = stub(() => json(200, {}));
    expect((await github.readRun("../x")).kind).toBe("unavailable");
    expect(calls).toHaveLength(0);
  });
});

describe("runUrl and configuration", () => {
  it("builds the run link from the repository and a numeric id", () => {
    const { github } = stub(() => json(200, {}));
    expect(github.runUrl("42")).toBe(
      "https://github.com/owner/repo/actions/runs/42",
    );
    expect(() => github.runUrl("https://evil.example/")).toThrow();
  });

  it("refuses a repository that is not owner/repo", () => {
    for (const repository of ["owner", "owner/repo/x", "../x/y", ""]) {
      expect(() =>
        createGitHub({ repository, token: TOKEN, environment: "staging" }),
      ).toThrow("the repository must be owner/repo");
    }
  });
});
