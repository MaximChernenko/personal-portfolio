import { describe, expect, it } from "vitest";
import { navCurrent } from "./nav";

describe("navCurrent (section-aware nav matching)", () => {
  it("marks the item's own page, with or without the trailing slash", () => {
    expect(navCurrent("/projects/", "/projects/")).toBe("page");
    expect(navCurrent("/projects", "/projects/")).toBe("page");
  });

  it("marks every route nested under the item as within its section", () => {
    expect(navCurrent("/projects/edit/", "/projects/")).toBe("true");
    expect(navCurrent("/projects/edit", "/projects/")).toBe("true");
    expect(navCurrent("/projects/a/b/", "/projects/")).toBe("true");
  });

  it("never matches a sibling that only shares a prefix, or another section", () => {
    expect(navCurrent("/projects-archive/", "/projects/")).toBeUndefined();
    expect(navCurrent("/", "/projects/")).toBeUndefined();
    expect(navCurrent("/settings/", "/projects/")).toBeUndefined();
  });

  it("gives the root no section", () => {
    expect(navCurrent("/", "/")).toBe("page");
    expect(navCurrent("/projects/", "/")).toBeUndefined();
  });
});
