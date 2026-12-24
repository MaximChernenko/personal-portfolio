// The site-level status read (story 9.12): the per-process cache of the
// external reads, GitHub read only when an item needs the run, the served
// version re-read before a success could contradict it, and the response
// built from the record (run link from the id only). The database read is
// replaced; the integration test covers it.
import { removalItemSchema } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import type { Database } from "#api/adapters/db/client.js";
import type { GitHubPort, RunRead } from "#api/adapters/github.js";
import type {
  SiteVersionPort,
  SiteVersionRead,
} from "#api/adapters/site-version.js";
import type {
  PublicationRecord,
  RemovalRecord,
} from "#api/application/site-dispatch.js";
import { publicationReader } from "./site.js";

const TAKEDOWN =
  "https://github.com/owner/repo/blob/main/docs/operations.md#emergency-takedown";

const ITEM = {
  id: "3",
  liveContentVersion: 5n,
  publishedAt: "2026-12-19T10:00:00.000Z",
  slug: "sample",
};

function setup(options: {
  record: PublicationRecord;
  site: SiteVersionRead[];
  run?: RunRead[];
  cacheMs?: number;
}) {
  let clock = 0;
  const reads = { site: 0, run: 0 };
  const siteVersion: SiteVersionPort = {
    read: async () =>
      options.site[Math.min(reads.site++, options.site.length - 1)]!,
  };
  const runs = options.run ?? [];
  const github: GitHubPort = {
    dispatch: async () => ({ kind: "unknown", cause: "network" }),
    readRun: async () => runs[Math.min(reads.run++, runs.length - 1)]!,
    runUrl: (id) => `https://github.com/owner/repo/actions/runs/${id}`,
    takedownUrl: () => TAKEDOWN,
  };
  const reader = publicationReader(
    {
      database: {} as Database,
      github,
      siteVersion,
      publicSiteOrigin: "https://site.example",
      cacheMs: options.cacheMs ?? 10_000,
      now: () => clock,
    },
    async () => options.record,
  );
  return {
    reader,
    reads,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

const served = (contentVersion: number): SiteVersionRead => ({
  kind: "served",
  contentVersion,
  commit: "0".repeat(40),
});

const dispatched = {
  number: "12",
  contentVersion: 5n,
  outcome: "dispatched" as const,
  pendingExpired: false,
  sameEpoch: true,
  runId: "77",
};

describe("publicationReader", () => {
  it("answers Live from the served version without reading GitHub", async () => {
    const { reader, reads } = setup({
      record: { attempt: dispatched, items: [ITEM], removals: [] },
      site: [served(5)],
    });
    expect(await reader.read()).toEqual({
      publicOrigin: "https://site.example",
      items: [
        {
          id: "3",
          status: "live",
          publishedAt: ITEM.publishedAt,
          slug: "sample",
        },
      ],
      removals: [],
    });
    expect(reads).toEqual({ site: 1, run: 0 });
  });

  it("reuses the external reads within the cache window, then reads again", async () => {
    const { reader, reads, advance } = setup({
      record: { attempt: dispatched, items: [ITEM], removals: [] },
      site: [served(4)],
      run: [{ kind: "run", status: "in_progress", conclusion: null }],
    });
    await reader.read();
    await reader.read();
    expect(reads).toEqual({ site: 1, run: 1 });
    advance(10_000);
    expect((await reader.read()).items[0]?.status).toBe("deploying");
    expect(reads).toEqual({ site: 2, run: 2 });
  });

  it("never reports a stale status once the served version reaches L", async () => {
    const { reader, reads, advance } = setup({
      record: { attempt: dispatched, items: [ITEM], removals: [] },
      site: [served(4), served(5)],
      run: [
        { kind: "run", status: "in_progress", conclusion: null },
        { kind: "run", status: "completed", conclusion: "success" },
      ],
      cacheMs: 10_000,
    });
    expect((await reader.read()).items[0]?.status).toBe("deploying");
    advance(5_000);
    expect((await reader.read()).items[0]?.status).toBe("deploying");
    expect(reads).toEqual({ site: 1, run: 1 });
    advance(5_000);
    // Both entries expired: the fresh site read says Live, GitHub unread.
    expect((await reader.read()).items[0]?.status).toBe("live");
    expect(reads.site).toBe(2);
  });

  it("forces a fresh site read when only the run is new", async () => {
    let siteReads = 0;
    const record = { attempt: dispatched, items: [ITEM], removals: [] };
    const sites = [served(4), served(5)];
    const runs: RunRead[] = [
      { kind: "run", status: "completed", conclusion: "success" },
    ];
    const reader = publicationReader(
      {
        database: {} as Database,
        github: {
          dispatch: async () => ({ kind: "unknown", cause: "network" }),
          readRun: async () => runs[0]!,
          runUrl: (id) => `https://github.com/owner/repo/actions/runs/${id}`,
          takedownUrl: () => TAKEDOWN,
        },
        siteVersion: { read: async () => sites[Math.min(siteReads++, 1)]! },
        publicSiteOrigin: "https://site.example",
        cacheMs: 10_000,
        now: () => 0,
      },
      async () => record,
    );
    // First read: the site is read fresh (4), the run says success: the
    // contradiction is reported from a fresh value (D4).
    expect((await reader.read()).items[0]?.status).toBe("status_unavailable");
    // Second read: the cached 4 is not trusted against the success.
    expect((await reader.read()).items[0]?.status).toBe("live");
    expect(siteReads).toBe(2);
  });

  it("forces at most one site read per run read in a lasting contradiction", async () => {
    const { reader, reads, advance } = setup({
      record: { attempt: dispatched, items: [ITEM], removals: [] },
      site: [served(4)],
      run: [{ kind: "run", status: "completed", conclusion: "success" }],
    });
    expect((await reader.read()).items[0]?.status).toBe("status_unavailable");
    expect(reads).toEqual({ site: 1, run: 1 });
    // The site value predates the run read: read once more, still 4.
    expect((await reader.read()).items[0]?.status).toBe("status_unavailable");
    expect(reads).toEqual({ site: 2, run: 1 });
    // Both cached, the site read the newer: the cache holds.
    advance(5_000);
    expect((await reader.read()).items[0]?.status).toBe("status_unavailable");
    expect(reads).toEqual({ site: 2, run: 1 });
  });

  it("links a failed run by its id and shows the unconfirmed dispatch", async () => {
    const failed = setup({
      record: { attempt: dispatched, items: [ITEM], removals: [] },
      site: [served(4)],
      run: [{ kind: "run", status: "completed", conclusion: "failure" }],
    });
    expect((await failed.reader.read()).items[0]).toEqual({
      id: "3",
      status: "deployment_failed",
      publishedAt: ITEM.publishedAt,
      slug: "sample",
      runUrl: "https://github.com/owner/repo/actions/runs/77",
    });
    const unknown = setup({
      record: {
        attempt: { ...dispatched, outcome: "unknown", runId: null },
        items: [ITEM],
        removals: [],
      },
      site: [served(4)],
    });
    expect((await unknown.reader.read()).items[0]).toEqual({
      id: "3",
      status: "status_unavailable",
      reason: "dispatch_unconfirmed",
      publishedAt: ITEM.publishedAt,
      slug: "sample",
    });
    expect(unknown.reads.run).toBe(0);
  });

  it("answers an empty list without reading GitHub", async () => {
    const { reader, reads } = setup({
      record: { attempt: dispatched, items: [], removals: [] },
      site: [served(0)],
    });
    expect((await reader.read()).items).toEqual([]);
    expect(reads.run).toBe(0);
  });

  describe("removals (story 12.1)", () => {
    const REMOVAL: RemovalRecord = {
      id: "9",
      contentVersion: 5n,
      requestedAt: "2026-12-24T10:00:00.000Z",
      check: null,
    };
    const { id, requestedAt } = REMOVAL;
    const at = "2026-12-24T11:00:00.000Z";
    const removalWith = async (
      record: Partial<PublicationRecord>,
      run: RunRead[] = [],
    ) => {
      const { reader, reads } = setup({
        record: {
          attempt: dispatched,
          items: [],
          removals: [REMOVAL],
          ...record,
        },
        site: [served(5)],
        run,
      });
      const [removal] = (await reader.read()).removals;
      expect(removalItemSchema.safeParse(removal).success).toBe(true);
      return { removal, reads };
    };

    it("a successful run and a served newer version only make a check due, never verified", async () => {
      const { removal, reads } = await removalWith({}, [
        { kind: "run", status: "completed", conclusion: "success" },
      ]);
      expect(removal).toEqual({
        id,
        status: "requested",
        reason: "check_due",
        requestedAt,
      });
      expect(reads.run).toBe(1);
    });

    it("a failed run: failed, with the run and the takedown procedure", async () => {
      const { removal } = await removalWith({}, [
        { kind: "run", status: "completed", conclusion: "failure" },
      ]);
      expect(removal).toEqual({
        id,
        status: "failed",
        reason: "deployment_failed",
        requestedAt,
        takedownUrl: TAKEDOWN,
        runUrl: "https://github.com/owner/repo/actions/runs/77",
      });
    });

    it("a refused dispatch: failed without a run; an earlier attempt: not started, GitHub unread", async () => {
      const refused = await removalWith({
        attempt: { ...dispatched, outcome: "failed", runId: null },
      });
      expect(refused.removal).toEqual({
        id,
        status: "failed",
        reason: "dispatch_refused",
        requestedAt,
        takedownUrl: TAKEDOWN,
      });
      const earlier = await removalWith({
        attempt: { ...dispatched, contentVersion: 4n },
      });
      expect(earlier.removal).toEqual({
        id,
        status: "requested",
        reason: "not_started",
        requestedAt,
      });
      expect(earlier.reads.run).toBe(0);
    });

    it("a recorded check: its result, cause and time, without reading GitHub", async () => {
      const removed = await removalWith({
        removals: [
          { ...REMOVAL, check: { result: "removed", at, attempt: "3" } },
        ],
      });
      expect(removed.removal).toEqual({
        id,
        status: "verified",
        requestedAt,
        checkedAt: at,
      });
      const cached = await removalWith({
        removals: [
          {
            ...REMOVAL,
            check: {
              result: "reachable",
              cause: "cached_copy",
              at,
              attempt: "12",
            },
          },
        ],
      });
      expect(cached.removal).toEqual({
        id,
        status: "failed",
        reason: "still_reachable",
        cause: "cached_copy",
        requestedAt,
        checkedAt: at,
        takedownUrl: TAKEDOWN,
      });
      for (const { reads } of [removed, cached]) expect(reads.run).toBe(0);
    });
  });
});
