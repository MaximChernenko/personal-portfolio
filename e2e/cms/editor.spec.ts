// The Project editor on the real API (story 8.3), on the editor server with
// the shared session (editor.setup.ts). Each test seeds its own Project
// through the test routes, so tests run in parallel and never touch the
// seeded server's list. Interception: holding a request (then continuing
// it), aborting one, or `route.fetch()` then abort (the response is lost
// after the API answered). Nothing here fakes a response.
import { readFileSync } from "node:fs";
import { expect, test, type Page, type Request } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  EDITOR_STATE,
  expectCentredLoadError,
  pageAlert,
  readProject,
  saveElsewhere,
  seedProject,
  useOwnClient,
  watchPage,
  type ProjectContent,
} from "@e2e/support/cms";
import {
  datePicker,
  expectBlocks,
  field,
  showLocale,
  typeRichText,
} from "@e2e/support/editor";
import { reflowProblems } from "@e2e/support/reflow";

test.use({ storageState: EDITOR_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const SAVED = /^Saved \d\d:\d\d$/;
const FAILED = "Could not save. Your changes are still here.";

let titles = 0;
/** A synthetic, unique title. */
const uniqueTitle = (what: string) =>
  `Synthetic ${what} ${Date.now().toString(36)}-${(titles += 1)}`;

const paragraphs = (...lines: string[]) => ({
  type: "doc",
  content: lines.map((line) =>
    line === ""
      ? { type: "paragraph" }
      : { type: "paragraph", content: [{ type: "text", text: line }] },
  ),
});

const saveButton = (page: Page) =>
  page
    .getByRole("region", { name: "Editor actions" })
    .getByRole("button", { name: /^(Save|Saving…)$/ });
const status = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" }).getByRole("status");

async function openEditor(page: Page, id: string) {
  await page.goto(`/projects/edit/?id=${id}`);
  await expect(field(page, "Title EN")).toBeVisible();
}

/** Every request the page sends to `/api/projects…`, as "METHOD path". */
function recordWrites(page: Page): Request[] {
  const writes: Request[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/projects") && request.method() !== "GET") {
      writes.push(request);
    }
  });
  return writes;
}

test("creates a Project on its first Save, in both locales", async ({
  page,
}) => {
  const watch = await watchPage(page);
  const title = uniqueTitle("created");
  await page.goto("/projects/");
  await page.getByRole("link", { name: "New project" }).click();
  await expect(page).toHaveURL(/\/projects\/edit\/$/);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("New project");
  await expect(heading).toBeFocused();
  await expect(
    page.getByText("Never published. Only you can see it."),
  ).toBeVisible();
  await expect(status(page)).toHaveText("");

  await field(page, "Title EN").fill(title);
  await showLocale(page, "Title", "УКР");
  await field(page, "Title УКР").fill("Синтетичний проєкт");
  await typeRichText(
    page,
    field(page, "Summary EN"),
    "First line",
    "",
    "Third line",
  );
  await expect(status(page)).toHaveText("Unsaved changes");
  const entries = await page.evaluate(() => history.length);
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
  await expect(page).toHaveURL(/\/projects\/edit\/\?id=[1-9][0-9]*$/);
  // By replace, and the focus stays on Save.
  expect(await page.evaluate(() => history.length)).toBe(entries);
  await expect(saveButton(page)).toBeFocused();
  await expect(heading).toHaveText(title);

  await page.reload();
  await expect(field(page, "Title EN")).toHaveValue(title);
  await expect(field(page, "Title УКР")).toHaveValue("Синтетичний проєкт");
  await expectBlocks(field(page, "Summary EN"), [
    "First line",
    "",
    "Third line",
  ]);
  await page
    .getByRole("navigation", { name: "CMS" })
    .getByRole("link", { name: "Projects" })
    .click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await watch.expectClean();
});

test("edits a Project: the status, the title marker and a confirmed Save", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("edited") } },
    governance: {},
  });
  await openEditor(page, id);
  await expect(page).toHaveTitle("Portfolio CMS");
  await expect(status(page)).toHaveText("");
  await expect(
    page.getByRole("navigation", { name: "CMS" }).getByRole("link", {
      name: "Projects",
    }),
  ).toHaveAttribute("aria-current", "true");

  await typeRichText(page, field(page, "Role EN"), "Lead");
  await expect(status(page)).toHaveText("Unsaved changes");
  await expect(page).toHaveTitle("• Portfolio CMS");
  // Undoing the edit is clean again.
  await typeRichText(page, field(page, "Role EN"));
  await expect(status(page)).toHaveText("");
  await expect(page).toHaveTitle("Portfolio CMS");

  await typeRichText(page, field(page, "Role EN"), "Lead engineer");
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
  await expect(page).toHaveTitle("Portfolio CMS");
  await expect(saveButton(page)).toBeFocused();
  const stored = await readProject(request, id);
  expect(stored.body.role).toEqual({ en: paragraphs("Lead engineer") });
  await watch.expectClean();
});

test("a second Save while one runs is ignored; edits made meanwhile stay unsaved", async ({
  page,
  request,
}) => {
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("in flight") } },
    governance: {},
  });
  await openEditor(page, id);
  const writes = recordWrites(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/projects/*", async (route) => {
    if (route.request().method() === "PUT") await held;
    await route.continue();
  });

  await typeRichText(page, field(page, "Role EN"), "Sent");
  await saveButton(page).click();
  await expect(saveButton(page)).toHaveText("Saving…");
  await expect(saveButton(page)).toHaveAttribute("aria-disabled", "true");
  // Still focusable and operable: pressing it again does nothing.
  await expect(saveButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await typeRichText(page, field(page, "Role EN"), "Typed while saving");
  release();
  await expect(saveButton(page)).toHaveText("Save");
  expect(writes.filter((write) => write.method() === "PUT")).toHaveLength(1);
  await expectBlocks(field(page, "Role EN"), ["Typed while saving"]);
  await expect(status(page)).toHaveText("Unsaved changes");
  expect((await readProject(request, id)).body.role).toEqual({
    en: paragraphs("Sent"),
  });
});

test("changing only the title keeps every other stored field exactly", async ({
  page,
  request,
}) => {
  const seed: ProjectContent = {
    body: {
      title: { en: uniqueTitle("lossless"), uk: "Назва" },
      summary: {
        en: paragraphs("", "First", "", "", "Last 😀", ""),
        uk: paragraphs("Перший", "", "Останній"),
      },
      role: { uk: paragraphs("") },
      keyOutcomes: { en: paragraphs("مرحبا", "\u2067isolated\u2069") },
      technologies: ["TypeScript", "PostgreSQL"],
      period: { start: { year: 2024, month: 3 } },
    },
    governance: { evidenceLabel: "personal", ndaSensitive: false },
  };
  const { id } = await seedProject(request, seed);
  await openEditor(page, id);
  await expectBlocks(field(page, "Summary EN"), [
    "",
    "First",
    "",
    "",
    "Last 😀",
    "",
  ]);
  await expect(page.getByLabel("Ongoing")).toBeChecked();
  await field(page, "Title EN").fill("Synthetic renamed");
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);

  const stored = await readProject(request, id);
  expect(stored.body).toEqual({
    ...seed.body,
    title: { en: "Synthetic renamed", uk: "Назва" },
  });
  expect(stored.governance).toEqual(seed.governance);
});

test("one invalid field: its error, nothing sent, content kept", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("invalid") } },
    governance: {},
  });
  await openEditor(page, id);
  const writes = recordWrites(page);
  const long = "x".repeat(201);
  await field(page, "Title EN").fill(long);
  await saveButton(page).click();
  const input = field(page, "Title EN");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(input).toBeFocused();
  await expect(page.getByText("Use at most 200 characters.")).toBeVisible();
  await expect(input).toHaveAccessibleDescription(
    /Required.*Use at most 200 characters\./,
  );
  await expect(input).toHaveValue(long);
  await expect(status(page)).toHaveText("Unsaved changes");
  expect(writes).toEqual([]);
  await watch.expectClean();
});

test("two invalid fields: the summary takes focus and links each input, showing a hidden locale", async ({
  page,
  request,
}) => {
  const { id } = await seedProject(request, {
    body: {
      title: { en: uniqueTitle("summary") },
      period: {
        start: { year: 2024, month: 3 },
        end: { year: 2024, month: 9 },
      },
    },
    governance: {},
  });
  await openEditor(page, id);
  const bell = "Назва \u0007";
  await showLocale(page, "Title", "УКР");
  await field(page, "Title УКР").fill(bell);
  await showLocale(page, "Title", "EN");
  // A start, no end and not Ongoing: the CMS's period rule.
  await datePicker(page, "End date").click();
  await page
    .getByRole("dialog", { name: "End date" })
    .getByRole("button", { name: "Clear date" })
    .click();
  await saveButton(page).click();
  const summary = page.getByRole("group", {
    name: "Not saved. Fix 2 fields. Your content is kept.",
  });
  await expect(summary).toBeFocused();
  await expect(summary.getByRole("link")).toHaveText([
    "Title, Ukrainian: Remove the character U+0007: it cannot be saved.",
    "End date: Enter the end month and year, or choose Ongoing.",
  ]);
  // The error in the hidden locale is named on the field and its switch.
  await expect(
    page.getByText(
      "Ukrainian: Remove the character U+0007: it cannot be saved.",
      {
        exact: true,
      },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Title language" }).getByRole("button", {
      name: "УКР, has an error",
    }),
  ).toBeVisible();
  await summary.getByRole("link", { name: /^Title, Ukrainian:/ }).click();
  await expect(field(page, "Title УКР")).toBeFocused();
  await expect(field(page, "Title УКР")).toHaveValue(bell);
  await summary.getByRole("link", { name: /^End date:/ }).click();
  await expect(datePicker(page, "End date")).toBeFocused();
  await expectNoBlockingViolations(page);
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await reflowProblems(page), `${width}px`).toEqual([]);
  }

  // Dynamic validation (refinement 2026-12-20): each fix clears its error,
  // its summary line and the count at once, before any Save; once nothing
  // is left the summary goes.
  await field(page, "Title УКР").fill("Назва");
  await expect(field(page, "Title УКР")).not.toHaveAttribute("aria-invalid");
  const left = page.getByRole("group", {
    name: "Not saved. Fix 1 field. Your content is kept.",
  });
  await expect(left.getByRole("link")).toHaveText([
    "End date: Enter the end month and year, or choose Ongoing.",
  ]);
  await expect(
    page.getByRole("group", { name: "Title language" }).getByRole("button", {
      name: "УКР, has an error",
    }),
  ).toHaveCount(0);
  await page.getByLabel("Ongoing").check();
  await expect(left).toHaveCount(0);
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
});

test("a Save that never reached the API fails, keeps everything, and Try again saves", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id, etag } = await seedProject(request, {
    body: { title: { en: uniqueTitle("aborted") } },
    governance: {},
  });
  await openEditor(page, id);
  await page.route("**/api/projects/*", (route) =>
    route.request().method() === "PUT" ? route.abort() : route.continue(),
  );
  await typeRichText(
    page,
    field(page, "Key outcomes EN"),
    "Outcome",
    "",
    "More",
  );
  await saveButton(page).click();
  await expect(pageAlert(page)).toContainText(FAILED);
  await expectBlocks(field(page, "Key outcomes EN"), ["Outcome", "", "More"]);
  await expect(status(page)).toHaveText("Unsaved changes");
  await expectNoBlockingViolations(page);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await reflowProblems(page)).toEqual([]);

  await page.unroute("**/api/projects/*");
  const put = page.waitForRequest((request) => request.method() === "PUT");
  await page.getByRole("button", { name: "Try again" }).click();
  expect((await put).headers()["if-match"]).toBe(etag);
  await expect(status(page)).toHaveText(SAVED);
  await expect(pageAlert(page)).toHaveCount(0);
  await watch.expectClean();
});

test("a Save whose response was lost is reconciled on Try again, without a false conflict", async ({
  page,
  request,
}) => {
  const { id, etag } = await seedProject(request, {
    body: { title: { en: uniqueTitle("lost put") } },
    governance: {},
  });
  await openEditor(page, id);
  // The API saves it; the browser never sees the answer.
  await page.route("**/api/projects/*", async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await typeRichText(page, field(page, "Role EN"), "Saved but unseen");
  await saveButton(page).click();
  await expect(pageAlert(page)).toContainText(FAILED);
  expect((await readProject(request, id)).body.role).toEqual({
    en: paragraphs("Saved but unseen"),
  });

  await page.unroute("**/api/projects/*");
  const put = page.waitForRequest((request) => request.method() === "PUT");
  await page.getByRole("button", { name: "Try again" }).click();
  expect((await put).headers()["if-match"]).toBe(etag);
  await expect(status(page)).toHaveText(SAVED);
  await expect(pageAlert(page)).toHaveCount(0);
  await expect(page.getByText(/were not saved\.$/)).toHaveCount(0);

  // The adopted ETag is current: the next Save is accepted.
  await typeRichText(page, field(page, "Role EN"), "Then edited");
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
});

test("a stale Save shows the conflict, keeps the edits and never retries", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const seeded = await seedProject(request, {
    body: { title: { en: uniqueTitle("stale") } },
    governance: {},
  });
  await openEditor(page, seeded.id);
  await saveElsewhere(request, seeded.id, seeded.etag, {
    body: { title: { en: "Synthetic saved elsewhere" } },
    governance: {},
  });
  const writes = recordWrites(page);
  await typeRichText(page, field(page, "Summary EN"), "Mine");
  await saveButton(page).click();
  // The conflict banner (story 8.5; editor-conflict.spec.ts drives it).
  const alert = page.getByText(
    /^This item was saved elsewhere at \d\d:\d\d\. Your edits are still here and were not saved\.$/,
  );
  await expect(alert).toBeVisible();
  await expect(alert.locator("..")).toBeFocused();
  await expectBlocks(field(page, "Summary EN"), ["Mine"]);
  await expect(status(page)).toHaveText("Unsaved changes");
  expect(writes).toHaveLength(1);
  // The If-Match is never replaced by the conflict: the next Save is stale too.
  await saveButton(page).click();
  await expect(alert).toBeVisible();
  expect(writes.map((write) => write.headers()["if-match"])).toEqual([
    seeded.etag,
    seeded.etag,
  ]);
  expect((await readProject(request, seeded.id)).body.title).toEqual({
    en: "Synthetic saved elsewhere",
  });
  await expectNoBlockingViolations(page);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await reflowProblems(page)).toEqual([]);
  await watch.expectClean();
});

test("a missing or malformed id shows not found with a way back", async ({
  page,
}) => {
  const watch = await watchPage(page);
  for (const id of ["999999999", "abc"]) {
    await page.goto(`/projects/edit/?id=${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Project not found.",
    );
    await expect(
      page.getByRole("main").getByRole("link", { name: "Back to projects" }),
    ).toBeVisible();
  }
  await expectNoBlockingViolations(page);
  await watch.expectClean();
});

test("leaving in the app asks first; Stay keeps everything, Leave goes", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("leave") } },
    governance: {},
  });
  await openEditor(page, id);
  const url = page.url();
  await typeRichText(page, field(page, "Summary EN"), "Unsaved text");
  const nav = page.getByRole("navigation", { name: "CMS" });
  const dialog = page.getByRole("dialog", { name: "Leave without saving?" });

  await nav.getByRole("link", { name: "Projects" }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription(
    "Your unsaved changes on this page will be lost.",
  );
  await expect(
    dialog.getByRole("button", { name: "Stay on page" }),
  ).toBeFocused();
  // axe covers this dialog in the filled-editor test below.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(page.url()).toBe(url);
  await expectBlocks(field(page, "Summary EN"), ["Unsaved text"]);

  // Sign out asks once, in its own dialog, which names the unsaved changes
  // too (story 8.5). Cancel: the shared session, the URL and the edits stay.
  const signOut = page.getByRole("dialog", { name: "Sign out?" });
  await nav.getByRole("button", { name: "Sign out" }).click();
  await expect(signOut).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(signOut).toHaveAccessibleDescription(
    "You will need to sign in again using your password and two-factor authentication. Your unsaved changes on this page will be lost.",
  );
  await expect(signOut.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expect(signOut.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expectNoBlockingViolations(page);
  await signOut.getByRole("button", { name: "Cancel" }).click();
  await expect(signOut).toBeHidden();
  await expect(nav.getByRole("button", { name: "Sign out" })).toBeFocused();
  expect(page.url()).toBe(url);
  await expectBlocks(field(page, "Summary EN"), ["Unsaved text"]);
  await expect(page).toHaveTitle("• Portfolio CMS");

  await nav.getByRole("link", { name: "Projects" }).click();
  await dialog.getByRole("button", { name: "Leave and lose changes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page).toHaveTitle("Portfolio CMS");
  await watch.expectClean();
});

test("Back while unsaved asks; Stay keeps the URL, content and state; Leave goes back once", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const title = uniqueTitle("back");
  await seedProject(request, {
    body: { title: { en: title } },
    governance: {},
  });
  await page.goto("/projects/");
  await page.getByRole("link", { name: title }).click();
  await expect(field(page, "Title EN")).toHaveValue(title);
  const url = page.url();
  await field(page, "Role EN").click();
  await page.keyboard.type("Typed");
  await expect(status(page)).toHaveText("Unsaved changes");
  const dialog = page.getByRole("dialog", { name: "Leave without saving?" });

  await page.goBack();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Stay on page" }).click();
  await expect(dialog).toBeHidden();
  expect(page.url()).toBe(url);
  await expectBlocks(field(page, "Role EN"), ["Typed"]);
  await expect(status(page)).toHaveText("Unsaved changes");
  await expect(page).toHaveTitle("• Portfolio CMS");

  // Again: Stay re-armed the guard.
  await page.goBack();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Leave and lose changes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects");
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(dialog).toBeHidden();
  await expect(page).toHaveTitle("Portfolio CMS");
  await watch.expectClean();
});

test("Leave after Back still leaves when the editor opened the tab", async ({
  page,
  request,
}) => {
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("first entry") } },
    governance: {},
  });
  // A new tab opened straight on the editor: its first history entry.
  await page.goto("/projects/");
  const [tab] = await Promise.all([
    page.waitForEvent("popup"),
    page.evaluate((url) => window.open(url), `/projects/edit/?id=${id}`),
  ]);
  await expect(field(tab, "Title EN")).toBeVisible();
  expect(await tab.evaluate(() => history.length)).toBe(1);
  await field(tab, "Role EN").click();
  await tab.keyboard.type("Typed");
  const dialog = tab.getByRole("dialog", { name: "Leave without saving?" });
  await tab.goBack();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Leave and lose changes" }).click();
  await expect(tab.getByRole("heading", { level: 1 })).toHaveText("Projects");
  await expect(tab).toHaveURL(/\/projects\/$/);
  await expect(dialog).toBeHidden();
});

test("after a confirmed Save, one Back leaves without a prompt", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("saved back");
  await seedProject(request, {
    body: { title: { en: title } },
    governance: {},
  });
  await page.goto("/projects/");
  await page.getByRole("link", { name: title }).click();
  await field(page, "Role EN").click();
  await page.keyboard.type("Saved");
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("reload or close while unsaved gets the browser's warning; clean does not", async ({
  page,
  request,
}) => {
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("unload") } },
    governance: {},
  });
  await openEditor(page, id);
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.type());
    void dialog.dismiss();
  });
  await field(page, "Role EN").click();
  await page.keyboard.type("Unsaved");
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => dialogs).toEqual(["beforeunload"]);
  expect(page.isClosed()).toBe(false);
  await expectBlocks(field(page, "Role EN"), ["Unsaved"]);

  await typeRichText(page, field(page, "Role EN"));
  await expect(status(page)).toHaveText("");
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => page.isClosed()).toBe(true);
  expect(dialogs).toEqual(["beforeunload"]);
});

test("the filled editor and the leave dialog pass axe and reflow at 320px", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedProject(request, {
    body: {
      title: { en: uniqueTitle("filled"), uk: "Синтетична назва" },
      summary: { en: paragraphs("A summary.") },
      technologies: ["TypeScript"],
      period: {
        start: { year: 2023, month: 1 },
        end: { year: 2024, month: 6 },
      },
    },
    governance: { evidenceLabel: "commercial", ndaSensitive: true },
  });
  await openEditor(page, id);
  await expect(
    page.getByText(
      "Always NDA-sensitive — set by the Commercial Evidence Label",
    ),
  ).toBeVisible();
  await expect(field(page, "Title УКР")).toHaveAttribute("lang", "uk");
  await expect(field(page, "Title EN")).toHaveAttribute(
    "aria-required",
    "true",
  );
  await expect(field(page, "Title УКР")).not.toHaveAttribute("aria-required");
  await expect(page.getByText("Ukrainian missing").first()).toBeVisible();
  await expectNoBlockingViolations(page);
  for (const width of [320, 360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await reflowProblems(page), `${width}px`).toEqual([]);
  }
  await typeRichText(page, field(page, "Summary EN"), "Changed");
  await page
    .getByRole("navigation", { name: "CMS" })
    .getByRole("link", { name: "Projects" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectNoBlockingViolations(page);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await reflowProblems(page)).toEqual([]);
  await watch.expectClean();
});

test("the CMS favicon is the site's, served, linked and decoded with no CSP violation", async ({
  page,
}) => {
  const watch = await watchPage(page);
  await page.goto("/projects/");
  const icon = page.locator('head link[rel="icon"]');
  await expect(icon).toHaveCount(1);
  const href = await icon.evaluate((link) => (link as HTMLLinkElement).href);
  expect(new URL(href).pathname).toBe("/favicon.ico");
  const response = await page.request.get(href);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/x-icon");
  expect(
    Buffer.compare(
      await response.body(),
      readFileSync("apps/site/app/favicon.ico"),
    ),
  ).toBe(0);
  const width = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image.naturalWidth;
  }, href);
  expect(width).toBeGreaterThan(0);
  await watch.expectClean();
});

test("the metadata stands in two top-aligned columns once its block is 880px wide, nav shown or hidden, and stacks below that", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("metadata") } },
    governance: {},
  });
  await openEditor(page, id);
  const technologies = page.locator("#project-technologies-label");
  const period = page.getByRole("group", { name: "Period" });
  const evidence = page.locator("#project-evidenceLabel-label");
  const nda = page.locator("#project-ndaSensitive");
  const layouts = new Set<string>();

  async function check(label: string, reflow = true) {
    // The nav's slide (180ms) and the column change settle first.
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((motion) => motion.finished)),
    );
    const [t, p, e, n] = await Promise.all(
      [technologies, period, evidence, nda].map(async (part) => {
        const box = await part.boundingBox();
        expect(box, label).not.toBeNull();
        return box!;
      }),
    );
    // The query container's own width decides, whatever the viewport.
    const width = await technologies.evaluate((element) => {
      let node = element.parentElement;
      while (node && getComputedStyle(node).containerName !== "editor-metadata")
        node = node.parentElement;
      return node?.getBoundingClientRect().width ?? 0;
    });
    // Reading order is kept in both layouts.
    expect(p.y, label).toBeGreaterThan(t.y);
    expect(n.y, label).toBeGreaterThan(e.y);
    if (width >= 880) {
      layouts.add("two columns");
      expect(Math.abs(e.y - t.y), `${label}: top-aligned`).toBeLessThanOrEqual(
        1,
      );
      expect(e.x, `${label}: right column`).toBeGreaterThanOrEqual(
        t.x + t.width,
      );
    } else {
      layouts.add("one column");
      expect(e.y, `${label}: stacked`).toBeGreaterThanOrEqual(
        p.y + p.height - 1,
      );
      expect(Math.abs(e.x - t.x), `${label}: one column`).toBeLessThanOrEqual(
        1,
      );
    }
    // The hidden nav is off-screen and invisible by design (shell.spec.ts).
    if (reflow) expect(await reflowProblems(page), label).toEqual([]);
  }

  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await check(`${width}px, nav shown`);
  }
  await page.getByRole("button", { name: "Hide navigation" }).click();
  await check("1280px, nav hidden", false);
  await page.getByRole("button", { name: "Show navigation" }).click();
  for (const width of [1024, 800, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await check(`${width}px`);
  }
  expect([...layouts].sort()).toEqual(["one column", "two columns"]);
  await watch.expectClean();
});

test("a project that cannot load says so in the centre, keeps the shell, and Try again loads it", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("load failure") } },
    governance: {},
  });
  // A network failure on the item's read only.
  await page.route(`**/api/projects/${id}`, (route) => route.abort());
  await page.goto(`/projects/edit/?id=${id}`);
  await expect(pageAlert(page)).toHaveText("Could not load this project.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Edit project",
  );
  await expect(
    page.getByRole("link", { name: "Back to projects" }),
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "CMS" })).toBeVisible();
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await expectCentredLoadError(page, 2);
    expect(await reflowProblems(page), `${width}px`).toEqual([]);
  }
  await expectNoBlockingViolations(page);

  await page.unroute(`**/api/projects/${id}`);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(field(page, "Title EN")).toHaveValue(/load failure/);
  await expect(pageAlert(page)).toHaveCount(0);
  await watch.expectClean();
});

test("Projects stays the current nav item across its section: list, new project and editor, whatever the query", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedProject(request, {
    body: { title: { en: uniqueTitle("nav") } },
    governance: {},
  });
  const nav = page.getByRole("navigation", { name: "CMS" });
  const projects = nav.getByRole("link", { name: "Projects" });
  const drawn = () =>
    projects.evaluate((element) => {
      const style = getComputedStyle(element);
      return [
        style.backgroundColor,
        style.borderInlineStartColor,
        style.borderBlockEndColor,
      ].join(" ");
    });

  // The column (from bp-max) and the top bar (below it).
  for (const width of [1440, 800]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/projects/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Projects",
    );
    await expect(projects).toHaveAttribute("aria-current", "page");
    const active = await drawn();
    // An item that is not current is drawn differently (Sign out).
    expect(
      await nav
        .getByRole("button", { name: "Sign out" })
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).not.toBe(active.split(" ")[0]);
    for (const url of [
      "/projects/edit/",
      `/projects/edit/?id=${id}`,
      `/projects/edit/?id=${id}&from=list`,
    ]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(projects, url).toHaveAttribute("aria-current", "true");
      expect(await drawn(), `${width}px ${url}`).toBe(active);
    }
  }
  await watch.expectClean();
});
