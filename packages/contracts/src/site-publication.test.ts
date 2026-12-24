import { describe, expect, it } from "vitest";
import {
  VISIBILITY_PRESENTATION,
  VISIBILITY_STATUSES,
  type VisibilityStatus,
  offersRebuild,
  publicationItemSchema,
  sitePublicationSchema,
  visibilityStatusSchema,
} from "./site-publication.js";
import { runUrlSchema } from "./run-url.js";

const ITEM = {
  id: "7",
  status: "live",
  publishedAt: "2026-12-19T10:00:00.000Z",
  slug: "sample-project",
} as const;

describe("visibility statuses", () => {
  it("are AD-11's five, each with one presentation", () => {
    expect([...VISIBILITY_STATUSES]).toEqual([
      "live",
      "deploying",
      "not_yet_deployed",
      "deployment_failed",
      "status_unavailable",
    ]);
    expect(Object.keys(VISIBILITY_PRESENTATION).sort()).toEqual(
      [...VISIBILITY_STATUSES].sort(),
    );
  });

  it("use the EXPERIENCE.md labels, Rebuild and announcements", () => {
    expect(VISIBILITY_PRESENTATION).toEqual({
      live: { label: "Live", rebuild: false, announce: "polite" },
      deploying: { label: "Deploying", rebuild: false, announce: "polite" },
      not_yet_deployed: {
        label: "Not yet deployed",
        rebuild: true,
        announce: "polite",
      },
      deployment_failed: {
        label: "Deployment failed",
        rebuild: true,
        announce: "assertive",
      },
      status_unavailable: {
        label: "Status unavailable",
        rebuild: false,
        announce: "polite",
      },
    });
  });

  it("rejects the superseded values", () => {
    for (const old of ["updating", "not_confirmed", "update_failed"]) {
      expect(visibilityStatusSchema.safeParse(old).success).toBe(false);
    }
    // @ts-expect-error -- "published" is a Content State, not a status.
    const unknown: VisibilityStatus = "published";
    expect(unknown).toBe("published");
  });

  it("offers Rebuild for an unconfirmed dispatch only among the unavailable", () => {
    expect(offersRebuild({ status: "status_unavailable" })).toBe(false);
    expect(
      offersRebuild({
        status: "status_unavailable",
        reason: "dispatch_unconfirmed",
      }),
    ).toBe(true);
    expect(offersRebuild({ status: "not_yet_deployed" })).toBe(true);
    expect(offersRebuild({ status: "deployment_failed" })).toBe(true);
    expect(offersRebuild({ status: "deploying" })).toBe(false);
    expect(offersRebuild({ status: "live" })).toBe(false);
  });
});

describe("publicationItemSchema", () => {
  it("accepts an item and the optional fields on their statuses", () => {
    expect(publicationItemSchema.safeParse(ITEM).success).toBe(true);
    expect(
      publicationItemSchema.safeParse({
        ...ITEM,
        status: "deployment_failed",
        runUrl: "https://github.com/owner/repo/actions/runs/123",
      }).success,
    ).toBe(true);
    expect(
      publicationItemSchema.safeParse({
        ...ITEM,
        status: "status_unavailable",
        reason: "dispatch_unconfirmed",
      }).success,
    ).toBe(true);
  });

  it("refuses a reason or run link on another status, and unknown keys", () => {
    expect(
      publicationItemSchema.safeParse({
        ...ITEM,
        reason: "dispatch_unconfirmed",
      }).success,
    ).toBe(false);
    expect(
      publicationItemSchema.safeParse({
        ...ITEM,
        status: "deploying",
        runUrl: "https://github.com/owner/repo/actions/runs/123",
      }).success,
    ).toBe(false);
    expect(
      publicationItemSchema.safeParse({ ...ITEM, token: "x" }).success,
    ).toBe(false);
  });

  it("accepts only GitHub run links built from a numeric id", () => {
    expect(
      runUrlSchema.safeParse("https://github.com/owner/repo/actions/runs/1")
        .success,
    ).toBe(true);
    for (const url of [
      "https://github.com/owner/repo/actions/runs/0",
      "https://github.com/owner/repo/actions/runs/1?x=1",
      "https://example.com/owner/repo/actions/runs/1",
      "http://github.com/owner/repo/actions/runs/1",
      "https://github.com/owner/repo/actions/runs/abc",
    ]) {
      expect(runUrlSchema.safeParse(url).success, url).toBe(false);
    }
  });

  it("validates the site-level response", () => {
    expect(
      sitePublicationSchema.safeParse({
        publicOrigin: "https://example.pages.dev",
        items: [ITEM],
        removals: [
          {
            id: "8",
            status: "requested",
            reason: "deploying",
            requestedAt: "2026-12-24T10:00:00.000Z",
          },
        ],
      }).success,
    ).toBe(true);
    expect(
      sitePublicationSchema.safeParse({
        publicOrigin: "https://example.pages.dev/path",
        items: [],
        removals: [],
      }).success,
    ).toBe(false);
  });
});
