// The site-level publication routes (story 9.12; AD-10, AD-11; Owner D5,
// D6), both `owner` (the MFA-stamped session) and, being state-changing or
// not, behind the CSRF guard like every owner route:
//
// - `GET /api/site/publication`: the public site's origin and every live
//   item's visibility status, derived once for the whole site from the served
//   `version.json` (authoritative), the last dispatch attempt and that
//   attempt's run (domain/visibility.ts), and every Unpublished item's
//   removal (domain/removal.ts, story 12.1). It only reads: it never writes the
//   attempt record, and Item Read and List stay database-only.
// - `POST /api/site/rebuild` (no body read): one dispatch attempt
//   (application/site-dispatch.ts), then the same body as the GET.
//
// The external reads are cached for 10 s per process, so polling CMS tabs
// do not multiply GitHub or Cloudflare calls; concurrent requests share one
// read. The served version always wins over GitHub: when the run read says
// the run succeeded but the cached site version is older than the item, the
// site is read again at once rather than reporting the contradiction (D4)
// from a stale value. GitHub is read only when an item needs the run.
//
// No token, header, upstream body or content reaches a response or a log
// line; the run link is built from the configured repository and the
// numeric run id.
import type {
  PublicationItem,
  RemovalItem,
  SitePublication,
} from "@portfolio/contracts";
import type {
  FastifyBaseLogger,
  FastifyPluginAsync,
  RouteHandlerMethod,
} from "fastify";
import type { Database } from "#api/adapters/db/client.js";
import type { GitHubPort, RunRead } from "#api/adapters/github.js";
import type {
  SiteVersionPort,
  SiteVersionRead,
} from "#api/adapters/site-version.js";
import {
  dispatchSite,
  readPublicationRecord,
  type PublicationRecord,
} from "#api/application/site-dispatch.js";
import { deriveRemoval, removalNeedsRun } from "#api/domain/removal.js";
import {
  deriveVisibility,
  needsRun,
  type RunState,
} from "#api/domain/visibility.js";

/** How long the external reads are reused, per process (plan Code Map). */
export const EXTERNAL_CACHE_MS = 10_000;

export interface SiteDeps {
  readonly database: Database;
  readonly github: GitHubPort;
  readonly siteVersion: SiteVersionPort;
  /** PUBLIC_SITE_ORIGIN: View live page's origin, sent to the CMS. */
  readonly publicSiteOrigin: string;
  /** For tests: `0` reads every time. */
  readonly cacheMs?: number;
  /** For tests: the clock the cache ages by. */
  readonly now?: () => number;
}

interface Cached<T> {
  readonly at: number;
  /** The order of the external reads, which a fixed clock cannot give. */
  readonly seq: number;
  readonly value: Promise<T>;
}

/** Every live item's status and every removal, as both routes answer them. */
export interface PublicationReader {
  read(): Promise<SitePublication>;
}

/**
 * `readRecord` (the attempt record and the live items) is the database read;
 * unit tests replace it.
 */
export function publicationReader(
  {
    database,
    github,
    siteVersion,
    publicSiteOrigin,
    cacheMs = EXTERNAL_CACHE_MS,
    now = Date.now,
  }: SiteDeps,
  readRecord: () => Promise<PublicationRecord> = () =>
    readPublicationRecord(database.db),
): PublicationReader {
  let site: Cached<SiteVersionRead> | undefined;
  let run: (Cached<RunRead> & { readonly id: string }) | undefined;
  let seq = 0;

  const fresh = <T>(entry: Cached<T> | undefined): entry is Cached<T> =>
    entry !== undefined && now() - entry.at < cacheMs;

  /** The served version; `cached: false` when read for this request. */
  function readSite(force: boolean): {
    value: Promise<SiteVersionRead>;
    cached: boolean;
  } {
    if (!force && fresh(site)) return { value: site.value, cached: true };
    const value = siteVersion.read();
    site = { at: now(), seq: ++seq, value };
    return { value, cached: false };
  }

  function readRun(id: string): Promise<RunRead> {
    if (run !== undefined && run.id === id && fresh(run)) return run.value;
    const value = github.readRun(id);
    run = { id, at: now(), seq: ++seq, value };
    return value;
  }

  const observedOf = (read: SiteVersionRead) =>
    read.kind === "served" ? BigInt(read.contentVersion) : null;

  const runStateOf = (read: RunRead): RunState =>
    read.kind === "run"
      ? {
          kind: "run",
          completed: read.status === "completed",
          success: read.conclusion === "success",
        }
      : { kind: "unavailable" };

  return {
    async read() {
      const record = await readRecord();
      const { attempt } = record;
      let siteRead = readSite(false);
      let observed = observedOf(await siteRead.value);
      let runState: RunState = { kind: "none" };
      const runId = attempt?.runId ?? null;
      if (
        runId !== null &&
        (record.items.some((item) =>
          needsRun(item.liveContentVersion, observed, attempt),
        ) ||
          record.removals.some((removal) => removalNeedsRun(removal, attempt)))
      ) {
        runState = runStateOf(await readRun(runId));
        if (
          runState.kind === "run" &&
          runState.completed &&
          runState.success &&
          siteRead.cached &&
          site !== undefined &&
          run !== undefined &&
          site.seq < run.seq
        ) {
          // The deploy job verified the served version before succeeding:
          // a site value cached before this run read must not report a
          // contradiction. Read once per run read, so a lasting
          // contradiction does not defeat the cache.
          siteRead = readSite(true);
          observed = observedOf(await siteRead.value);
        }
      }
      const items = record.items.map((item): PublicationItem => {
        const visibility = deriveVisibility(item.liveContentVersion, {
          observed,
          attempt,
          run: runState,
        });
        return {
          id: item.id,
          status: visibility.status,
          ...(visibility.reason === undefined
            ? {}
            : { reason: visibility.reason }),
          publishedAt: item.publishedAt,
          slug: item.slug,
          ...(visibility.status === "deployment_failed" && runId !== null
            ? { runUrl: github.runUrl(runId) }
            : {}),
        };
      });
      const removals = record.removals.map((removal): RemovalItem => {
        const view = deriveRemoval(removal, { attempt, run: runState });
        return {
          id: removal.id,
          status: view.status,
          ...(view.reason === undefined ? {} : { reason: view.reason }),
          requestedAt: removal.requestedAt,
          ...(view.status === "verified" && removal.verifiedAt !== null
            ? { verifiedAt: removal.verifiedAt }
            : {}),
          ...(view.status === "failed"
            ? { takedownUrl: github.takedownUrl() }
            : {}),
          ...(view.failedRun === true && runId !== null
            ? { runUrl: github.runUrl(runId) }
            : {}),
        };
      });
      return { publicOrigin: publicSiteOrigin, items, removals };
    },
  };
}

/**
 * One dispatch attempt after a committed Publish or Unpublish: its failure or
 * ambiguity never fails the write, so every error is logged (type and code only,
 * the logging contract) and swallowed.
 */
export async function dispatchAfterCommit(
  database: Database,
  github: GitHubPort,
  log: FastifyBaseLogger,
): Promise<void> {
  try {
    logDispatch(log, await dispatchSite(database.db, github));
  } catch (error) {
    log.error({ err: error }, "site dispatch not recorded");
  }
}

/** The attempt's outcome as named, non-sensitive fields. */
function logDispatch(
  log: FastifyBaseLogger,
  { attempt, result, recorded }: Awaited<ReturnType<typeof dispatchSite>>,
): void {
  log.info(
    {
      dispatchAttempt: attempt,
      dispatchOutcome: result.kind,
      ...(result.kind === "unknown" ? { upstreamCause: result.cause } : {}),
      ...("status" in result && result.status !== undefined
        ? { upstreamStatus: result.status }
        : {}),
      outcomeRecorded: recorded,
    },
    "site dispatch",
  );
}

export interface SiteHandlers {
  /** `GET …/site/publication`: 200 with `SitePublication`, `no-store`. */
  readonly publication: RouteHandlerMethod;
  /**
   * `POST …/site/rebuild`, no body read: one dispatch attempt, then 200 with
   * `SitePublication`. A database error before the dispatch (503
   * `lock_timeout`, 500) dispatched nothing.
   */
  readonly rebuild: RouteHandlerMethod;
}

export function siteHandlers(deps: SiteDeps): SiteHandlers {
  const reader = publicationReader(deps);
  return {
    publication: async (_request, reply) =>
      reply
        .code(200)
        .header("cache-control", "private, no-store")
        .send(await reader.read()),
    rebuild: async (request, reply) => {
      logDispatch(
        request.log,
        await dispatchSite(deps.database.db, deps.github),
      );
      return reply
        .code(200)
        .header("cache-control", "private, no-store")
        .send(await reader.read());
    },
  };
}

/** `GET /site/publication` (with `HEAD`) and `POST /site/rebuild`, as `owner`. */
export function siteRoutes(deps: SiteDeps): FastifyPluginAsync {
  return async (app) => {
    const handlers = siteHandlers(deps);
    app.get(
      "/site/publication",
      { config: { policy: "owner" } },
      handlers.publication,
    );
    app.post(
      "/site/rebuild",
      { config: { policy: "owner" } },
      handlers.rebuild,
    );
  };
}
