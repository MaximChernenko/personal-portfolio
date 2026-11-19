import { describe, expect, it } from "vitest";
import { formatEtag, parseIfMatch } from "./etag.js";

it("is a strong, quoted ETag of the epoch and the edit version", () => {
  const etag = formatEtag("0b6f2f4e-8c1a-4d55-9a0e-3f2a1c9d7e10", "1");
  expect(etag).toBe('"0b6f2f4e-8c1a-4d55-9a0e-3f2a1c9d7e10.1"');
  // RFC 9110 entity-tag: no weak prefix, opaque-tag = DQUOTE *etagc DQUOTE.
  expect(etag).toMatch(/^"[\x21\x23-\x7e]*"$/);
});

it("changes with either part", () => {
  const base = formatEtag("0b6f2f4e-8c1a-4d55-9a0e-3f2a1c9d7e10", "1");
  expect(formatEtag("0b6f2f4e-8c1a-4d55-9a0e-3f2a1c9d7e10", "2")).not.toBe(
    base,
  );
  expect(formatEtag("7d1e2b3c-0000-4000-8000-000000000000", "1")).not.toBe(
    base,
  );
});

it("keeps a bigint edit version beyond the safe-integer range exact", () => {
  expect(
    formatEtag("0b6f2f4e-8c1a-4d55-9a0e-3f2a1c9d7e10", "9223372036854775807"),
  ).toBe('"0b6f2f4e-8c1a-4d55-9a0e-3f2a1c9d7e10.9223372036854775807"');
});

describe("parseIfMatch (story 5.3)", () => {
  const EPOCH = "0b6f2f4e-8c1a-4d55-9a0e-3f2a1c9d7e10";

  it("reads back what formatEtag writes", () => {
    for (const version of ["1", "2", "42", "9223372036854775807"]) {
      expect(parseIfMatch(formatEtag(EPOCH, version))).toEqual({
        dbEpoch: EPOCH,
        editVersion: version,
      });
    }
  });

  it("ignores surrounding optional whitespace", () => {
    expect(parseIfMatch(` \t"${EPOCH}.3"\t `)).toEqual({
      dbEpoch: EPOCH,
      editVersion: "3",
    });
  });

  it("keeps a version beyond the bigint range as a string (it never matches)", () => {
    expect(parseIfMatch(`"${EPOCH}.9999999999999999999"`)).toEqual({
      dbEpoch: EPOCH,
      editVersion: "9999999999999999999",
    });
  });

  it.each<[string, string | string[] | undefined]>([
    ["no header", undefined],
    ["an empty header", ""],
    ["only whitespace", "   "],
    ["the wildcard", "*"],
    ["a quoted wildcard", '"*"'],
    ["a weak ETag", `W/"${EPOCH}.1"`],
    ["a lowercase weak prefix", `w/"${EPOCH}.1"`],
    ["an unquoted ETag", `${EPOCH}.1`],
    ["a missing closing quote", `"${EPOCH}.1`],
    ["single quotes", `'${EPOCH}.1'`],
    ["two ETags", `"${EPOCH}.1", "${EPOCH}.2"`],
    ["the same ETag twice", `"${EPOCH}.1","${EPOCH}.1"`],
    ["an ETag and the wildcard", `"${EPOCH}.1", *`],
    ["a repeated header", [`"${EPOCH}.1"`, `"${EPOCH}.1"`]],
    ["a one-element header list", [`"${EPOCH}.1"`]],
    ["an uppercase epoch", `"${EPOCH.toUpperCase()}.1"`],
    ["an epoch without dashes", `"${EPOCH.replaceAll("-", "")}.1"`],
    ["a short epoch", `"${EPOCH.slice(1)}.1"`],
    ["no version", `"${EPOCH}"`],
    ["an empty version", `"${EPOCH}."`],
    ["version 0", `"${EPOCH}.0"`],
    ["a leading zero", `"${EPOCH}.01"`],
    ["a negative version", `"${EPOCH}.-1"`],
    ["a decimal version", `"${EPOCH}.1.5"`],
    ["an exponent", `"${EPOCH}.1e3"`],
    ["twenty digits", `"${EPOCH}.${"1".repeat(20)}"`],
    ["inner whitespace", `"${EPOCH}. 1"`],
    ["a trailing comma", `"${EPOCH}.1",`],
    ["a different format", '"abc"'],
    ["an empty quoted ETag", '""'],
  ])("rejects %s", (_name, header) => {
    expect(parseIfMatch(header)).toBeUndefined();
  });
});
