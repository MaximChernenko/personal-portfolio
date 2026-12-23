// The NDA rule: effective sensitivity (story 9.5, D7: own flag OR not
// explicitly Personal), and since story 16.1 what separates sensitive content
// from content nothing can be known about, and what lets a revision be public.
import type { ProjectGovernance } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  classifyContent,
  effectiveSensitivity,
  judgeRevision,
  requiredReview,
  type RevisionStanding,
  type StoredRevision,
} from "./nda.js";

describe("effectiveSensitivity", () => {
  it.each<[string, ProjectGovernance, boolean]>([
    ["Personal, flag absent", { evidenceLabel: "personal" }, false],
    [
      "Personal, flag false",
      { evidenceLabel: "personal", ndaSensitive: false },
      false,
    ],
    [
      "Personal, flag true",
      { evidenceLabel: "personal", ndaSensitive: true },
      true,
    ],
    [
      "Commercial, flag true",
      { evidenceLabel: "commercial", ndaSensitive: true },
      true,
    ],
    // The save tier refuses these two; the rule still blocks them.
    ["Commercial, flag absent", { evidenceLabel: "commercial" }, true],
    [
      "Commercial, flag false",
      { evidenceLabel: "commercial", ndaSensitive: false },
      true,
    ],
    // No Evidence Label is not explicitly Personal: it fails closed (Owner
    // review 2026-11-29).
    ["no label, flag absent", {}, true],
    ["no label, flag false", { ndaSensitive: false }, true],
    ["no label, flag true", { ndaSensitive: true }, true],
  ])("%s → %s", (_name, governance, sensitive) => {
    expect(effectiveSensitivity(governance)).toBe(sensitive);
  });

  it.each([["Commercial"], ["client"], ["PERSONAL"], [""], [null], [1]])(
    "fails closed on a stored Evidence Label of %j that the save tier would refuse",
    (label) => {
      const governance = {
        evidenceLabel: label,
      } as unknown as ProjectGovernance;
      expect(effectiveSensitivity(governance)).toBe(true);
    },
  );

  it.each([["true"], [1], [null], ["false"]])(
    "fails closed on a stored flag of %j that the save tier would refuse",
    (flag) => {
      const governance = {
        evidenceLabel: "personal",
        ndaSensitive: flag,
      } as unknown as ProjectGovernance;
      expect(effectiveSensitivity(governance)).toBe(true);
    },
  );
});

const ID_A = "0b5e8a52-7c1d-4f3e-9a1b-2c3d4e5f6a7b";
const ID_B = "1c6f9b63-8d2e-4a4f-8b2c-3d4e5f6a7b8c";
const BODY = { experience: [{ id: ID_A }, { id: ID_B }] };
const clear = { ndaSensitive: false };

describe("effectiveSensitivity of the Profile (stories 13.1, 13.3)", () => {
  it("is not sensitive with {} governance and no entries", () => {
    expect(effectiveSensitivity({}, "profile", {})).toBe(false);
    expect(effectiveSensitivity({}, "profile", { experience: [] })).toBe(false);
    expect(effectiveSensitivity({ experience: {} }, "profile", {})).toBe(false);
  });

  it("is not sensitive with exactly one cleared flag per entry", () => {
    expect(
      effectiveSensitivity(
        { experience: { [ID_B]: clear, [ID_A]: clear } },
        "profile",
        BODY,
      ),
    ).toBe(false);
  });

  it.each([
    ["a key", { ndaSensitive: false }],
    ["any key", { evidenceLabel: "personal" }],
    ["JSON null", null],
    ["an array", []],
    ["a string", "{}"],
    ["a number", 0],
    ["undefined", undefined],
  ])("fails closed: %s is sensitive", (_name, governance) => {
    expect(effectiveSensitivity(governance, "profile", {})).toBe(true);
  });

  it.each<[string, unknown, unknown]>([
    [
      "a flagged entry",
      { experience: { [ID_A]: { ndaSensitive: true }, [ID_B]: clear } },
      BODY,
    ],
    ["an entry without a flag", { experience: { [ID_A]: clear } }, BODY],
    ["entries with {} governance", {}, BODY],
    [
      "a flag without an entry",
      { experience: { [ID_A]: clear, [ID_B]: clear, other: clear } },
      BODY,
    ],
    ["a flag and no entries", { experience: { [ID_A]: clear } }, {}],
    [
      "a flag of another entry",
      { experience: { [ID_A]: clear, other: clear } },
      BODY,
    ],
    [
      "duplicate ids",
      { experience: { [ID_A]: clear } },
      { experience: [{ id: ID_A }, { id: ID_A }] },
    ],
    [
      "a flag with another key",
      { experience: { [ID_A]: { ndaSensitive: false, x: 1 } } },
      { experience: [{ id: ID_A }] },
    ],
    [
      "a non-boolean flag",
      { experience: { [ID_A]: { ndaSensitive: "false" } } },
      { experience: [{ id: ID_A }] },
    ],
    [
      "an empty flag",
      { experience: { [ID_A]: {} } },
      { experience: [{ id: ID_A }] },
    ],
    [
      "flags as an array",
      { experience: [clear] },
      { experience: [{ id: ID_A }] },
    ],
    ["an entry without an id", { experience: {} }, { experience: [{}] }],
    ["an unreadable body", {}, null],
    ["Experience that is not a list", {}, { experience: {} }],
  ])("fails closed: %s is sensitive", (_name, governance, body) => {
    expect(effectiveSensitivity(governance, "profile", body)).toBe(true);
  });
});

const COMMERCIAL = { evidenceLabel: "commercial", ndaSensitive: true };
const MARKED = { evidenceLabel: "personal", ndaSensitive: true };
const PERSONAL = { evidenceLabel: "personal" };

describe("classifyContent (story 16.1)", () => {
  it.each([
    [PERSONAL, "clear"],
    [{ evidenceLabel: "personal", ndaSensitive: false }, "clear"],
    [MARKED, "sensitive"],
    [COMMERCIAL, "sensitive"],
  ])("a Project with %j is %s", (governance, expected) => {
    expect(classifyContent("project", governance, {})).toBe(expected);
  });

  // No checklist settles any of these. All but the last stray key, which only
  // the export refused before (`invalid_source`), used to count as sensitive.
  it.each([
    [{}],
    [{ ndaSensitive: false }],
    [{ ndaSensitive: true }],
    [{ evidenceLabel: "commercial" }],
    [{ evidenceLabel: "commercial", ndaSensitive: false }],
    [{ evidenceLabel: "Commercial", ndaSensitive: true }],
    [{ evidenceLabel: "client", ndaSensitive: true }],
    [{ evidenceLabel: null, ndaSensitive: true }],
    [{ evidenceLabel: "personal", ndaSensitive: "true" }],
    [{ evidenceLabel: "personal", ndaSensitive: 1 }],
    [{ evidenceLabel: "personal", ndaSensitive: null }],
    [{ ...COMMERCIAL, employer: "x" }],
    [{ ...PERSONAL, employer: "x" }],
    [null],
    [undefined],
    [[]],
    ["personal"],
  ])("a Project with %j is unverifiable", (governance) => {
    expect(classifyContent("project", governance, {})).toBe("unverifiable");
    expect(effectiveSensitivity(governance)).toBe(true);
  });

  const marked = { ndaSensitive: true };

  it("the Profile is sensitive with any entry marked, and only in the exact shape", () => {
    expect(
      classifyContent(
        "profile",
        { experience: { [ID_A]: marked, [ID_B]: clear } },
        BODY,
      ),
    ).toBe("sensitive");
    expect(classifyContent("profile", {}, {})).toBe("clear");
  });

  it.each<[string, unknown, unknown]>([
    ["a mark without its entry", { experience: { [ID_A]: marked } }, {}],
    ["an entry without a mark", { experience: { [ID_A]: marked } }, BODY],
    [
      "a mark of another shape beside a set one",
      { experience: { [ID_A]: marked, [ID_B]: { ndaSensitive: "false" } } },
      BODY,
    ],
    [
      "a mark with another key",
      { experience: { [ID_A]: marked, [ID_B]: { ...clear, x: 1 } } },
      BODY,
    ],
    ["null marks", { experience: null }, {}],
    ["another key", { experience: {}, ndaSensitive: true }, {}],
    ["an unreadable body", {}, null],
  ])("the Profile with %s is unverifiable", (_name, governance, body) => {
    expect(classifyContent("profile", governance, body)).toBe("unverifiable");
  });
});

describe("judgeRevision (story 16.1)", () => {
  const revision = (over: Partial<StoredRevision> = {}): StoredRevision => ({
    schemaVersion: 1,
    body: {},
    governance: COMMERCIAL,
    ndaEffectiveSensitive: true,
    approvedChecklistVersion: 1,
    ...over,
  });
  const plain = { governance: PERSONAL, ndaEffectiveSensitive: false };

  it("a sensitive revision with an approval of a known version is approved", () => {
    expect(judgeRevision("project", revision())).toEqual({ kind: "approved" });
    expect(
      judgeRevision(
        "profile",
        revision({
          governance: { experience: { [ID_A]: { ndaSensitive: true } } },
          body: { experience: [{ id: ID_A }] },
        }),
      ),
    ).toEqual({ kind: "approved" });
  });

  it("a clear revision is clear, whatever approval it has", () => {
    for (const approvedChecklistVersion of [undefined, null, 1, 99]) {
      expect(
        judgeRevision(
          "project",
          revision({ ...plain, approvedChecklistVersion }),
        ),
      ).toEqual({ kind: "clear" });
    }
  });

  it.each<[string, Partial<StoredRevision>, string]>([
    [
      "no approval",
      { approvedChecklistVersion: null },
      "nda_snapshot_sensitive",
    ],
    [
      "an approval nobody read",
      { approvedChecklistVersion: undefined },
      "nda_snapshot_sensitive",
    ],
    [
      "an unknown checklist version",
      { approvedChecklistVersion: 2 },
      "nda_snapshot_sensitive",
    ],
    [
      "a checklist version as text",
      { approvedChecklistVersion: "1" },
      "nda_snapshot_sensitive",
    ],
    [
      "a snapshot that says clear",
      { ndaEffectiveSensitive: false },
      "nda_effective_sensitive",
    ],
    [
      "governance that says clear",
      { governance: PERSONAL },
      "nda_snapshot_sensitive",
    ],
    ["no snapshot", { ndaEffectiveSensitive: null }, "nda_snapshot_sensitive"],
    [
      "a snapshot as text",
      { ndaEffectiveSensitive: "true" },
      "nda_snapshot_sensitive",
    ],
    [
      "governance nothing can be known about",
      { governance: { evidenceLabel: "client", ndaSensitive: true } },
      "nda_snapshot_sensitive",
    ],
    [
      "an unknown schema version",
      { schemaVersion: 2 },
      "nda_snapshot_sensitive",
    ],
    [
      "clear content of an unknown schema version",
      { ...plain, schemaVersion: 2 },
      "unsupported_schema_version",
    ],
    [
      "clear content but for a stray key",
      { ...plain, governance: { ...PERSONAL, employer: "x" } },
      "invalid_source",
    ],
  ])("%s is unverifiable, approval or not", (_name, over, reason) => {
    expect(judgeRevision("project", revision(over))).toEqual({
      kind: "unverifiable",
      reason,
    });
  });
});

describe("requiredReview (FR-35, D1)", () => {
  const CLEAR: RevisionStanding = { kind: "clear" };
  const APPROVED: RevisionStanding = { kind: "approved" };
  const UNKNOWN: RevisionStanding = {
    kind: "unverifiable",
    reason: "nda_snapshot_sensitive",
  };

  it.each([
    ["clear", [], "none"],
    ["clear", [CLEAR], "none"],
    ["clear", [APPROVED], "previous_version"],
    ["clear", [CLEAR, APPROVED], "previous_version"],
    ["sensitive", [], "content"],
    ["sensitive", [CLEAR], "content"],
    ["sensitive", [APPROVED], "content"],
    ["unverifiable", [], "unverifiable"],
    ["clear", [UNKNOWN], "unverifiable"],
    ["sensitive", [UNKNOWN], "unverifiable"],
    ["sensitive", [APPROVED, UNKNOWN], "unverifiable"],
  ] as const)("%s content after %j: %s", (content, published, review) => {
    expect(requiredReview(content, published)).toBe(review);
  });
});
