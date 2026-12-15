import { describe, expect, it } from "vitest";
import { jsonBodyBytes, REQUEST_BODY_LIMIT_BYTES } from "./request-limits.js";

describe("jsonBodyBytes", () => {
  it.each<[string, unknown, number]>([
    ["ASCII", { a: "b" }, '{"a":"b"}'.length],
    ["Cyrillic: 2 bytes each", "ґє", 2 + 4],
    ["CJK: 3 bytes each", "漢", 2 + 3],
    ["an emoji: 4 bytes", "😀", 2 + 4],
    ["escapes count as written", 'a\n"', '"a\\n\\""'.length],
    [
      "a lone surrogate is escaped by JSON.stringify",
      "\ud800",
      '"\\ud800"'.length,
    ],
  ])("%s", (_name, body, bytes) => {
    expect(jsonBodyBytes(body)).toBe(bytes);
  });

  it("is the server's 1 MiB limit", () => {
    expect(REQUEST_BODY_LIMIT_BYTES).toBe(1024 * 1024);
  });
});
