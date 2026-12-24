import {
  confirmsNdaChecklist,
  NDA_CHECKLIST,
  type NdaConfirmation,
} from "@portfolio/contracts";
import type {
  ItemNda,
  ProjectItem,
  ProjectSave,
  PublicationItem,
  RichText,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import type { ApiResult } from "./api";
import {
  checkPublish,
  checkPublishable,
  confirmationOf,
  incompleteText,
  livePageUrl,
  liveText,
  ndaStateLine,
  NO_TICKS,
  openItems,
  POLL_INTERVAL_MS,
  POLL_LIMIT_MS,
  progressText,
  publishAction,
  publishLabel,
  PUBLISH_COPY,
  publishSummaryTitle,
  runPublish,
  shouldPoll,
  statusChanges,
  statusText,
  tick,
  tickedFor,
  UNCONFIRMED_EXPLANATION,
  unavailableReasons,
  VISIBILITY_EXPLANATION,
} from "./publish-flow";
import { GENERIC_FIELD_MESSAGE } from "./project-form";

const doc = (text: string): RichText => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const READY: ProjectSave = {
  body: {
    title: { en: "Ready" },
    summary: { en: doc("Summary") },
    role: { en: doc("Role") },
    keyOutcomes: { en: doc("Outcomes") },
  },
  governance: { evidenceLabel: "personal" },
};

const item = (overrides: Partial<ProjectItem> = {}): ProjectItem => ({
  id: "7",
  contentState: "published",
  ...READY,
  savedAt: null,
  nda: { review: "none", confirmedAt: null },
  adrNumbers: {},
  ...overrides,
});

/** One scripted answer per call; records the calls. */
function scripted(answers: {
  publish?: ApiResult<ProjectItem>[];
  read?: ApiResult<ProjectItem>[];
}) {
  const calls: string[] = [];
  const next = (queue: ApiResult<ProjectItem>[] | undefined, op: string) => {
    const answer = queue?.shift();
    if (answer === undefined) throw new Error(`unexpected ${op}`);
    return answer;
  };
  return {
    calls,
    api: {
      publish: async (
        id: string,
        ifMatch: string,
        ndaConfirmation?: NdaConfirmation,
      ) => {
        const items = ndaConfirmation?.confirmedItems.length;
        calls.push(
          `publish ${id} ${ifMatch}${items === undefined ? "" : ` with ${items}`}`,
        );
        return next(answers.publish, "publish");
      },
      read: async (id: string) => {
        calls.push(`read ${id}`);
        return next(answers.read, "read");
      },
    },
  };
}

describe("publishAction (gate 1)", () => {
  const base = {
    id: "7",
    contentState: "draft",
    dirty: false,
    unknownSave: false,
    busy: false,
  } as const;

  it("reviews a saved Draft or Pending Changes", () => {
    expect(publishAction(base)).toEqual({ kind: "review" });
    expect(
      publishAction({
        ...base,
        contentState: "published_with_pending_changes",
      }),
    ).toEqual({ kind: "review" });
  });

  it("asks to save first with unsaved changes or an unknown Save, never publishing them", () => {
    expect(publishAction({ ...base, dirty: true })).toEqual({ kind: "ask" });
    expect(publishAction({ ...base, unknownSave: true })).toEqual({
      kind: "ask",
    });
    // A new Project with edits: its first Save creates it, then the review.
    expect(publishAction({ ...base, id: null, dirty: true })).toEqual({
      kind: "ask",
    });
  });

  it("is unavailable with its reason when there is nothing to publish", () => {
    expect(publishAction({ ...base, id: null })).toEqual({
      kind: "unavailable",
      reason: PUBLISH_COPY.neverSaved,
    });
    expect(publishAction({ ...base, contentState: "published" })).toEqual({
      kind: "unavailable",
      reason: PUBLISH_COPY.nothingToPublish,
    });
    expect(publishAction({ ...base, busy: true, dirty: true })).toEqual({
      kind: "unavailable",
      reason: "",
    });
  });

  it("labels the button by Content State", () => {
    expect(publishLabel("draft")).toBe("Publish");
    expect(publishLabel("published_with_pending_changes")).toBe(
      "Publish changes",
    );
  });

  it("merges the reasons Preview and Publish share", () => {
    const known = { previewNeverSaved: "P never", previewPublished: "P pub" };
    expect(unavailableReasons("P never", PUBLISH_COPY.neverSaved, known)).toBe(
      "Save the project to preview or publish it.",
    );
    expect(
      unavailableReasons("P pub", PUBLISH_COPY.nothingToPublish, known),
    ).toBe(
      "Nothing to preview or publish: the published version matches your saved version.",
    );
    expect(unavailableReasons("P never", "", known)).toBe("P never");
    expect(unavailableReasons("", "", known)).toBe("");
  });
});

describe("checkPublishable (gate 2)", () => {
  it("passes a publish-ready saved version", () => {
    expect(checkPublishable(READY)).toEqual([]);
  });

  it("names each missing English field and the Evidence Label", () => {
    expect(checkPublishable({ body: {}, governance: {} })).toEqual([
      { field: "title-en", message: "Required in English to publish." },
      { field: "summary-en", message: "Required in English to publish." },
      { field: "role-en", message: "Required in English to publish." },
      { field: "keyOutcomes-en", message: "Required in English to publish." },
      {
        field: "evidenceLabel",
        message: "Choose an Evidence label to publish.",
      },
    ]);
  });

  it("titles the summary for Publish", () => {
    expect(publishSummaryTitle(1)).toBe("Fix 1 field before publishing");
    expect(publishSummaryTitle(5)).toBe("Fix 5 fields before publishing");
  });
});

describe("runPublish (gate 4)", () => {
  it("sends one Publish with the reviewed ETag and confirms the answer", async () => {
    const published = item();
    const { api, calls } = scripted({
      publish: [{ kind: "ok", data: published, etag: '"e2"' }],
    });
    const outcome = await runPublish("7", '"e1"', api);
    expect(outcome).toMatchObject({
      kind: "published",
      confirmed: { id: "7", etag: '"e2"', contentState: "published" },
    });
    expect(calls).toEqual(['publish 7 "e1"']);
  });

  it("re-reads the item after a lost answer and shows its actual state, without publishing again", async () => {
    const { api, calls } = scripted({
      publish: [{ kind: "unavailable" }],
      read: [{ kind: "ok", data: item(), etag: '"e2"' }],
    });
    expect(await runPublish("7", '"e1"', api)).toMatchObject({
      kind: "reread",
      confirmed: { contentState: "published", etag: '"e2"' },
    });
    expect(calls).toEqual(['publish 7 "e1"', "read 7"]);
  });

  it("stays unresolved when neither answer arrives", async () => {
    const { api, calls } = scripted({
      publish: [{ kind: "unavailable" }],
      read: [{ kind: "unavailable" }],
    });
    expect(await runPublish("7", '"e1"', api)).toEqual({ kind: "unresolved" });
    expect(calls).toHaveLength(2);
    // [Check again] reads only.
    const again = scripted({
      read: [
        {
          kind: "ok",
          data: item({
            contentState: "draft",
            savedAt: "2026-12-19T10:00:00.000Z",
          }),
          etag: '"e1"',
        },
      ],
    });
    expect(await checkPublish("7", again.api)).toMatchObject({
      kind: "reread",
      confirmed: { contentState: "draft" },
    });
    expect(again.calls).toEqual(["read 7"]);
  });

  it("maps each refusal; nothing is retried", async () => {
    const cases: [ApiResult<ProjectItem>, unknown][] = [
      [
        { kind: "rejected", status: 409, code: "nda_publish_blocked" },
        {
          kind: "refused",
          message: PUBLISH_COPY.ndaBlocked,
          ndaBlocked: true,
        },
      ],
      [
        { kind: "rejected", status: 409, code: "conflict" },
        {
          kind: "refused",
          message: `${PUBLISH_COPY.refused} ${PUBLISH_COPY.nothingToPublish}`,
        },
      ],
      [
        { kind: "rejected", status: 503, code: "lock_timeout" },
        { kind: "refused", message: PUBLISH_COPY.refused },
      ],
      [
        {
          kind: "stale",
          reason: "published",
          savedAt: "2026-12-19T10:00:00.000Z",
          etag: '"e9"',
        },
        {
          kind: "stale",
          reason: "published",
          savedAt: "2026-12-19T10:00:00.000Z",
          etag: '"e9"',
        },
      ],
      [{ kind: "unauthenticated" }, { kind: "expired" }],
      [{ kind: "not_found" }, { kind: "not_found" }],
      [
        {
          kind: "invalid",
          errors: [
            {
              path: ["body", "title", "en"],
              message: "Required in English for Publish.",
            },
          ],
        },
        {
          kind: "invalid",
          issues: [
            { field: "title-en", message: "Required in English to publish." },
          ],
        },
      ],
      [
        { kind: "invalid", errors: [] },
        {
          kind: "invalid",
          issues: [{ field: null, message: GENERIC_FIELD_MESSAGE }],
        },
      ],
    ];
    for (const [answer, expected] of cases) {
      const { api, calls } = scripted({ publish: [answer] });
      expect(await runPublish("7", '"e1"', api)).toEqual(expected);
      expect(calls).toEqual(['publish 7 "e1"']);
    }
  });
});

describe("the NDA checklist's ticks (story 16.1)", () => {
  const ALL = NDA_CHECKLIST.map(({ id }) => id);
  const ticks = (items: readonly string[], etag = '"e1"') =>
    items.reduce((all, id) => tick(all, etag, id, true), NO_TICKS);

  it("start open, close one by one, and can be opened again", () => {
    expect(openItems(tickedFor(NO_TICKS, '"e1"'))).toEqual(ALL);
    const two = ticks([ALL[3]!, ALL[0]!]);
    expect(openItems(tickedFor(two, '"e1"'))).toEqual(
      ALL.filter((_, index) => index !== 0 && index !== 3),
    );
    expect(progressText(tickedFor(two, '"e1"'))).toBe("2 of 8 confirmed");
    expect(incompleteText(6)).toBe("Confirm all 8 items – 6 left");
    const one = tick(two, '"e1"', ALL[0]!, false);
    expect(tickedFor(one, '"e1"')).toEqual([ALL[3]]);
    // Ticking twice is one tick.
    expect(tickedFor(tick(one, '"e1"', ALL[3]!, true), '"e1"')).toEqual([
      ALL[3],
    ]);
  });

  it("hold for the reviewed version only: another ETag starts empty", () => {
    const all = ticks(ALL);
    expect(tickedFor(all, '"e2"')).toEqual([]);
    expect(tickedFor(tick(all, '"e2"', ALL[1]!, true), '"e2"')).toEqual([
      ALL[1],
    ]);
  });

  it("make a confirmation the API accepts, and only when complete", () => {
    const complete = tickedFor(ticks(ALL), '"e1"');
    expect(confirmsNdaChecklist(confirmationOf(complete))).toBe(true);
    expect(confirmsNdaChecklist(confirmationOf(complete.slice(1)))).toBe(false);
  });

  it("travel in the one Publish request; a temporary failure sends nothing again and says nothing about them", async () => {
    const { api, calls } = scripted({
      publish: [{ kind: "rate_limited", retryAfter: 5 }],
    });
    expect(await runPublish("7", '"e1"', api, confirmationOf(ALL))).toEqual({
      kind: "refused",
      message: PUBLISH_COPY.refused,
    });
    expect(calls).toEqual(['publish 7 "e1" with 8']);
  });
});

describe("ndaStateLine (story 16.1)", () => {
  const confirmed: ItemNda = {
    review: "content",
    confirmedAt: "2026-12-23T10:05:00.000Z",
  };

  it("names the confirmation of the published version, and what it does not cover", () => {
    const line = ndaStateLine(confirmed, "published")!;
    expect(line).toMatch(
      /^NDA-safe Publishing Checklist confirmed 23 Dec 2026, \d\d:05 for the published version\.$/,
    );
    expect(ndaStateLine(confirmed, "published_with_pending_changes")).toBe(
      `${line} Not confirmed yet for your pending changes.`,
    );
    expect(
      ndaStateLine(
        { ...confirmed, review: "previous_version" },
        "published_with_pending_changes",
      ),
    ).toContain("Not confirmed yet");
  });

  it("says nothing without a confirmation, nor of changes that need none", () => {
    expect(
      ndaStateLine({ review: "content", confirmedAt: null }, "draft"),
    ).toBeNull();
    expect(
      ndaStateLine(
        { ...confirmed, review: "none" },
        "published_with_pending_changes",
      ),
    ).not.toContain("Not confirmed yet");
  });
});

describe("statuses", () => {
  const live: PublicationItem = {
    id: "7",
    status: "live",
    publishedAt: "2026-12-19T10:05:00.000Z",
    slug: "ready",
  };

  it("reads each status with its label, explanation, Rebuild and announcement", () => {
    expect(statusText(live)).toEqual({
      status: "live",
      label: "Live",
      explanation: "",
      rebuild: false,
      assertive: false,
    });
    expect(statusText({ status: "deployment_failed" })).toEqual({
      status: "deployment_failed",
      label: "Deployment failed",
      explanation: VISIBILITY_EXPLANATION.deployment_failed,
      rebuild: true,
      assertive: true,
    });
    expect(statusText({ status: "not_yet_deployed" })).toMatchObject({
      label: "Not yet deployed",
      rebuild: true,
      assertive: false,
    });
    expect(statusText({ status: "deploying" })).toMatchObject({
      label: "Deploying",
      rebuild: false,
    });
    // No answer from the API, or GitHub and the site unreadable: no action.
    expect(statusText(null)).toMatchObject({
      status: "status_unavailable",
      label: "Status unavailable",
      explanation: "The CMS cannot check the public site right now.",
      rebuild: false,
    });
    // An unconfirmed dispatch: its reason and [Rebuild site] (D6).
    expect(
      statusText({
        status: "status_unavailable",
        reason: "dispatch_unconfirmed",
      }),
    ).toMatchObject({
      label: "Status unavailable",
      explanation: UNCONFIRMED_EXPLANATION,
      rebuild: true,
    });
  });

  it("writes the Live line and the live page's address", () => {
    expect(liveText("2026-12-19T10:05:00.000Z")).toMatch(
      /^Live · published 19 Dec 2026, \d\d:\d\d$/,
    );
    expect(livePageUrl("https://site.example", "ready")).toBe(
      "https://site.example/en/work/ready/",
    );
  });

  it("polls while something is Deploying or Status unavailable, the page is visible, within 15 minutes", () => {
    const deploying = [{ status: "deploying" as const }];
    expect(POLL_INTERVAL_MS).toBe(15_000);
    expect(shouldPoll(deploying, 0, 1_000, true)).toBe(true);
    expect(shouldPoll(deploying, 0, 1_000, false)).toBe(false);
    expect(shouldPoll(deploying, 0, POLL_LIMIT_MS, true)).toBe(false);
    expect(shouldPoll([{ status: "live" as const }], 0, 1_000, true)).toBe(
      false,
    );
    // Status unavailable and a failed read poll too, to turn Live by itself.
    expect(
      shouldPoll([{ status: "status_unavailable" as const }], 0, 1_000, true),
    ).toBe(true);
    expect(shouldPoll(null, 0, 1_000, true)).toBe(true);
    expect(shouldPoll(null, 0, POLL_LIMIT_MS, true)).toBe(false);
    expect(
      shouldPoll([{ status: "not_yet_deployed" as const }], 0, 1_000, true),
    ).toBe(false);
    // Removals (story 12.1): only one still requested changes by itself.
    expect(shouldPoll([{ status: "requested" as const }], 0, 1_000, true)).toBe(
      true,
    );
    for (const status of ["verified", "failed"] as const) {
      expect(shouldPoll([{ status }], 0, 1_000, true)).toBe(false);
    }
  });

  it("reports the items whose status changed between two reads", () => {
    const deploying: PublicationItem = { ...live, status: "deploying" };
    const other: PublicationItem = { ...live, id: "8" };
    expect(
      statusChanges([deploying, other], [live, other], ["7", "8"]),
    ).toEqual([{ id: "7", text: statusText(live) }]);
    // A failed read: every item reads Status unavailable.
    expect(statusChanges([deploying], null, ["7"])).toEqual([
      { id: "7", text: statusText(null) },
    ]);
    // An item new in the second read, or not watched, is no change.
    expect(statusChanges([], [live], ["7"])).toEqual([]);
    expect(statusChanges([deploying], [live], [])).toEqual([]);
  });
});
