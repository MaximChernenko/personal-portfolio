// Unpublish, Delete and the removal's texts (story 12.1): what one request
// sends, what each answer means, and that no answer but the API's `verified`
// ever reads as removed.
import type {
  ItemReferrer,
  ProjectItem,
  RemovalItem,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import type { ApiResult } from "./api";
import {
  BLOCKED_COPY,
  blockedBody,
  checkDelete,
  checkUnpublish,
  DELETE_COPY,
  itemActions,
  referrerPath,
  referrerText,
  REMOVAL_COPY,
  removalChanges,
  removalText,
  runDelete,
  runUnpublish,
  UNPUBLISH_COPY,
} from "./removal-flow";

const item = (overrides: Partial<ProjectItem> = {}): ProjectItem => ({
  id: "7",
  contentState: "unpublished",
  body: { title: { en: "A" } },
  governance: {},
  savedAt: "2026-12-24T10:00:00.000Z",
  nda: { review: "none", confirmedAt: null },
  adrNumbers: {},
  ...overrides,
});
const ok = (data: ProjectItem, etag: string): ApiResult<ProjectItem> => ({
  kind: "ok",
  data,
  etag,
});
const PROFILE: ItemReferrer = {
  id: "1",
  type: "profile",
  contentState: "published",
  slots: ["live"],
};
const rejected = (
  code: "conflict" | "removal_unverified" | "item_referenced" | "lock_timeout",
  more: object = {},
) =>
  ({
    kind: "rejected",
    status: code === "lock_timeout" ? 503 : 409,
    code,
    ...more,
  }) as const;
const UNAVAILABLE = { kind: "unavailable" } as const;

/** One write answer, then (after a lost one) one read answer. */
function scripted(
  write: ApiResult<ProjectItem> | ApiResult<null>,
  read?: ApiResult<ProjectItem>,
) {
  const calls: string[] = [];
  return {
    calls,
    api: {
      unpublish: async (id: string, ifMatch: string) => {
        calls.push(`unpublish ${id} ${ifMatch}`);
        return write as ApiResult<ProjectItem>;
      },
      remove: async (id: string, ifMatch: string) => {
        calls.push(`remove ${id} ${ifMatch}`);
        return write as ApiResult<null>;
      },
      read: async (id: string) => {
        calls.push(`read ${id}`);
        if (read === undefined) throw new Error("unexpected read");
        return read;
      },
    },
  };
}

describe("runUnpublish", () => {
  it("sends one request with the shown version and confirms its answer", async () => {
    const { api, calls } = scripted(ok(item(), '"e.2"'));
    expect(await runUnpublish("7", '"e.1"', api)).toMatchObject({
      kind: "unpublished",
      confirmed: { etag: '"e.2"', contentState: "unpublished" },
    });
    expect(calls).toEqual(['unpublish 7 "e.1"']);
  });

  it("reads once after a lost answer, and never sends it again", async () => {
    const cases: [ApiResult<ProjectItem>, object][] = [
      [ok(item(), '"e.2"'), { kind: "unpublished" }],
      [
        ok(item({ contentState: "published" }), '"e.1"'),
        { kind: "refused", message: UNPUBLISH_COPY.refused },
      ],
      [
        ok(item({ contentState: "published" }), '"e.2"'),
        { kind: "stale", reason: "saved_elsewhere", etag: '"e.2"' },
      ],
      [UNAVAILABLE, { kind: "unknown" }],
      [{ kind: "unauthenticated" }, { kind: "expired" }],
      [{ kind: "not_found" }, { kind: "not_found" }],
    ];
    for (const [read, expected] of cases) {
      const { api, calls } = scripted(UNAVAILABLE, read);
      expect(await runUnpublish("7", '"e.1"', api)).toMatchObject(expected);
      expect(calls).toEqual(['unpublish 7 "e.1"', "read 7"]);
      expect(await checkUnpublish("7", '"e.1"', api)).toMatchObject(expected);
    }
  });

  it("maps each refusal; nothing changed in any of them", async () => {
    const cases: [ApiResult<ProjectItem>, object][] = [
      [
        rejected("item_referenced", { referrers: [PROFILE] }),
        { kind: "blocked", referrers: [PROFILE] },
      ],
      [
        rejected("item_referenced"),
        { kind: "refused", message: UNPUBLISH_COPY.refused },
      ],
      [
        rejected("conflict"),
        { kind: "refused", message: UNPUBLISH_COPY.notPublished },
      ],
      [
        rejected("lock_timeout"),
        { kind: "refused", message: UNPUBLISH_COPY.refused },
      ],
      [
        { kind: "stale", reason: "published", savedAt: null, etag: '"e.3"' },
        { kind: "stale", reason: "published", savedAt: null, etag: '"e.3"' },
      ],
      [{ kind: "unauthenticated" }, { kind: "expired" }],
      [{ kind: "not_found" }, { kind: "not_found" }],
    ];
    for (const [answer, expected] of cases) {
      const { api, calls } = scripted(answer);
      expect(await runUnpublish("7", '"e.1"', api)).toEqual(expected);
      expect(calls).toHaveLength(1);
    }
  });
});

describe("runDelete", () => {
  it("is deleted by the 204, and when the item is already gone", async () => {
    for (const answer of [
      { kind: "ok", data: null },
      { kind: "not_found" },
    ] as const) {
      const { api, calls } = scripted(answer);
      expect(await runDelete("7", '"e.1"', api)).toEqual({ kind: "deleted" });
      expect(calls).toEqual(['remove 7 "e.1"']);
    }
  });

  it("after a lost answer one read decides", async () => {
    const cases: [ApiResult<ProjectItem>, object][] = [
      [{ kind: "not_found" }, { kind: "deleted" }],
      [ok(item(), '"e.1"'), { kind: "refused", message: DELETE_COPY.refused }],
      [ok(item(), '"e.2"'), { kind: "stale", reason: "saved_elsewhere" }],
      [UNAVAILABLE, { kind: "unknown" }],
    ];
    for (const [read, expected] of cases) {
      const { api, calls } = scripted(UNAVAILABLE, read);
      expect(await runDelete("7", '"e.1"', api)).toMatchObject(expected);
      expect(calls).toEqual(['remove 7 "e.1"', "read 7"]);
      expect(await checkDelete("7", '"e.1"', api)).toMatchObject(expected);
    }
  });

  it("says why it was refused", async () => {
    const messageFor = async (
      code: "conflict" | "removal_unverified" | "lock_timeout",
    ) => {
      const outcome = await runDelete(
        "7",
        '"e.1"',
        scripted(rejected(code)).api,
      );
      return outcome.kind === "refused" ? outcome.message : outcome.kind;
    };
    expect(await messageFor("removal_unverified")).toContain(
      DELETE_COPY.unverified,
    );
    expect(await messageFor("conflict")).toContain(DELETE_COPY.published);
    expect(await messageFor("lock_timeout")).toBe(DELETE_COPY.refused);
    expect(
      await runDelete(
        "7",
        '"e.1"',
        scripted(rejected("item_referenced", { referrers: [PROFILE] })).api,
      ),
    ).toEqual({ kind: "blocked", referrers: [PROFILE] });
  });
});

const requested: RemovalItem = {
  id: "7",
  status: "requested",
  requestedAt: "2026-12-24T10:00:00.000Z",
};
const verified: RemovalItem = {
  ...requested,
  status: "verified",
  verifiedAt: "2026-12-24T11:00:00.000Z",
};
const failed: RemovalItem = {
  ...requested,
  status: "failed",
  takedownUrl:
    "https://github.com/o/r/blob/main/docs/operations.md#emergency-takedown",
};

describe("itemActions", () => {
  const actions = (
    contentState: ProjectItem["contentState"],
    removal?: RemovalItem,
    busy = false,
  ) => itemActions({ contentState, removal, busy });
  const available = { kind: "available" };

  it("follows the State × action matrix", () => {
    expect(actions("draft")).toEqual({ unpublish: null, delete: available });
    for (const state of [
      "published",
      "published_with_pending_changes",
    ] as const) {
      expect(actions(state)).toEqual({
        unpublish: available,
        delete: { kind: "unavailable", reason: DELETE_COPY.published },
      });
    }
  });

  it("Delete of an Unpublished project waits for the verified removal; the API decides while it is unknown", () => {
    for (const removal of [requested, failed]) {
      expect(actions("unpublished", removal).delete).toEqual({
        kind: "unavailable",
        reason: DELETE_COPY.unverified,
      });
    }
    expect(actions("unpublished", verified).delete).toEqual(available);
    expect(actions("unpublished").delete).toEqual(available);
    expect(actions("unpublished").unpublish).toBeNull();
  });

  it("nothing starts while another request runs", () => {
    const busy = { kind: "unavailable", reason: "" };
    expect(actions("published", undefined, true).unpublish).toEqual(busy);
    expect(actions("draft", undefined, true).delete).toEqual(busy);
  });
});

describe("removalText", () => {
  it("says reachable until verified, and why nothing is on its way", () => {
    expect(removalText(requested)).toMatchObject({
      label: "Removal requested — still publicly reachable",
      rebuild: false,
      assertive: false,
    });
    expect(removalText({ ...requested, reason: "not_started" })).toMatchObject({
      explanation: REMOVAL_COPY.notStarted,
      rebuild: true,
    });
    expect(
      removalText({ ...requested, reason: "dispatch_unconfirmed" }),
    ).toMatchObject({ explanation: REMOVAL_COPY.unconfirmed, rebuild: true });
    expect(removalText(failed)).toMatchObject({
      label: "Removal failed — act now",
      rebuild: true,
      assertive: true,
    });
  });

  it("a verified removal names its time and its limits; an unread one is never a failure or a success", () => {
    const text = removalText(verified);
    expect(text.label).toMatch(/^Removed — verified 24 Dec 2026, \d\d:00$/);
    expect(text.explanation).toContain("Copies cached elsewhere");
    expect(removalText(null)).toMatchObject({
      status: null,
      label: "Status unavailable",
      rebuild: false,
      assertive: false,
    });
  });

  it("announces what changed between two reads only", () => {
    expect(removalChanges([requested], [failed], ["7"])).toEqual([
      { id: "7", text: { label: "Removal failed — act now", assertive: true } },
    ]);
    expect(removalChanges([requested], [requested], ["7"])).toEqual([]);
    expect(removalChanges([], [requested], ["7"])).toEqual([]);
    expect(removalChanges([requested], null, ["7"])).toEqual([
      { id: "7", text: { label: "Status unavailable", assertive: false } },
    ]);
    expect(removalChanges([requested], [failed], [])).toEqual([]);
  });
});

it("the blocked dialog says which version refers to the project and what ends it", () => {
  const draft: ItemReferrer = { ...PROFILE, slots: ["working"] };
  expect(referrerText(PROFILE)).toContain("published version");
  expect(referrerText(draft)).toContain("saved draft");
  expect(referrerText({ slots: ["live", "working"] })).toMatch(
    /published version and its saved draft/,
  );
  expect(blockedBody([PROFILE])).toBe(BLOCKED_COPY.body);
  expect(blockedBody([draft])).toBe(BLOCKED_COPY.draftBody);
  expect(referrerPath(PROFILE)).toBe("/profile/");
  expect(referrerPath({ ...PROFILE, type: "project", id: "9" })).toBe(
    "/projects/edit/?id=9",
  );
});
