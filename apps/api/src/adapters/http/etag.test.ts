import { expect, it } from "vitest";
import { formatEtag } from "./etag.js";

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
