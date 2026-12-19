// The editor's serial specs (story 8.3), after every parallel editor spec
// (playwright.config.ts `cms-editor-serial`), one at a time:
//
// - session expiry with sessions of their own: backup codes, which the API
//   verifies one at a time (sign-out.spec.ts). Budget: 7 of the editor
//   server's 10 backup codes here (one for [Save and preview], story 8.8),
//   1 in editor.setup.ts (at most 8);
// - the create reconciliation, which compares the server's whole Project
//   list, so no other test may create a Project meanwhile;
// - the post-sign-in focus (an authenticator code: the probe has one free
//   code in the server's first 30 s, the enrolment claimed the next) and
//   the document title over a whole session (a backup code).
import { CSRF_HEADER } from "@portfolio/contracts";
import { expect, test, type Page, type Request } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  clientAddress,
  CMS_EDITOR_URL,
  EDITOR_STATE,
  expectGate,
  pageAlert,
  projectIds,
  readProject,
  recordTitles,
  saveElsewhere,
  seedProject,
  signInWithBackupCode,
  submitPassword,
  totpCode,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import { expectBlocks, field, typeRichText } from "@e2e/support/editor";
import { reflowProblems } from "@e2e/support/reflow";

test.describe.configure({ mode: "serial" });

const SAVED = /^Saved \d\d:\d\d$/;
const FAILED = "Could not save. Your changes are still here.";
const EXPIRED =
  "Your session has expired. Your edits on this page are kept. Sign in again in a new tab, then Save.";

const saveButton = (page: Page) =>
  page
    .getByRole("region", { name: "Editor actions" })
    .getByRole("button", { name: /^(Save|Saving…)$/ });
const status = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" }).getByRole("status");

/** Ends the page's own session on the server, as the 12-hour expiry would. */
async function endSession(page: Page) {
  const status = await page.evaluate(
    async ([name, value]) =>
      (
        await fetch("/api/auth/sign-out", {
          method: "POST",
          headers: { [name]: value },
        })
      ).status,
    [CSRF_HEADER.name, CSRF_HEADER.value] as const,
  );
  expect(status).toBe(200);
}

/** Signs in with a backup code in a new tab opened from the banner's link. */
async function signInFromBanner(page: Page) {
  const link = page.getByRole("link", { name: "Sign in (opens in a new tab)" });
  await expect(link).toHaveAttribute("target", "_blank");
  const [tab] = await Promise.all([
    page.context().waitForEvent("page"),
    link.click(),
  ]);
  await expectGate(tab);
  await signInWithBackupCode(tab, tab.request, CMS_EDITOR_URL);
  await expect(
    tab.getByRole("heading", { level: 1, name: "Projects" }),
  ).toBeVisible();
  await tab.close();
}

/** A fresh signed-out context's own sign-in, then an editor with an edit. */
async function editWithOwnSession(
  page: Page,
  workerIndex: number,
  title: string,
) {
  // Every page of the context (the banner's new tab too) uses this key.
  await page
    .context()
    .setExtraHTTPHeaders({ "x-forwarded-for": clientAddress(workerIndex) });
  const seeded = await seedProject(page.request, {
    body: { title: { en: title } },
    governance: {},
  });
  await page.goto(`/projects/edit/?id=${seeded.id}`);
  await signInWithBackupCode(page, page.request, CMS_EDITOR_URL);
  await expect(field(page, "Title EN")).toHaveValue(title);
  await typeRichText(
    page,
    field(page, "Summary EN"),
    "Kept through expiry",
    "",
    "Two",
  );
  return seeded;
}

test.describe("session expiry", () => {
  test("[Save and preview] after expiry: the banner, the edits kept, and no Preview (story 8.8)", async ({
    page,
  }, testInfo) => {
    const seeded = await editWithOwnSession(
      page,
      testInfo.workerIndex,
      "Synthetic preview expiry",
    );
    await endSession(page);
    await page
      .getByRole("region", { name: "Editor actions" })
      .getByRole("button", { name: "Preview", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Save before previewing?" })
      .getByRole("button", { name: "Save and preview" })
      .click();
    await expect(pageAlert(page).filter({ hasText: EXPIRED })).toBeVisible();
    await expect(page).toHaveURL(/\/projects\/edit\/\?id=/);
    await expectBlocks(field(page, "Summary EN"), [
      "Kept through expiry",
      "",
      "Two",
    ]);
    await expect(status(page)).toHaveText("Unsaved changes");
    expect(
      (await readProject(page.request, seeded.id)).body.summary,
    ).toBeUndefined();
  });

  test("the banner keeps the edits; after signing in again, Save sends the original If-Match", async ({
    page,
  }, testInfo) => {
    const watch = await watchPage(page);
    const seeded = await editWithOwnSession(
      page,
      testInfo.workerIndex,
      "Synthetic expiry",
    );
    await endSession(page);

    await saveButton(page).click();
    const banner = pageAlert(page).filter({ hasText: EXPIRED });
    await expect(banner).toBeVisible();
    await expect(banner).toBeFocused();
    await expectBlocks(field(page, "Summary EN"), [
      "Kept through expiry",
      "",
      "Two",
    ]);
    await expect(status(page)).toHaveText("Unsaved changes");
    // No sign-in gate replaces the editor.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Synthetic expiry",
    );
    await expectNoBlockingViolations(page);
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await reflowProblems(page)).toEqual([]);
    await page.setViewportSize({ width: 1280, height: 800 });

    await signInFromBanner(page);
    const put = page.waitForRequest((request) => request.method() === "PUT");
    await saveButton(page).click();
    expect((await put).headers()["if-match"]).toBe(seeded.etag);
    await expect(status(page)).toHaveText(SAVED);
    await expect(banner).toHaveCount(0);
    expect((await readProject(page.request, seeded.id)).body.summary).toEqual({
      en: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Kept through expiry" }],
          },
          { type: "paragraph" },
          { type: "paragraph", content: [{ type: "text", text: "Two" }] },
        ],
      },
    });
    await watch.expectClean();
  });

  test("a change saved elsewhere meanwhile shows the conflict instead, edits kept; an expiry during Keep keeps the conflict", async ({
    page,
  }, testInfo) => {
    const seeded = await editWithOwnSession(
      page,
      testInfo.workerIndex,
      "Synthetic expiry conflict",
    );
    await endSession(page);
    await saveButton(page).click();
    await expect(pageAlert(page).filter({ hasText: EXPIRED })).toBeFocused();

    const elsewhere = await saveElsewhere(
      page.request,
      seeded.id,
      seeded.etag,
      {
        body: { title: { en: "Synthetic changed elsewhere" } },
        governance: {},
      },
    );
    await signInFromBanner(page);
    await saveButton(page).click();
    await expect(
      page.getByText(/^This item was saved elsewhere at \d\d:\d\d\. /),
    ).toBeVisible();
    await expectBlocks(field(page, "Summary EN"), [
      "Kept through expiry",
      "",
      "Two",
    ]);
    await expect(status(page)).toHaveText("Unsaved changes");
    expect((await readProject(page.request, seeded.id)).body.title).toEqual({
      en: "Synthetic changed elsewhere",
    });

    // Story 8.5: the session ends again and Keep is confirmed. The session
    // banner shows; the conflict, its Keep and its 412 ETag stay; nothing
    // retries. (Folded into this test: one more backup code, not two.)
    const conflict = pageAlert(page).filter({ hasText: /were not saved\./ });
    const keep = conflict.getByRole("button", { name: "Keep my version" });
    const confirmKeep = () =>
      page
        .getByRole("dialog", { name: "Keep your version?" })
        .getByRole("button", { name: "Keep my version" })
        .click();
    const puts: Request[] = [];
    page.on("request", (request) => {
      if (request.method() === "PUT") puts.push(request);
    });
    await endSession(page);
    await keep.click();
    await confirmKeep();
    await expect(pageAlert(page).filter({ hasText: EXPIRED })).toBeFocused();
    await expect(keep).toBeVisible();
    await expect(field(page, "Title EN")).toHaveValue(
      "Synthetic expiry conflict",
    );
    await expectBlocks(field(page, "Summary EN"), [
      "Kept through expiry",
      "",
      "Two",
    ]);
    await expect(status(page)).toHaveText("Unsaved changes");
    expect(puts).toHaveLength(1);

    await signInFromBanner(page);
    await keep.click();
    await confirmKeep();
    await expect(status(page)).toHaveText(SAVED);
    expect(puts.map((put) => put.headers()["if-match"])).toEqual([
      elsewhere.etag,
      elsewhere.etag,
    ]);
    const stored = await readProject(page.request, seeded.id);
    expect({ body: stored.body, governance: stored.governance }).toEqual({
      body: {
        title: { en: "Synthetic expiry conflict" },
        summary: {
          en: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Kept through expiry" }],
              },
              { type: "paragraph" },
              { type: "paragraph", content: [{ type: "text", text: "Two" }] },
            ],
          },
        },
      },
      governance: {},
    });
  });
});

test.describe("a create whose outcome is unknown", () => {
  test.use({ storageState: EDITOR_STATE });

  test.beforeEach(async ({ page }, testInfo) => {
    await useOwnClient(page, testInfo.workerIndex);
  });

  test("a lost response: Try again adopts the one new Project, without a second POST", async ({
    page,
    request,
  }) => {
    const watch = await watchPage(page);
    await page.goto("/projects/edit/");
    await field(page, "Title EN").fill("Synthetic lost create");
    const before = await projectIds(request);
    await page.route("**/api/projects", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fetch();
      await route.abort();
    });
    await saveButton(page).click();
    await expect(pageAlert(page)).toContainText(FAILED);
    await expect(page).toHaveURL(/\/projects\/edit\/$/);
    await page.unroute("**/api/projects");

    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(status(page)).toHaveText(SAVED);
    expect(posts).toEqual([]);
    const after = await projectIds(request);
    const added = after.filter((id) => !before.includes(id));
    expect(added).toHaveLength(1);
    await expect(page).toHaveURL(`/projects/edit/?id=${added[0]}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Synthetic lost create",
    );

    // The adopted ETag is the item's: the next Save is accepted.
    const etag = (await readProject(request, added[0])).etag;
    const put = page.waitForRequest((request) => request.method() === "PUT");
    await typeRichText(page, field(page, "Role EN"), "Next");
    await saveButton(page).click();
    expect((await put).headers()["if-match"]).toBe(etag);
    await expect(status(page)).toHaveText(SAVED);
    expect(await projectIds(request)).toHaveLength(after.length);
    await watch.expectClean();
  });

  test("a create that never reached the API is not repeated until the Owner creates it explicitly", async ({
    page,
    request,
  }) => {
    const watch = await watchPage(page);
    await page.goto("/projects/edit/");
    await field(page, "Title EN").fill("Synthetic unresolved create");
    const before = await projectIds(request);
    await page.route("**/api/projects", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await saveButton(page).click();
    await expect(pageAlert(page)).toContainText(FAILED);
    await page.unroute("**/api/projects");

    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });
    await page.getByRole("button", { name: "Try again" }).click();
    const unresolved = pageAlert(page).filter({
      hasText: "Could not confirm whether this project was created.",
    });
    await expect(unresolved).toBeVisible();
    await expect(
      unresolved.getByRole("link", { name: "Projects (opens in a new tab)" }),
    ).toHaveAttribute("target", "_blank");
    await expect(field(page, "Title EN")).toHaveValue(
      "Synthetic unresolved create",
    );
    await expectNoBlockingViolations(page);
    await page.getByRole("button", { name: "Check again" }).click();
    await expect(unresolved).toBeVisible();
    // Save is a check too, never a POST.
    await saveButton(page).click();
    await expect(unresolved).toBeVisible();
    expect(posts).toEqual([]);
    expect(await projectIds(request)).toEqual(before);

    await page.getByRole("button", { name: "Create as a new project" }).click();
    await expect(status(page)).toHaveText(SAVED);
    expect(posts).toHaveLength(1);
    const added = (await projectIds(request)).filter(
      (id) => !before.includes(id),
    );
    expect(added).toHaveLength(1);
    await expect(page).toHaveURL(`/projects/edit/?id=${added[0]}`);
    await watch.expectClean();
  });
});

test.describe("focus and title over a session", () => {
  async function signInWithTotp(page: Page) {
    await submitPassword(page);
    await page
      .getByLabel("Authenticator code")
      .fill(await totpCode(page.request, CMS_EDITOR_URL));
    await page.getByRole("button", { name: "Verify code" }).click();
  }

  test("the H1 takes focus once after sign-in, then on each navigation", async ({
    page,
  }, testInfo) => {
    await useOwnClient(page, testInfo.workerIndex);
    const { id } = await seedProject(page.request, {
      body: { title: { en: "Synthetic focus" } },
      governance: {},
    });
    await page.goto("/projects/");
    await signInWithTotp(page);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Projects");
    await expect(heading).toBeFocused();

    await page.getByRole("link", { name: "Synthetic focus" }).first().click();
    await expect(page).toHaveURL(`/projects/edit/?id=${id}`);
    await expect(heading).toHaveText("Synthetic focus");
    await expect(heading).toBeFocused();
    await page
      .getByRole("navigation", { name: "CMS" })
      .getByRole("link", { name: "Projects" })
      .click();
    await expect(heading).toHaveText("Projects");
    await expect(heading).toBeFocused();

    // A load is not a navigation: nothing takes focus.
    await page.reload();
    await expect(heading).toHaveText("Projects");
    await expect(heading).not.toBeFocused();
  });

  test("the title is Portfolio CMS throughout, marked only while unsaved", async ({
    page,
  }, testInfo) => {
    await useOwnClient(page, testInfo.workerIndex);
    const titles = await recordTitles(page);
    const { id } = await seedProject(page.request, {
      body: { title: { en: "Synthetic title" } },
      governance: {},
    });
    // Direct entry, signed out: the gate.
    await page.goto(`/projects/edit/?id=${id}`);
    await expectGate(page);
    await signInWithBackupCode(page, page.request, CMS_EDITOR_URL);
    await expect(field(page, "Title EN")).toHaveValue("Synthetic title");
    await page.reload();
    await expect(field(page, "Title EN")).toHaveValue("Synthetic title");
    // The one change: the unsaved marker, cleared by a confirmed Save.
    await typeRichText(page, field(page, "Role EN"), "Marked");
    await expect(page).toHaveTitle("• Portfolio CMS");
    await saveButton(page).click();
    await expect(status(page)).toHaveText(SAVED);
    await expect(page).toHaveTitle("Portfolio CMS");
    await page.goto("/");
    await expect(page).toHaveURL(/\/projects\/$/);
    await expect(page.getByRole("table")).toBeVisible();
    await page
      .getByRole("navigation", { name: "CMS" })
      .getByRole("button", { name: "Sign out" })
      .click();
    await page
      .getByRole("dialog", { name: "Sign out?" })
      .getByRole("button", { name: "Sign out" })
      .click();
    await expectGate(page);
    expect(await titles()).toEqual([
      "Portfolio CMS",
      "• Portfolio CMS",
      "Portfolio CMS",
    ]);
  });
});
