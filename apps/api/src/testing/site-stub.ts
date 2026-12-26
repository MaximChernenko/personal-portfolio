// The stub GitHub and public site (story 9.12). Test-only: excluded from the
// build and never imported by production code (src/testing/isolation.test.ts).
// It is a `fetch` the real adapters (adapters/github.ts, site-version.ts) are
// built with, so the test roots exercise their headers, parsing and
// defensive handling while CI makes no GitHub or Cloudflare call.
//
// GitHub: `POST …/actions/workflows/deploy-site.yml/dispatches` answers by
// `dispatch` mode (the documented 200 with a new run id; a 4xx refusal; a
// timeout; a 5xx; an unexpected 204; a 200 with an invalid body), and
// `GET …/actions/runs/:id` answers the `run` state for every run it handed
// out (404 for any other id), or 503 when `run` is unreadable. The site:
// `GET <origin>/version.json` serves `site`: the desired content version as
// it is in the database (`follow`, the default), a fixed version, or a 403
// (unreadable). Every other address answers by `pages` (story 12.1). Every request is recorded, headers
// and body included, for the tests' assertions; nothing is logged.
import { randomBytes } from "node:crypto";
import { createGitHub, type GitHubPort } from "#api/adapters/github.js";
import { createRemovalProbe } from "#api/adapters/removal-probe.js";
import {
  createSiteVersion,
  type SiteAccessCredentials,
  type SiteVersionPort,
} from "#api/adapters/site-version.js";

import type { Ask } from "#api/domain/removal-check.js";

/** The repository the stub GitHub serves; run links name it. */
export const TEST_GITHUB_REPOSITORY = "portfolio-owner/portfolio-test";

/** This test process's dispatch token: a sentinel no response may carry. */
export const TEST_GITHUB_TOKEN = `test_dispatch_${randomBytes(16).toString("hex")}`;

/** This test process's Access pair: sentinels no response may carry. */
export const TEST_SITE_ACCESS: SiteAccessCredentials = {
  clientId: `test-client-${randomBytes(12).toString("hex")}.access`,
  clientSecret: `test_access_secret_${randomBytes(16).toString("hex")}`,
};

/** A body the stub sends that no response or log line may contain. */
export const UPSTREAM_BODY_SENTINEL = `upstream-body-${randomBytes(8).toString("hex")}`;

export const DISPATCH_MODES = [
  "ok",
  "refused",
  "timeout",
  "server_error",
  "no_content",
  "invalid_body",
] as const;
export type DispatchMode = (typeof DISPATCH_MODES)[number];

export type SiteMode =
  | { readonly kind: "follow" }
  | { readonly kind: "version"; readonly contentVersion: number }
  | { readonly kind: "unreadable" };

export type RunMode =
  | {
      readonly kind: "run";
      readonly status: string;
      readonly conclusion: string | null;
    }
  | { readonly kind: "unreadable" };

/**
 * How the stub site answers every address but `version.json` (story 12.1),
 * plain and past the cache: gone (404), an old copy in the edge cache (200,
 * and 404 past it), served, a 500, Access's login, or no answer.
 */
export const PAGE_MODES = [
  "gone",
  "cached",
  "served",
  "error",
  "access",
  "timeout",
] as const;
export type PageMode = (typeof PAGE_MODES)[number];

export interface SiteStubState {
  readonly pages: PageMode;
  readonly dispatch: DispatchMode;
  readonly site: SiteMode;
  readonly run: RunMode;
}

export const DEFAULT_STUB_STATE: SiteStubState = {
  pages: "gone",
  dispatch: "ok",
  site: { kind: "follow" },
  run: { kind: "run", status: "queued", conclusion: null },
};

export interface RecordedRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | null;
}

const DISPATCH_PATH = `/repos/${TEST_GITHUB_REPOSITORY}/actions/workflows/deploy-site.yml/dispatches`;
const RUN_PATH = new RegExp(
  `^/repos/${TEST_GITHUB_REPOSITORY}/actions/runs/([0-9]+)$`,
);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

export class SiteStub {
  state: SiteStubState = DEFAULT_STUB_STATE;
  readonly requests: RecordedRequest[] = [];
  #nextRunId = 4_100;
  readonly #runs = new Set<string>();

  /** `desired`: the database's `site_state.content_version`, for `follow`. */
  constructor(private readonly desired: () => Promise<number>) {}

  /** How many dispatch requests reached the stub GitHub. */
  get dispatches(): number {
    return this.requests.filter(
      (request) =>
        request.method === "POST" &&
        new URL(request.url).pathname === DISPATCH_PATH,
    ).length;
  }

  set(update: Partial<SiteStubState>): void {
    this.state = { ...this.state, ...update };
  }

  reset(): void {
    this.state = DEFAULT_STUB_STATE;
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string" || input instanceof URL ? input : input.url,
    );
    const method = init?.method ?? "GET";
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => {
      headers[key] = value;
    });
    this.requests.push({
      method,
      url: url.href,
      headers,
      body: typeof init?.body === "string" ? init.body : null,
    });
    if (url.origin === "https://api.github.com")
      return this.answerGitHub(url, method);
    if (url.pathname === "/version.json" && method === "GET") {
      return this.answerSite();
    }
    return this.answerPage(url);
  };

  private answerPage(url: URL): Response {
    const gone = () => new Response(UPSTREAM_BODY_SENTINEL, { status: 404 });
    const page = () => new Response(UPSTREAM_BODY_SENTINEL, { status: 200 });
    switch (this.state.pages) {
      case "gone":
        return gone();
      case "cached":
        return url.search === "" ? page() : gone();
      case "served":
        return page();
      case "error":
        return new Response(UPSTREAM_BODY_SENTINEL, { status: 500 });
      case "access":
        return new Response(null, {
          status: 302,
          headers: { location: "https://team.cloudflareaccess.com/login" },
        });
      case "timeout":
        throw new DOMException("The operation timed out.", "TimeoutError");
    }
  }

  private async answerGitHub(url: URL, method: string): Promise<Response> {
    if (method === "POST" && url.pathname === DISPATCH_PATH) {
      switch (this.state.dispatch) {
        case "ok": {
          const id = String((this.#nextRunId += 1));
          this.#runs.add(id);
          return json(200, {
            workflow_run_id: Number(id),
            run_url: `https://api.github.com/repos/${TEST_GITHUB_REPOSITORY}/actions/runs/${id}`,
            html_url: `https://github.com/${TEST_GITHUB_REPOSITORY}/actions/runs/${id}`,
          });
        }
        case "refused":
          return json(422, { message: UPSTREAM_BODY_SENTINEL });
        case "timeout":
          throw new DOMException("The operation timed out.", "TimeoutError");
        case "server_error":
          return json(502, { message: UPSTREAM_BODY_SENTINEL });
        case "no_content":
          return new Response(null, { status: 204 });
        case "invalid_body":
          return json(200, { message: UPSTREAM_BODY_SENTINEL });
      }
    }
    const run = RUN_PATH.exec(url.pathname);
    if (method === "GET" && run !== null) {
      if (this.state.run.kind === "unreadable") {
        return json(503, { message: UPSTREAM_BODY_SENTINEL });
      }
      const id = run[1]!;
      if (!this.#runs.has(id)) return json(404, { message: "Not Found" });
      return json(200, {
        id: Number(id),
        name: "deploy-site",
        status: this.state.run.status,
        conclusion: this.state.run.conclusion,
      });
    }
    return json(404, { message: UPSTREAM_BODY_SENTINEL });
  }

  private async answerSite(): Promise<Response> {
    const { site } = this.state;
    if (site.kind === "unreadable") {
      return new Response(UPSTREAM_BODY_SENTINEL, { status: 403 });
    }
    const contentVersion =
      site.kind === "version" ? site.contentVersion : await this.desired();
    return json(200, { contentVersion, commit: "0".repeat(40) });
  }

  /** The real GitHub adapter on the stub. */
  githubPort(): GitHubPort {
    return createGitHub({
      repository: TEST_GITHUB_REPOSITORY,
      token: TEST_GITHUB_TOKEN,
      environment: "staging",
      fetch: this.fetch,
    });
  }

  /** The real removal probe on the stub. */
  removalProbe(origin: string): Ask {
    return createRemovalProbe({ origin, fetch: this.fetch });
  }

  /** The real site adapter on the stub, with the test Access pair. */
  siteVersionPort(origin: string): SiteVersionPort {
    return createSiteVersion({
      origin,
      access: TEST_SITE_ACCESS,
      fetch: this.fetch,
    });
  }
}
