// The MVP NDA/Commercial rule (story 9.5, D7): own flag OR not explicitly
// Personal.
import type { ProjectGovernance } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { effectiveSensitivity } from "./nda.js";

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
