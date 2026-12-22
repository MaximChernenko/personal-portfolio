import { describe, expect, it, vi } from "vitest";
import {
  fetchPreview,
  PREVIEW_COPY,
  PREVIEW_REASONS,
  previewAdr,
  previewLocale,
  previewOpensInNewTab,
  previewPath,
  previewRouteHref,
  previewTheme,
} from "./preview";

const ORIGIN = "https://site.example.test";

describe("previewPath and previewLocale", () => {
  it("keeps the id and the Locale in the query of the one static route", () => {
    expect(previewPath({ id: "42" })).toBe(
      "/projects/preview/?id=42&locale=en",
    );
    expect(previewPath({ id: "42", locale: "uk" })).toBe(
      "/projects/preview/?id=42&locale=uk",
    );
  });

  it("addresses one ADR of the item by its number (story 14.2)", () => {
    expect(previewPath({ id: "42", locale: "uk", adr: 3 })).toBe(
      "/projects/preview/?id=42&locale=uk&adr=3",
    );
    expect(previewAdr(null)).toBeUndefined();
    expect(previewAdr("3")).toBe(3);
    for (const value of ["", "0", "-1", "03", "1.5", "x"]) {
      expect(previewAdr(value)).toBeNull();
    }
  });

  it("previews English unless Ukrainian is asked for", () => {
    expect(previewLocale("uk")).toBe("uk");
    for (const value of [null, "", "en", "UK", "fr", "uk "]) {
      expect(previewLocale(value)).toBe("en");
    }
  });
});

describe("the previewed theme (story 17.1)", () => {
  it("is Dark unless Light is asked for", () => {
    expect(previewTheme("light")).toBe("light");
    for (const value of [null, "", "dark", "Light", "blue"]) {
      expect(previewTheme(value)).toBe("dark");
    }
  });

  it("is in the address, and kept by the previewed item's own routes only", () => {
    expect(previewPath({ id: "42", locale: "uk", theme: "light" })).toBe(
      "/projects/preview/?id=42&locale=uk&theme=light",
    );
    expect(previewPath({ id: "42", theme: "dark" })).toBe(
      "/projects/preview/?id=42&locale=en",
    );
    const href = previewRouteHref("42", "my-project", ORIGIN, "light");
    expect(href({ kind: "project", locale: "uk", slug: "my-project" })).toBe(
      "/projects/preview/?id=42&locale=uk&theme=light",
    );
    // An ADR's page keeps both (story 14.2).
    const adr = { kind: "adr", locale: "uk", number: 2 } as const;
    expect(href({ ...adr, slug: "my-project" })).toBe(
      "/projects/preview/?id=42&locale=uk&adr=2&theme=light",
    );
    expect(href({ ...adr, slug: "other" })).toBe(
      `${ORIGIN}/uk/work/other/adr/2/`,
    );
    expect(href({ kind: "home", locale: "uk" })).toBe(`${ORIGIN}/uk/`);
  });
});

describe("previewOpensInNewTab", () => {
  const leaves = previewOpensInNewTab("my-project");

  it("opens links that leave Preview for the live site in a new tab", () => {
    expect(leaves({ kind: "home", locale: "en" })).toBe(true);
    expect(leaves({ kind: "home", locale: "uk" })).toBe(true);
    expect(leaves({ kind: "project", locale: "en", slug: "other" })).toBe(true);
  });

  it("keeps the previewed Project's own routes (the Language Switch) in this tab", () => {
    expect(leaves({ kind: "project", locale: "uk", slug: "my-project" })).toBe(
      false,
    );
    const adr = { kind: "adr", locale: "uk", number: 1 } as const;
    expect(leaves({ ...adr, slug: "my-project" })).toBe(false);
    expect(leaves({ ...adr, slug: "other" })).toBe(true);
  });
});

describe("previewRouteHref (AD-24)", () => {
  const href = previewRouteHref("42", "my-project", ORIGIN);

  it("keeps the previewed Project's own routes in Preview, in either Locale", () => {
    expect(href({ kind: "project", locale: "uk", slug: "my-project" })).toBe(
      "/projects/preview/?id=42&locale=uk",
    );
    expect(href({ kind: "project", locale: "en", slug: "my-project" })).toBe(
      "/projects/preview/?id=42&locale=en",
    );
    const adr = { kind: "adr", locale: "uk", number: 2 } as const;
    expect(href({ ...adr, slug: "my-project" })).toBe(
      "/projects/preview/?id=42&locale=uk&adr=2",
    );
    expect(href({ ...adr, slug: "other" })).toBe(
      `${ORIGIN}/uk/work/other/adr/2/`,
    );
  });

  it("sends every other ref to the live public page on the public origin", () => {
    expect(href({ kind: "home", locale: "en" })).toBe(`${ORIGIN}/en/`);
    expect(href({ kind: "home", locale: "uk" })).toBe(`${ORIGIN}/uk/`);
    expect(href({ kind: "project", locale: "en", slug: "other-project" })).toBe(
      `${ORIGIN}/en/work/other-project/`,
    );
  });
});

function respond(status: number, body: unknown): typeof fetch {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  ) as unknown as typeof fetch;
}

const problem = (status: number, code: string) => ({
  title: "x",
  status,
  code,
});

describe("fetchPreview", () => {
  it("asks the Owner-only route with no-store and no CSRF header (a GET)", async () => {
    const fetchImpl = respond(404, problem(404, "not_found"));
    await fetchPreview("42", fetchImpl);
    expect(fetchImpl).toHaveBeenCalledWith("/api/projects/42/preview", {
      method: "GET",
      cache: "no-store",
      headers: {},
      body: undefined,
    });
  });

  it("returns a valid preview", async () => {
    const preview = {
      savedAt: "2026-12-19T10:15:00.000Z",
      publicOrigin: ORIGIN,
      result: { status: "unavailable", reason: "not_publishable" },
    };
    expect(await fetchPreview("42", respond(200, preview))).toEqual({
      kind: "loaded",
      preview,
    });
  });

  it.each([
    [401, problem(401, "unauthenticated"), "expired"],
    [404, problem(404, "not_found"), { kind: "not_found" }],
    [409, problem(409, "conflict"), { kind: "nothing" }],
    [403, problem(403, "forbidden"), { kind: "failed" }],
    [500, problem(500, "internal_error"), { kind: "failed" }],
    [502, "Bad gateway", { kind: "failed" }],
    [
      200,
      { savedAt: "x", publicOrigin: ORIGIN, result: {} },
      { kind: "failed" },
    ],
    [
      200,
      {
        savedAt: "2026-12-19T10:15:00.000Z",
        publicOrigin: "javascript:alert(1)",
        result: { status: "unavailable", reason: "unrenderable" },
      },
      { kind: "failed" },
    ],
  ])("maps %i to its state", async (status, body, expected) => {
    expect(await fetchPreview("42", respond(status, body))).toEqual(expected);
  });

  it("maps a failed request to failed", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await fetchPreview("42", fetchImpl)).toEqual({ kind: "failed" });
  });
});

describe("copy", () => {
  it("states the saved time and the failure in the bar's status", () => {
    expect(PREVIEW_COPY.savedStatus("14:05")).toBe(
      "PREVIEW · Not live · Saved 14:05",
    );
    expect(PREVIEW_COPY.failedStatus).toBe(
      "PREVIEW · Not live · Could not render",
    );
  });

  it("puts each reason into EXPERIENCE.md's sentence, verbatim", () => {
    expect(PREVIEW_COPY.failed(PREVIEW_REASONS.unrenderable)).toBe(
      "Preview could not be shown: the saved content could not be turned into a page. Your saved content is unchanged.",
    );
    for (const reason of Object.values(PREVIEW_REASONS)) {
      expect(PREVIEW_COPY.failed(reason)).toMatch(
        /^Preview could not be shown: [a-z].+\. Your saved content is unchanged\.$/,
      );
    }
    expect(PREVIEW_COPY.nothing).toBe(
      "Nothing to preview: the published version matches your saved version.",
    );
  });
});
