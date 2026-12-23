// The CMS build id: only ids the API's file-name check accepts.
import { describe, expect, it } from "vitest";
import { generateBuildId } from "./build-id";

const sequence = (...ids: string[]) => {
  const rest = [...ids];
  return () => rest.shift() ?? expect.unreachable("drew too many ids");
};

describe("generateBuildId", () => {
  it("draws again when an id starts with a hyphen", () => {
    // The first id is the one that failed `main` run 51249488329.
    expect(
      generateBuildId(
        sequence("-vc4oLcI80xiyM15M4uRu", "h7FPzPQcuKD07zGWknRq1"),
      ),
    ).toBe("h7FPzPQcuKD07zGWknRq1");
  });

  it("draws again when an id contains the word ad blockers match", () => {
    expect(
      generateBuildId(
        sequence("h7FPzPAdcuKD07zGWknRq", "_7FPz-QcuKD07zGWknRq-"),
      ),
    ).toBe("_7FPz-QcuKD07zGWknRq-");
  });

  it("draws 21 characters in Next.js's alphabet by default", () => {
    expect(generateBuildId()).toMatch(/^[A-Za-z0-9_][A-Za-z0-9_-]{20}$/);
  });
});
