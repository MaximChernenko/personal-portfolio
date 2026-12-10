// Story 9.15: full reload on a chunk-load error, at most once per path within
// the guard window.
import { describe, expect, it } from "vitest";
import {
  isChunkLoadReason,
  isStaticAssetUrl,
  RELOAD_GUARD_MS,
  shouldReload,
} from "./chunk-reload";

const ORIGIN = "https://site.example";

describe("isChunkLoadReason", () => {
  it.each([
    { name: "ChunkLoadError", message: "x" },
    new Error("Failed to load chunk /_next/static/chunks/a.js"),
    new Error("Loading chunk 12 failed."),
    new TypeError("Importing a module script failed."),
    new TypeError("error loading dynamically imported module"),
    new TypeError(
      "Failed to fetch dynamically imported module: https://x/a.js",
    ),
  ])("accepts %o", (reason) => {
    expect(isChunkLoadReason(reason)).toBe(true);
  });

  it.each([null, undefined, "Loading chunk 1 failed", new Error("boom"), {}])(
    "rejects %o",
    (reason) => {
      expect(isChunkLoadReason(reason)).toBe(false);
    },
  );
});

describe("isStaticAssetUrl", () => {
  it("accepts only this origin's /_next/static/ files", () => {
    expect(isStaticAssetUrl(`${ORIGIN}/_next/static/chunks/a.js`, ORIGIN)).toBe(
      true,
    );
    expect(isStaticAssetUrl("/_next/static/css/a.css", ORIGIN)).toBe(true);
    expect(isStaticAssetUrl(`${ORIGIN}/en/`, ORIGIN)).toBe(false);
    expect(
      isStaticAssetUrl("https://cdn.example/_next/static/a.js", ORIGIN),
    ).toBe(false);
  });
});

describe("shouldReload", () => {
  const now = 1_000_000;

  it("reloads when nothing was reloaded, or another path, or long ago", () => {
    expect(shouldReload(null, "/en/", now)).toBe(true);
    expect(shouldReload(`/uk/ ${now - 1}`, "/en/", now)).toBe(true);
    expect(shouldReload(`/en/ ${now - RELOAD_GUARD_MS}`, "/en/", now)).toBe(
      true,
    );
    expect(shouldReload("garbage", "/en/", now)).toBe(true);
  });

  it("does not reload the same path again within the guard window", () => {
    expect(shouldReload(`/en/ ${now - 1}`, "/en/", now)).toBe(false);
  });
});
