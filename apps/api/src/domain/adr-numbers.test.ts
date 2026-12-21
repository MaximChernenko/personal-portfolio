// Public ADR numbering (story 14.2; AD-8): the rule Publish and Preview share.
import { describe, expect, it } from "vitest";
import {
  assignAdrNumbers,
  readAdrNumbers,
  storedAdrIds,
} from "./adr-numbers.js";

const A = "aaaaaaaa-0000-4000-8000-00000000000a";
const B = "aaaaaaaa-0000-4000-8000-00000000000b";
const C = "aaaaaaaa-0000-4000-8000-00000000000c";
const D = "aaaaaaaa-0000-4000-8000-00000000000d";

describe("assignAdrNumbers", () => {
  it("numbers a first Publish 1, 2, 3 in authored order", () => {
    expect(assignAdrNumbers([B, A, C], {})).toEqual({
      numbers: { [B]: 1, [A]: 2, [C]: 3 },
      added: [
        { id: B, number: 1 },
        { id: A, number: 2 },
        { id: C, number: 3 },
      ],
    });
  });

  it("keeps existing numbers through a reorder and appends the new one", () => {
    expect(
      assignAdrNumbers([D, C, A, B], { [A]: 1, [B]: 2, [C]: 3 }),
    ).toMatchObject({
      numbers: { [A]: 1, [B]: 2, [C]: 3, [D]: 4 },
      added: [{ id: D, number: 4 }],
    });
  });

  it("never reuses the number of a removed ADR", () => {
    const registered = { [A]: 1, [B]: 2, [C]: 3 };
    expect(assignAdrNumbers([A, B, D], registered).added).toEqual([
      { id: D, number: 4 },
    ]);
  });

  it("adds nothing without a new ADR and never changes its input", () => {
    const registered = Object.freeze({ [A]: 1 });
    expect(assignAdrNumbers([A], registered)).toEqual({
      numbers: { [A]: 1 },
      added: [],
    });
  });
});

describe("storedAdrIds", () => {
  it.each([
    ["no body", null],
    ["a body without ADRs", {}],
    ["ADRs of another shape", { adrs: { id: A } }],
    ["entries without a valid id", { adrs: [null, "x", { id: 1 }, {}] }],
  ])("is empty for %s", (_name, body) => {
    expect(storedAdrIds(body)).toEqual([]);
  });

  it("reads the ids in order", () => {
    expect(storedAdrIds({ adrs: [{ id: B }, { id: A }] })).toEqual([B, A]);
  });
});

describe("readAdrNumbers", () => {
  it.each([undefined, null, [1], "1", { [A]: 0 }, { [A]: 1.5 }, { [A]: "1" }])(
    "refuses %j",
    (value) => {
      expect(readAdrNumbers(value)).toBeUndefined();
    },
  );

  it("accepts positive integers", () => {
    expect(readAdrNumbers({ [A]: 4 })).toEqual({ [A]: 4 });
  });
});
