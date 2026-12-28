// Unpublish, Delete and the removal's texts (story 12.1): what one request
// sends, what each answer means, and that no answer but the API's `verified`
// ever reads as removed.
import {
  INCONCLUSIVE_CAUSES,
  REACHABLE_CAUSES,
  REMOVAL_REASONS,
  REMOVAL_REASON_STATUS,
  type ItemReferrer,
  type ProjectItem,
  type RemovalItem,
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
  nextDueCheck,
  removalChanges,
  removalMayChange,
  removalNeedsFollowing,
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

const requestedAt = "2026-12-24T10:00:00.000Z";
const checkedAt = "2026-12-24T11:00:00.000Z";
const takedownUrl =
  "https://github.com/o/r/blob/main/docs/operations.md#emergency-takedown";
const requested: RemovalItem = {
  id: "7",
  status: "requested",
  reason: "deploying",
  requestedAt,
};
const due: RemovalItem = { ...requested, reason: "check_due" };
const verified: RemovalItem = {
  id: "7",
  status: "verified",
  requestedAt,
  checkedAt,
};
const failed: RemovalItem = {
  id: "7",
  status: "failed",
  reason: "deployment_failed",
  requestedAt,
  takedownUrl,
  runUrl: "https://github.com/o/r/actions/runs/1",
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
  const every: RemovalItem[] = REMOVAL_REASONS.flatMap((reason) => {
    const base = {
      id: "7",
      status: REMOVAL_REASON_STATUS[reason],
      reason,
      requestedAt,
    };
    const causes =
      reason === "check_inconclusive"
        ? INCONCLUSIVE_CAUSES
        : reason === "still_reachable"
          ? REACHABLE_CAUSES
          : [];
    return causes.length === 0
      ? [base]
      : causes.map((cause) => ({ ...base, cause, checkedAt }));
  });

  it("says something of its own for every reason and cause", () => {
    const texts = every.map((entry) => removalText(entry).explanation);
    expect(new Set(texts).size).toBe(every.length);
    for (const text of texts) {
      expect(text).not.toMatch(/undefined|null|Invalid/);
      // Never a claim that the pages are gone.
      expect(text).toMatch(/publicly reachable|still|nothing has confirmed/);
    }
  });

  it("says that nothing repeats, and what to press, wherever only the Owner can go on", () => {
    for (const entry of every) {
      const text = removalText(entry);
      if (entry.checkedAt !== undefined) {
        expect(text.explanation).toContain(
          "Nothing is checked again on its own",
        );
        expect(text.explanation).toContain("Check again");
        expect(text.check).toBe(true);
      } else if (text.rebuild) {
        expect(text.explanation).toMatch(/press Rebuild site/i);
      }
      expect(text.assertive).toBe(entry.status === "failed");
    }
    // While the deployment runs, the check depends on this page being open.
    expect(removalText(requested).explanation).toContain(
      "Keep this page open in the foreground",
    );
    expect(removalText(due).explanation).toContain("press Check again");
  });

  it("an old copy in a cache: how long it can last, and that Rebuild does not help", () => {
    const text = removalText({
      ...failed,
      reason: "still_reachable",
      cause: "cached_copy",
      checkedAt,
      runUrl: undefined,
    });
    expect(text.explanation).toContain("up to about two weeks");
    expect(text.explanation).toContain("Rebuild site does not clear it");
    expect(text).toMatchObject({ rebuild: true, check: true });
  });

  it("a verified removal names its time and its limits; an unread one is never a failure or a success", () => {
    const text = removalText(verified);
    expect(text.label).toMatch(/^Removal check passed 24 Dec 2026, \d\d:00$/);
    expect(text.explanation).toContain("asked from one place");
    expect(text).toMatchObject({ rebuild: false, check: false });
    expect(removalText(null)).toMatchObject({
      status: null,
      label: "Status unavailable",
      rebuild: false,
      check: false,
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

it("a page that has stopped reading says so for a removal that could change, or was not read", () => {
  expect(removalNeedsFollowing(null)).toBe(true);
  expect(removalNeedsFollowing(requested)).toBe(true);
  for (const item of [due, verified, failed]) {
    expect(removalNeedsFollowing(item)).toBe(false);
  }
});

it("only a deployment under way changes the status on its own", () => {
  expect(removalMayChange(requested)).toBe(true);
  expect(removalMayChange({ reason: "deployment_unreadable" })).toBe(true);
  for (const item of [due, verified, failed]) {
    expect(removalMayChange(item)).toBe(false);
  }
});

describe("nextDueCheck", () => {
  it("sends each due check once, one at a time, and again after a later deployment", () => {
    const sent = new Set<string>();
    const other = { ...due, id: "8" };
    expect(nextDueCheck([requested, failed, verified], sent)).toBeNull();
    expect(nextDueCheck([due, other], sent)).toBe("7");
    sent.add("7");
    expect(nextDueCheck([due, other], sent)).toBe("8");
    sent.add("8");
    // Still due: the answer was lost. Not sent again by itself.
    expect(nextDueCheck([due, other], sent)).toBeNull();
    // Checked, or being deployed again; then due once more.
    expect(nextDueCheck([requested, other], sent)).toBeNull();
    expect(nextDueCheck([due, other], sent)).toBe("7");
  });
});
