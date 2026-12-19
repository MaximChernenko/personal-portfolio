// The version the public site serves (story 9.12; AD-11, AD-22; Owner D1):
// `GET ${PUBLIC_SITE_ORIGIN}/version.json`, the observed fact the CMS status
// is derived from. Read with cache bypass (`cache: "no-store"`, which sends
// `Cache-Control: no-cache`, and a query no cache has seen, as the deploy job
// reads it) and, on staging, through Cloudflare Access with the API's own
// read-only service token, which only the `/version.json` application admits.
//
// Anything but a 200 with a valid `{contentVersion, commit}` within 5 s is
// `unreadable` (Access refusing or redirecting to its login, a 404 before
// the first deployment, a timeout, a malformed body): the status derivation
// then never claims Live or a failure from the site. No result carries a
// header, the Access secret or a response body.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { EXTERNAL_TIMEOUT_MS, type UpstreamCause } from "./github.js";

export type SiteVersionRead =
  | {
      readonly kind: "served";
      /** The `content_version` the deployed site was built from (O). */
      readonly contentVersion: number;
      readonly commit: string;
    }
  | {
      readonly kind: "unreadable";
      readonly cause: UpstreamCause | "refused";
      readonly status?: number;
    };

export interface SiteVersionPort {
  /** One read of the served `version.json`. Never throws, never retries. */
  read(): Promise<SiteVersionRead>;
}

/** What the build writes (tooling/site-release/release.mjs `versionFile`). */
const versionSchema = z.object({
  contentVersion: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  commit: z.string().regex(/^[0-9a-f]{40}$/),
});

/** The service token's pair (CF-Access-Client-Id / -Secret). */
export interface SiteAccessCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

export interface SiteVersionSettings {
  /** PUBLIC_SITE_ORIGIN. */
  readonly origin: string;
  /** Staging: the Access service token. Absent: the site is public. */
  readonly access?: SiteAccessCredentials;
  /** For tests: the stub site. */
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

export function createSiteVersion({
  origin,
  access,
  fetch: fetchImpl = fetch,
  timeoutMs = EXTERNAL_TIMEOUT_MS,
}: SiteVersionSettings): SiteVersionPort {
  const headers: Record<string, string> = {
    accept: "application/json",
    "user-agent": "portfolio-api",
    ...(access === undefined
      ? {}
      : {
          "cf-access-client-id": access.clientId,
          "cf-access-client-secret": access.clientSecret,
        }),
  };
  return {
    async read() {
      let response: Response;
      try {
        response = await fetchImpl(
          `${origin}/version.json?cms=${randomUUID()}`,
          {
            method: "GET",
            headers,
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(timeoutMs),
          },
        );
      } catch (error) {
        return {
          kind: "unreadable",
          cause:
            error instanceof Error &&
            (error.name === "TimeoutError" || error.name === "AbortError")
              ? "timeout"
              : "network",
        };
      }
      const { status } = response;
      if (status !== 200) {
        await response.body?.cancel().catch(() => undefined);
        return {
          kind: "unreadable",
          cause:
            status >= 500
              ? "server_error"
              : status >= 400
                ? "refused"
                : "unexpected_status",
          status,
        };
      }
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        return { kind: "unreadable", cause: "invalid_body", status };
      }
      const parsed = versionSchema.safeParse(body);
      if (!parsed.success) {
        return { kind: "unreadable", cause: "invalid_body", status };
      }
      return {
        kind: "served",
        contentVersion: parsed.data.contentVersion,
        commit: parsed.data.commit,
      };
    },
  };
}
