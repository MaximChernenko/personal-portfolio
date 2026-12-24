import { describe, expect, it } from "vitest";
import {
  copiedProjectName,
  fetchList,
  publishedProjects,
  rowTitle,
  UNTITLED,
} from "./projects";
import { CONTENT_STATES, type ProjectListItem } from "@portfolio/contracts";

/** A fetch answering once with this status and body. */
const answering = (status: number, body: string) =>
  (async () => new Response(body, { status })) as unknown as typeof fetch;

const ITEM = {
  id: "1",
  contentState: "draft",
  title: { en: "A" },
  savedAt: "2026-12-14T10:15:30.123Z",
  missingUkrainian: [],
};

describe("fetchList (story 8.1: List 401 → the sign-in gate in place)", () => {
  it("is expired on a 401", async () => {
    const body = JSON.stringify({
      title: "Unauthorized",
      status: 401,
      code: "unauthenticated",
    });
    expect(await fetchList(answering(401, body))).toBe("expired");
  });

  it("is loaded with the items on a valid 200", async () => {
    expect(
      await fetchList(answering(200, JSON.stringify({ items: [ITEM] }))),
    ).toEqual({ kind: "loaded", items: [ITEM] });
  });

  it("is failed on a 5xx, an invalid body or a rejected fetch", async () => {
    const rejected = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    for (const impl of [
      answering(
        500,
        JSON.stringify({ title: "x", status: 500, code: "internal_error" }),
      ),
      answering(503, "<html>"),
      answering(200, JSON.stringify({ items: [{ id: "x" }] })),
      answering(200, "not json"),
      rejected,
    ]) {
      expect(await fetchList(impl)).toEqual({ kind: "failed" });
    }
  });
});

describe("rowTitle", () => {
  const row = (title?: { en?: string; uk?: string }) => ({
    id: "1",
    contentState: "draft" as const,
    savedAt: null,
    missingUkrainian: [],
    ...(title === undefined ? {} : { title }),
  });

  it("is the English title, else the untitled label", () => {
    expect(rowTitle(row({ en: " Title " }))).toBe(" Title ");
    for (const title of [undefined, {}, { uk: "Назва" }, { en: "   " }]) {
      expect(rowTitle(row(title)), JSON.stringify(title)).toBe(UNTITLED);
    }
    expect(UNTITLED).toBe("Untitled project");
  });
});

describe("publishedProjects (story 14.3, D3)", () => {
  it("keeps the Projects with a published version, in the list's order", () => {
    const items = CONTENT_STATES.map((contentState, index) => ({
      ...ITEM,
      id: String(index + 1),
      contentState,
    })) as ProjectListItem[];
    expect(
      publishedProjects(items).map(({ contentState }) => contentState),
    ).toEqual(["published", "published_with_pending_changes"]);
  });
});

describe("copiedProjectName (story 14.3)", () => {
  it("is the title, or the id when the list does not show the Project", () => {
    const items = [{ ...ITEM, id: "41" }] as ProjectListItem[];
    expect(copiedProjectName({ kind: "loaded", items }, "41")).toBe("A");
    for (const list of [
      { kind: "failed" },
      { kind: "loading" },
      { kind: "loaded", items: [] },
    ] as const) {
      expect(copiedProjectName(list, "41")).toBe(
        "Project 41, title not loaded",
      );
    }
  });
});
