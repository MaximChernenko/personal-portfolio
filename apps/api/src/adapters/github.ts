// The GitHub side of deploy-site (story 9.12; AD-10, AD-11, AD-22; Owner D2,
// D5, D6): one `workflow_dispatch` of `deploy-site.yml` on `main`, and one
// read of a run by its id. Nothing else of GitHub is called.
//
// The REST API version is pinned (`X-GitHub-Api-Version: 2026-03-10`). In
// that version the dispatch takes no `return_run_details` parameter and
// answers 200 with `{workflow_run_id, run_url, html_url}`; the body sent is
// `{ref: "main", inputs: {environment}}`: this API's own environment, whose
// site the run deploys (story 19.1). Every answer is handled defensively and
// nothing is retried here or by any caller:
//
// - 200 with a valid body: `dispatched`, with the run id. Only that id ever
//   links an attempt to a run (Owner D6); the URLs in the body are ignored.
// - a 4xx: `failed` (GitHub refused; no run started).
// - anything else (no answer within 5 s, a network error, a 5xx, a redirect,
//   an unexpected 204 or other 2xx, a 200 that fails validation): `unknown`,
//   since GitHub may have started a run.
//
// The token is sent only in the `Authorization` header. No result, error or
// log line carries the token, a header or a response body: results name an
// HTTP status or a cause from a closed set.
import { z } from "zod";

export const GITHUB_API_ORIGIN = "https://api.github.com";
/** The pinned REST API version (Owner D6). */
export const GITHUB_API_VERSION = "2026-03-10";
/** The environments `deploy-site.yml` accepts as its input (story 19.1). */
export const DEPLOY_ENVIRONMENTS = ["staging", "production"] as const;
export type DeployEnvironment = (typeof DEPLOY_ENVIRONMENTS)[number];
/** The workflow the API dispatches (AD-10). */
export const DEPLOY_SITE_WORKFLOW = "deploy-site.yml";
/** Every external call's bound (plan Boundaries, Owner D5). */
export const EXTERNAL_TIMEOUT_MS = 5_000;

/** `owner/repo`, as GitHub names a repository. */
export const REPOSITORY_PATTERN =
  /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

/** A run id: a positive integer, as its decimal string. */
const RUN_ID = /^[1-9][0-9]{0,18}$/;

/** Why an outcome is unknown or a read failed; never upstream text. */
export type UpstreamCause =
  "timeout" | "network" | "server_error" | "unexpected_status" | "invalid_body";

export type DispatchResult =
  | { readonly kind: "dispatched"; readonly runId: string }
  | { readonly kind: "failed"; readonly status: number }
  | {
      readonly kind: "unknown";
      readonly cause: UpstreamCause;
      /** The HTTP status, when there was a response. */
      readonly status?: number;
    };

export type RunRead =
  | {
      readonly kind: "run";
      /** `queued`, `in_progress`, `completed`, …; `null` when GitHub sends none. */
      readonly status: string | null;
      /** `success`, `failure`, `cancelled`, …; `null` until completed. */
      readonly conclusion: string | null;
    }
  | {
      readonly kind: "unavailable";
      readonly cause: UpstreamCause | "refused";
      readonly status?: number;
    };

/** The adapter the application and the routes use. */
export interface GitHubPort {
  /** One `workflow_dispatch` request. Never throws, never retries. */
  dispatch(): Promise<DispatchResult>;
  /** One read of the run with this id. Never throws, never retries. */
  readRun(runId: string): Promise<RunRead>;
  /** The run's page, built from the configured repository and the id. */
  runUrl(runId: string): string;
  /**
   * The emergency takedown procedure in the public runbook (story 12.1),
   * built from the configured repository.
   */
  takedownUrl(): string;
}

/** The dispatch's documented 200 body (2026-03-10). */
const dispatchResponseSchema = z.object({
  workflow_run_id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  run_url: z.string(),
  html_url: z.string(),
});

/** The fields of a workflow run this API reads. */
const runResponseSchema = z.object({
  id: z.number().int().positive(),
  status: z.string().nullable(),
  conclusion: z.string().nullable(),
});

export interface GitHubSettings {
  /** `owner/repo`. */
  readonly repository: string;
  /** The fine-grained token (Actions: read and write on this repository). */
  readonly token: string;
  /** Whose site a dispatch deploys: the environment this API runs in. */
  readonly environment: DeployEnvironment;
  /** For tests: the stub GitHub. */
  readonly fetch?: typeof fetch;
  /** For tests: a shorter bound. */
  readonly timeoutMs?: number;
}

/** Why a thrown `fetch` failed, as a closed cause. */
function thrownCause(error: unknown): UpstreamCause {
  return error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
    ? "timeout"
    : "network";
}

/** The body as JSON, or `undefined`; it is never logged or returned. */
async function jsonOf(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

export function createGitHub({
  repository,
  token,
  environment,
  fetch: fetchImpl = fetch,
  timeoutMs = EXTERNAL_TIMEOUT_MS,
}: GitHubSettings): GitHubPort {
  if (!REPOSITORY_PATTERN.test(repository)) {
    throw new Error("the repository must be owner/repo");
  }
  const base = `${GITHUB_API_ORIGIN}/repos/${repository}/actions`;
  const headers = {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${token}`,
    "x-github-api-version": GITHUB_API_VERSION,
    "user-agent": "portfolio-api",
  };

  async function send(
    url: string,
    init: { method: "GET" | "POST"; body?: string },
  ): Promise<Response | UpstreamCause> {
    try {
      return await fetchImpl(url, {
        method: init.method,
        headers:
          init.body === undefined
            ? headers
            : { ...headers, "content-type": "application/json" },
        body: init.body,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      return thrownCause(error);
    }
  }

  return {
    async dispatch() {
      const response = await send(
        `${base}/workflows/${DEPLOY_SITE_WORKFLOW}/dispatches`,
        {
          method: "POST",
          body: JSON.stringify({ ref: "main", inputs: { environment } }),
        },
      );
      if (typeof response === "string") {
        return { kind: "unknown", cause: response };
      }
      const { status } = response;
      if (status >= 400 && status < 500) {
        await response.body?.cancel().catch(() => undefined);
        return { kind: "failed", status };
      }
      if (status !== 200) {
        await response.body?.cancel().catch(() => undefined);
        return {
          kind: "unknown",
          cause: status >= 500 ? "server_error" : "unexpected_status",
          status,
        };
      }
      let body: unknown;
      try {
        body = await response.json();
      } catch (error) {
        // A body that stops arriving within the bound is a timeout too.
        const cause = thrownCause(error);
        return {
          kind: "unknown",
          cause: cause === "timeout" ? cause : "invalid_body",
          status,
        };
      }
      const parsed = dispatchResponseSchema.safeParse(body);
      if (!parsed.success) {
        return { kind: "unknown", cause: "invalid_body", status };
      }
      return {
        kind: "dispatched",
        runId: String(parsed.data.workflow_run_id),
      };
    },

    async readRun(runId) {
      if (!RUN_ID.test(runId)) {
        return { kind: "unavailable", cause: "invalid_body" };
      }
      const response = await send(`${base}/runs/${runId}`, { method: "GET" });
      if (typeof response === "string") {
        return { kind: "unavailable", cause: response };
      }
      const { status } = response;
      if (status !== 200) {
        await response.body?.cancel().catch(() => undefined);
        return {
          kind: "unavailable",
          cause:
            status >= 400 && status < 500
              ? "refused"
              : status >= 500
                ? "server_error"
                : "unexpected_status",
          status,
        };
      }
      const parsed = runResponseSchema.safeParse(await jsonOf(response));
      if (!parsed.success || String(parsed.data.id) !== runId) {
        return { kind: "unavailable", cause: "invalid_body", status };
      }
      return {
        kind: "run",
        status: parsed.data.status,
        conclusion: parsed.data.conclusion,
      };
    },

    runUrl(runId) {
      if (!RUN_ID.test(runId))
        throw new Error("a run id is a positive integer");
      return `https://github.com/${repository}/actions/runs/${runId}`;
    },

    takedownUrl: () =>
      `https://github.com/${repository}/blob/main/docs/operations.md#emergency-takedown`,
  };
}
