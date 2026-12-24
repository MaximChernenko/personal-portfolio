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
// - `POST /api/site/removals/:id/check` (no body read; story 12.1): one check
//   from outside of an Unpublished item's removal, then the same body. It runs
//   inside the request, for up to 60 s, and only when the last deployment that
//   leaves the item out has succeeded: `deploy-site` succeeds only after it
//   deleted the older deployments and purged the cache. The request names the
//   item; the addresses, the origin and the result are the API's own.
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
import {
  contentItemIdSchema,
  type PublicationItem,
  type RemovalItem,
  type SitePublication,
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
  readRemovalTarget,
  recordRemovalCheck,
} from "#api/application/removal-check.js";
import {
  dispatchSite,
  readPublicationRecord,
  type PublicationRecord,
} from "#api/application/site-dispatch.js";
import {
  coversRemoval,
  deriveRemoval,
  removalNeedsRun,
  type CheckOutcome,
} from "#api/domain/removal.js";
import {
  checkRemoval,
  type Ask,
  type CheckClock,
  type CheckLimits,
} from "#api/domain/removal-check.js";
import {
  deriveVisibility,
  needsRun,
  type RunState,
} from "#api/domain/visibility.js";

import { sendProblem } from "./problem.js";

/** How long the external reads are reused, per process (plan Code Map). */
export const EXTERNAL_CACHE_MS = 10_000;

export interface SiteDeps {
  readonly database: Database;
  readonly github: GitHubPort;
  readonly siteVersion: SiteVersionPort;
  /** PUBLIC_SITE_ORIGIN: View live page's origin, sent to the CMS. */
  readonly publicSiteOrigin: string;
  /** One anonymous question to the public site (story 12.1). */
  readonly askSite: Ask;
  /** For tests: shorter pauses than the approved limits. */
  readonly checkLimits?: CheckLimits;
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
  }: Omit<SiteDeps, "askSite" | "checkLimits">,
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
        const { check } = removal;
        return {
          id: removal.id,
          ...view,
          requestedAt: removal.requestedAt,
          ...(check !== null &&
          (view.status === "verified" || view.cause !== undefined)
            ? { checkedAt: check.at }
            : {}),
          ...(view.status === "failed"
            ? { takedownUrl: github.takedownUrl() }
            : {}),
          ...(view.reason === "deployment_failed" && runId !== null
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

/**
 * Checks one removal and records the result; `true` once it is settled, also
 * when it was verified already or its result was dropped because something
 * newer decides now. `false`, with nothing asked, when no check may start: the
 * item has no removal, or the last deployment that leaves it out has not
 * succeeded, or cannot be read. Both external facts are read fresh.
 * The log names the item, the result and its cause, never an address.
 */
async function runRemovalCheck(
  { database, github, siteVersion, askSite, checkLimits }: SiteDeps,
  id: string,
  log: FastifyBaseLogger,
): Promise<boolean> {
  const { attempt, removals } = await readPublicationRecord(database.db);
  const removal = removals.find((entry) => entry.id === id);
  if (removal?.check?.result === "removed") return true;
  if (
    removal === undefined ||
    !coversRemoval(attempt, removal) ||
    attempt.outcome !== "dispatched" ||
    attempt.runId === null
  ) {
    return false;
  }
  const run = await github.readRun(attempt.runId);
  if (
    run.kind !== "run" ||
    run.status !== "completed" ||
    run.conclusion !== "success"
  ) {
    return false;
  }
  const target = await readRemovalTarget(database.db, id);
  if (
    target === undefined ||
    BigInt(target.contentVersion) !== removal.contentVersion
  ) {
    return false;
  }
  // The run verified it; read again, so a site moved back since is not asked.
  const site = await siteVersion.read();
  const outcome: CheckOutcome =
    site.kind === "served" &&
    BigInt(site.contentVersion) >= removal.contentVersion
      ? await checkRemoval(target.paths, askSite, CHECK_CLOCK, checkLimits)
      : { result: "inconclusive", cause: "site_version" };
  const recorded = await recordRemovalCheck(
    database.db,
    id,
    { contentVersion: target.contentVersion, attempt: attempt.number },
    outcome,
  );
  log.info(
    {
      itemId: id,
      checkResult: outcome.result,
      ...(outcome.result === "removed" ? {} : { checkCause: outcome.cause }),
      checkedAddresses: target.paths.length,
      checkRecorded: recorded,
    },
    "removal check",
  );
  return true;
}

const CHECK_CLOCK: CheckClock = {
  now: () => performance.now(),
  pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export interface SiteHandlers {
  /** `GET …/site/publication`: 200 with `SitePublication`, `no-store`. */
  readonly publication: RouteHandlerMethod;
  /**
   * `POST …/site/rebuild`, no body read: one dispatch attempt, then 200 with
   * `SitePublication`. A database error before the dispatch (503
   * `lock_timeout`, 500) dispatched nothing.
   */
  readonly rebuild: RouteHandlerMethod;
  /**
   * `POST …/site/removals/:id/check`, no body read: 200 with
   * `SitePublication` after the check, 409 `conflict` when none may start, so
   * nothing was checked, 404 for a malformed id. Requests for one item share one running check.
   */
  readonly checkRemoval: RouteHandlerMethod;
}

export function siteHandlers(deps: SiteDeps): SiteHandlers {
  const reader = publicationReader(deps);
  const checks = new Map<string, Promise<boolean>>();
  return {
    checkRemoval: async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      let check = checks.get(id);
      if (check === undefined) {
        check = runRemovalCheck(deps, id, request.log).finally(() =>
          checks.delete(id),
        );
        checks.set(id, check);
      }
      if (!(await check)) return sendProblem(reply, "conflict");
      return reply
        .code(200)
        .header("cache-control", "private, no-store")
        .send(await reader.read());
    },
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

/**
 * `GET /site/publication` (with `HEAD`), `POST /site/rebuild` and
 * `POST /site/removals/:id/check`, as `owner`.
 */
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
    app.post(
      "/site/removals/:id/check",
      { config: { policy: "owner" } },
      handlers.checkRemoval,
    );
  };
}
