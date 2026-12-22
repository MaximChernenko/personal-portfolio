// Profile Preview's addressing (story 13.1; the Profile page view, story
// 13.2): the Profile's own pages stay in Preview, everything else leaves for
// the live site in a new tab.
import { describe, expect, it } from "vitest";
import {
  profilePreviewOpensInNewTab,
  profilePreviewPath,
  profilePreviewRouteHref,
  profilePreviewView,
} from "./profile";

const ORIGIN = "https://staging.example.test";

describe("profilePreviewPath", () => {
  it("keeps the Homepage view's address and adds the Profile view's", () => {
    expect(profilePreviewPath()).toBe("/profile/preview/?locale=en");
    expect(profilePreviewPath("uk")).toBe("/profile/preview/?locale=uk");
    expect(profilePreviewPath("uk", "profile")).toBe(
      "/profile/preview/?locale=uk&view=profile",
    );
  });
});

describe("profilePreviewView", () => {
  it("is the Profile page only when asked for, otherwise the Homepage", () => {
    expect(profilePreviewView("profile")).toBe("profile");
    expect(profilePreviewView("home")).toBe("home");
    expect(profilePreviewView(null)).toBe("home");
    expect(profilePreviewView("work")).toBe("home");
  });
});

describe("profilePreviewRouteHref", () => {
  const href = profilePreviewRouteHref(ORIGIN);

  it("keeps the Homepage and the Profile page of either Locale in Preview", () => {
    expect(href({ kind: "home", locale: "uk" })).toBe(
      "/profile/preview/?locale=uk",
    );
    expect(href({ kind: "profile", locale: "en" })).toBe(
      "/profile/preview/?locale=en&view=profile",
    );
    expect(profilePreviewOpensInNewTab({ kind: "home", locale: "en" })).toBe(
      false,
    );
    expect(profilePreviewOpensInNewTab({ kind: "profile", locale: "uk" })).toBe(
      false,
    );
  });

  it("keeps the previewed theme on the Profile's own pages (story 17.1)", () => {
    const light = profilePreviewRouteHref(ORIGIN, "light");
    expect(light({ kind: "home", locale: "uk" })).toBe(
      "/profile/preview/?locale=uk&theme=light",
    );
    expect(light({ kind: "profile", locale: "en" })).toBe(
      "/profile/preview/?locale=en&view=profile&theme=light",
    );
    expect(light({ kind: "work_index", locale: "en" })).toBe(
      `${ORIGIN}/en/work/`,
    );
  });

  it("sends the Work index and Projects to the live site, in a new tab", () => {
    expect(href({ kind: "work_index", locale: "en" })).toBe(
      `${ORIGIN}/en/work/`,
    );
    expect(href({ kind: "project", locale: "uk", slug: "a" })).toBe(
      `${ORIGIN}/uk/work/a/`,
    );
    expect(
      profilePreviewOpensInNewTab({ kind: "work_index", locale: "en" }),
    ).toBe(true);
  });
});
