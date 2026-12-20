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

describe("effectiveSensitivity of the Profile (story 13.1)", () => {
  it("is not sensitive with exactly {} governance", () => {
    expect(effectiveSensitivity({}, "profile")).toBe(false);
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
    expect(effectiveSensitivity(governance, "profile")).toBe(true);
  });
});
