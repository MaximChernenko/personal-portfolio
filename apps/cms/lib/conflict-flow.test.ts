import type { ProjectItem, ProjectSave, RichText } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import type { ApiResult } from "./api";
import {
  arrival,
  checkDiscard,
  clock,
  conflictMessage,
  describeRead,
  keepConsequence,
  reloadFailedMessage,
  runDiscard,
  runKeep,
  runLoad,
} from "./conflict-flow";
import type { ProjectForm } from "./project-form";
import { confirmedFrom, type Confirmed, type EditorApi } from "./save-flow";

type Call =
  | { readonly op: "read"; readonly id: string }
  | {
      readonly op: "save";
      readonly ifMatch: string;
      readonly payload: ProjectSave;
    }
  | { readonly op: "discard"; readonly ifMatch: string };

/** An API answering each call with the next scripted result for its kind. */
function scripted(answers: {
  read?: ApiResult<ProjectItem>[];
  save?: ApiResult<ProjectItem>[];
  discard?: ApiResult<ProjectItem>[];
}) {
  const calls: Call[] = [];
  const next = (queue: ApiResult<ProjectItem>[] | undefined, op: string) => {
    const answer = queue?.shift();
    if (answer === undefined) throw new Error(`unexpected ${op}`);
    return answer;
  };
  const api: EditorApi = {
    list: async () => {
      throw new Error("unexpected list");
    },
    create: async () => {
      throw new Error("unexpected create");
    },
    read: async (id) => {
      calls.push({ op: "read", id });
      return next(answers.read, "read");
    },
    save: async (_id, ifMatch, payload) => {
      calls.push({ op: "save", ifMatch, payload });
      return next(answers.save, "save");
    },
    publish: async () => {
      throw new Error("unexpected publish");
    },
    unpublish: async () => {
      throw new Error("unexpected unpublish");
    },
    remove: async () => {
      throw new Error("unexpected remove");
    },
    discard: async (_id, ifMatch) => {
      calls.push({ op: "discard", ifMatch });
      return next(answers.discard, "discard");
    },
  };
  return { api, calls };
}

const SAVED_AT = "2026-12-17T10:00:00.000Z";

const item = (
  content: ProjectSave,
  overrides: Partial<ProjectItem> = {},
): ProjectItem => ({
  id: "7",
  contentState: "published_with_pending_changes",
  ...content,
  savedAt: SAVED_AT,
  nda: { review: "none", confirmedAt: null },
  adrNumbers: {},
  ...overrides,
});
const ok = (data: ProjectItem, etag: string): ApiResult<ProjectItem> => ({
  kind: "ok",
  data,
  etag,
});
const stale = (
  reason: "saved_elsewhere" | "published" | "discarded" | "restored",
  etag: string | null = '"e.5"',
): ApiResult<ProjectItem> => ({
  kind: "stale",
  reason,
  savedAt: SAVED_AT,
  etag,
});
const UNAVAILABLE = { kind: "unavailable" } as const;

const SUMMARY: RichText = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "S" }] }],
};
const LOADED: ProjectSave = {
  body: { title: { en: "Loaded" }, summary: { en: SUMMARY } },
  governance: { evidenceLabel: "personal" },
};
const LIVE: ProjectSave = { body: { title: { en: "Live" } }, governance: {} };
const loaded: Confirmed = confirmedFrom(item(LOADED), '"e.1"');
const edited: ProjectForm = { ...loaded.form, "title-en": "Mine" };

describe("conflictMessage", () => {
  const time = clock(SAVED_AT);

  it("names each reason and when, and keeps the edits (EXPERIENCE copy)", () => {
    expect(conflictMessage("saved_elsewhere", SAVED_AT, true)).toBe(
      `This item was saved elsewhere at ${time}. Your edits are still here and were not saved.`,
    );
    expect(conflictMessage("published", SAVED_AT, true)).toBe(
      `This item was published at ${time}, after you started editing. Your edits are still here and were not saved.`,
    );
    expect(conflictMessage("discarded", SAVED_AT, true)).toBe(
      `The Pending Changes you were editing were discarded at ${time}. Your edits are still here and were not saved.`,
    );
    expect(conflictMessage("unpublished", SAVED_AT, true)).toBe(
      `This item was unpublished at ${time}. Your edits are still here and were not saved.`,
    );
    expect(conflictMessage("restored", SAVED_AT, true)).toBe(
      `This item was restored from a backup at ${time}. Your edits are still here and were not saved.`,
    );
  });

  it("without edits says the editor shows the current version", () => {
    expect(conflictMessage("restored", SAVED_AT, false)).toBe(
      `This item changed at ${time} (restored from a backup). The editor now shows the current version.`,
    );
    expect(conflictMessage("discarded", null, false)).toBe(
      "This item changed (discarded). The editor now shows the current version.",
    );
  });

  it("omits a missing time", () => {
    expect(conflictMessage("saved_elsewhere", null, true)).toBe(
      "This item was saved elsewhere. Your edits are still here and were not saved.",
    );
  });

  it("names Keep's consequence for each reason", () => {
    expect(keepConsequence("saved_elsewhere", SAVED_AT)).toBe(
      `Your version replaces the version saved at ${time}.`,
    );
    expect(keepConsequence("restored", null)).toBe(
      "Your version replaces the saved version.",
    );
    expect(keepConsequence("published", SAVED_AT)).toMatch(
      /saved as Pending Changes\. The published version stays live\.$/,
    );
    expect(keepConsequence("discarded", SAVED_AT)).toMatch(
      /saved as new Pending Changes\. The published version is unchanged\.$/,
    );
    expect(keepConsequence("unpublished", SAVED_AT)).toMatch(
      /stays unpublished\.$/,
    );
  });
});

describe("runKeep", () => {
  it("PUTs the whole editor version with the conflict's ETag only", async () => {
    const result = item({
      ...LOADED,
      body: { ...LOADED.body, title: { en: "Mine" } },
    });
    const { api, calls } = scripted({ save: [ok(result, '"e.6"')] });
    const outcome = await runKeep(
      { form: edited, confirmed: loaded, etag: '"e.5"' },
      api,
    );
    expect(calls).toEqual([
      {
        op: "save",
        ifMatch: '"e.5"',
        // Untouched units carry the loaded values (a replacement, no merge).
        payload: {
          body: { title: { en: "Mine" }, summary: { en: SUMMARY } },
          governance: { evidenceLabel: "personal" },
        },
      },
    ]);
    expect(outcome).toMatchObject({
      kind: "saved",
      confirmed: { etag: '"e.6"' },
      sent: edited,
    });
  });

  it("another 412 is a new conflict: one request, nothing retried", async () => {
    for (const reason of ["saved_elsewhere", "restored"] as const) {
      const { api, calls } = scripted({ save: [stale(reason, '"e.8"')] });
      expect(
        await runKeep({ form: edited, confirmed: loaded, etag: '"e.5"' }, api),
      ).toEqual({
        kind: "stale",
        reason,
        savedAt: SAVED_AT,
        etag: '"e.8"',
        unknown: null,
      });
      // No reconciliation read: a newer version is never adopted.
      expect(calls).toHaveLength(1);
    }
  });

  it("an unknown outcome becomes the 8.3 reconciliation state, with this ETag", async () => {
    const { api } = scripted({ save: [UNAVAILABLE] });
    expect(
      await runKeep({ form: edited, confirmed: loaded, etag: '"e.5"' }, api),
    ).toMatchObject({
      kind: "failed",
      unknown: { kind: "put", ifMatch: '"e.5"', sent: [{ form: edited }] },
    });
  });

  it("refusals write nothing and carry no unknown state", async () => {
    const cases: [ApiResult<ProjectItem>, object][] = [
      [{ kind: "unauthenticated" }, { kind: "expired", unknown: null }],
      [{ kind: "not_found" }, { kind: "not_found" }],
      [
        { kind: "rejected", status: 428, code: "precondition_required" },
        { kind: "failed", unknown: null },
      ],
      [
        { kind: "rejected", status: 503, code: "lock_timeout" },
        { kind: "failed", unknown: null },
      ],
    ];
    for (const [answer, expected] of cases) {
      const { api } = scripted({ save: [answer] });
      expect(
        await runKeep({ form: edited, confirmed: loaded, etag: '"e.5"' }, api),
        answer.kind,
      ).toMatchObject(expected);
    }
  });

  it("an invalid form is never sent", async () => {
    const { api, calls } = scripted({});
    expect(
      await runKeep(
        {
          form: { ...edited, "title-en": "x".repeat(201) },
          confirmed: loaded,
          etag: '"e.5"',
        },
        api,
      ),
    ).toMatchObject({ kind: "invalid", unknown: null });
    expect(calls).toEqual([]);
  });
});

describe("runLoad", () => {
  it("reads the current version, and never writes", async () => {
    const { api, calls } = scripted({ read: [ok(item(LIVE), '"e.5"')] });
    expect(await runLoad("7", api)).toMatchObject({
      kind: "loaded",
      confirmed: { etag: '"e.5"', content: LIVE },
    });
    expect(calls).toEqual([{ op: "read", id: "7" }]);
  });

  it("reports what a failed read means", async () => {
    const cases: [ApiResult<ProjectItem>, string][] = [
      [{ kind: "unauthenticated" }, "expired"],
      [{ kind: "not_found" }, "not_found"],
      [UNAVAILABLE, "failed"],
      // A body without an ETag cannot become the baseline.
      [{ kind: "ok", data: item(LIVE) }, "failed"],
    ];
    for (const [answer, kind] of cases) {
      const { api } = scripted({ read: [answer] });
      expect(await runLoad("7", api)).toEqual({ kind });
    }
  });
});

describe("runDiscard", () => {
  const live = item(LIVE, { contentState: "published", savedAt: null });

  it("POSTs once with the confirmed ETag and confirms the live revision", async () => {
    const { api, calls } = scripted({ discard: [ok(live, '"e.2"')] });
    expect(await runDiscard("7", '"e.1"', api)).toMatchObject({
      kind: "discarded",
      confirmed: { etag: '"e.2"', contentState: "published", content: LIVE },
    });
    expect(calls).toEqual([{ op: "discard", ifMatch: '"e.1"' }]);
  });

  it("a 412 is a conflict with its reason and ETag", async () => {
    const { api } = scripted({ discard: [stale("published")] });
    expect(await runDiscard("7", '"e.1"', api)).toEqual({
      kind: "stale",
      reason: "published",
      savedAt: SAVED_AT,
      etag: '"e.5"',
    });
  });

  it("known refusals wrote nothing", async () => {
    const cases: [ApiResult<ProjectItem>, object][] = [
      [{ kind: "unauthenticated" }, { kind: "expired", unknown: false }],
      [{ kind: "not_found" }, { kind: "not_found" }],
      [
        { kind: "rejected", status: 409, code: "conflict" },
        { kind: "refused" },
      ],
      [
        { kind: "rejected", status: 428, code: "precondition_required" },
        { kind: "refused" },
      ],
      [
        { kind: "rejected", status: 503, code: "lock_timeout" },
        { kind: "refused" },
      ],
    ];
    for (const [answer, expected] of cases) {
      const { api, calls } = scripted({ discard: [answer] });
      expect(await runDiscard("7", '"e.1"', api), answer.kind).toEqual(
        expected,
      );
      expect(calls).toHaveLength(1);
    }
  });

  describe("an unknown outcome is checked by one read, never repeated", () => {
    const check = async (read: ApiResult<ProjectItem>) => {
      const { api, calls } = scripted({ discard: [UNAVAILABLE], read: [read] });
      const outcome = await runDiscard("7", '"e.1"', api);
      expect(calls.filter((call) => call.op === "discard")).toHaveLength(1);
      return outcome;
    };

    it("same ETag: nothing changed", async () => {
      expect(await check(ok(item(LOADED), '"e.1"'))).toEqual({
        kind: "refused",
      });
    });

    it("Published with no Working Copy: it was discarded", async () => {
      expect(await check(ok(live, '"e.2"'))).toMatchObject({
        kind: "discarded",
        confirmed: { etag: '"e.2"', content: LIVE },
      });
    });

    it("anything else: a saved_elsewhere conflict with the read's ETag", async () => {
      expect(await check(ok(item(LIVE), '"e.3"'))).toMatchObject({
        kind: "stale",
        reason: "saved_elsewhere",
        savedAt: SAVED_AT,
        etag: '"e.3"',
        current: { etag: '"e.3"', content: LIVE },
      });
    });

    it("a failed read keeps the outcome unknown; a 401 too", async () => {
      expect(await check(UNAVAILABLE)).toEqual({ kind: "unknown" });
      expect(await check({ kind: "unauthenticated" })).toEqual({
        kind: "expired",
        unknown: true,
      });
    });
  });

  it("[Check again] only reads", async () => {
    const { api, calls } = scripted({ read: [ok(item(LOADED), '"e.1"')] });
    expect(await checkDiscard("7", '"e.1"', api)).toEqual({ kind: "refused" });
    expect(calls).toEqual([{ op: "read", id: "7" }]);
  });
});

describe("reloadFailedMessage", () => {
  it("says the item changed and could not be loaded, offering no Keep", () => {
    expect(reloadFailedMessage("discarded", SAVED_AT)).toBe(
      `This item changed at ${clock(SAVED_AT)} (discarded). Could not load the current version.`,
    );
  });
});

describe("arrival (an answer after the Owner may have typed, D2/D4)", () => {
  const next = confirmedFrom(item(LIVE), '"e.5"');

  it("replaces the form only when it still equals the snapshot", () => {
    expect(arrival({ ...edited }, edited, next, loaded)).toEqual({
      kind: "replace",
      confirmed: next,
    });
  });

  it("keeps edits typed meanwhile: the old If-Match stays, Keep gets the new ETag", () => {
    const typed = { ...edited, "title-en": "Mine, typed later" };
    expect(arrival(typed, edited, next, loaded)).toEqual({
      kind: "keep_edits",
      confirmed: { ...next, etag: '"e.1"' },
      etag: '"e.5"',
      base: loaded.form,
    });
  });
});

describe("describeRead", () => {
  const stale = {
    reason: "published",
    savedAt: SAVED_AT,
    etag: '"e.5"',
  } as const;

  it("keeps the 412's reason and time for the version it named", () => {
    const named = confirmedFrom(item(LIVE), '"e.5"');
    expect(describeRead(stale, named)).toEqual({
      reason: "published",
      savedAt: SAVED_AT,
    });
  });

  it("describes a newer version as saved elsewhere, at its own time", () => {
    const newer = confirmedFrom(
      item(LIVE, { savedAt: "2026-12-17T11:00:00.000Z" }),
      '"e.6"',
    );
    expect(describeRead(stale, newer)).toEqual({
      reason: "saved_elsewhere",
      savedAt: "2026-12-17T11:00:00.000Z",
    });
  });
});
