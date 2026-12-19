// The editor's stale-write conflict and Discard Pending Changes (story 8.5)
// on the real API, on the editor server with the shared session
// (editor.setup.ts). Each test seeds its own Project through the test
// routes, so tests run in parallel. "Elsewhere" is a second tab in the same
// signed-in context, or the test routes (save, publish, discard). Nothing
// intercepts the API; one test replaces the browser's clipboard with one
// that refuses, to show a failed Copy changes nothing. Synthetic data only.
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
  type Request,
} from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  discardElsewhere,
  EDITOR_STATE,
  pageAlert,
  publishElsewhere,
  readProject,
  saveElsewhere,
  seedProject,
  useOwnClient,
  watchPage,
  type ProjectContent,
  type StoredProject,
} from "@e2e/support/cms";
import { expectBlocks, field, typeRichText } from "@e2e/support/editor";
import { reflowProblems } from "@e2e/support/reflow";

test.use({ storageState: EDITOR_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const SAVED = /^Saved \d\d:\d\d$/;
const TIME = "\\d\\d:\\d\\d";
const KEPT = "Your edits are still here and were not saved.";
const PUBLISHED =
  "Your saved version is the published version. The status beside it says whether the public site shows it yet.";
const PENDING = "Published, but your saved edits are not published yet.";

let titles = 0;
/** A synthetic, unique title. */
const uniqueTitle = (what: string) =>
  `Synthetic ${what} ${Date.now().toString(36)}-${(titles += 1)}`;

const doc = (...lines: string[]) => ({
  type: "doc",
  content: lines.map((line) => ({
    type: "paragraph",
    content: [{ type: "text", text: line }],
  })),
});

/** Content the publish tier accepts (English Tier-1 fields, a label). */
const publishable = (title: string): ProjectContent => ({
  body: {
    title: { en: title },
    summary: { en: doc("Synthetic summary") },
    role: { en: doc("Synthetic role") },
    keyOutcomes: { en: doc("Synthetic outcome") },
  },
  governance: { evidenceLabel: "personal" },
});

/** A Published Project with Pending Changes: `live` and the pending save. */
async function seedPending(request: APIRequestContext, what: string) {
  const liveTitle = uniqueTitle(what);
  const pendingTitle = `${liveTitle} (pending)`;
  const live = publishable(liveTitle);
  const draft = await seedProject(request, live);
  const published = await publishElsewhere(request, draft.id, draft.etag);
  const pending = await saveElsewhere(request, draft.id, published.etag, {
    body: { ...live.body, title: { en: pendingTitle } },
    governance: live.governance,
  });
  return { live, liveTitle, pending, pendingTitle };
}

const saveButton = (page: Page) =>
  page
    .getByRole("region", { name: "Editor actions" })
    .getByRole("button", { name: /^(Save|Saving…)$/ });
const status = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" }).getByRole("status");
const stateBlock = (page: Page) =>
  page.getByRole("region", { name: "Content state" });
const banner = (page: Page) =>
  pageAlert(page).filter({
    hasText: /were not saved\.|The editor now shows the current version\./,
  });
/** The banner's text, without its buttons. */
const bannerText = (page: Page) => banner(page).locator("p").first();

async function openEditor(page: Page, id: string) {
  await page.goto(`/projects/edit/?id=${id}`);
  await expect(field(page, "Title EN")).toBeVisible();
}

/** Every request the page sends to `/api/projects…` that is not a GET. */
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

const stored = (project: StoredProject) => ({
  body: project.body,
  governance: project.governance,
});

test("saved elsewhere in another tab: Copy my changes, then a confirmed Keep my version", async ({
  page,
  request,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const watch = await watchPage(page);
  const title = uniqueTitle("two tabs");
  // Short, so the input shows all of it at 320 px.
  const mine = "Synthetic mine";
  const seeded = await seedProject(request, {
    body: { title: { en: title }, summary: { en: doc("Seeded summary") } },
    governance: {},
  });
  await openEditor(page, seeded.id);

  // Tab B saves first.
  const other = await page.context().newPage();
  await openEditor(other, seeded.id);
  await typeRichText(other, field(other, "Summary EN"), "Saved in tab B");
  await saveButton(other).click();
  await expect(status(other)).toHaveText(SAVED);
  const inTabB = await readProject(request, seeded.id);

  // Tab A's Save is stale: the banner, every input as entered.
  const writes = recordWrites(page);
  await field(page, "Title EN").fill(mine);
  await typeRichText(page, field(page, "Role EN"), "My role", "Second line");
  await saveButton(page).click();
  const conflict = banner(page);
  await expect(bannerText(page)).toHaveText(
    new RegExp(`^This item was saved elsewhere at ${TIME}\\. ${KEPT}$`),
  );
  await expect(conflict).toBeFocused();
  await expect(field(page, "Title EN")).toHaveValue(mine);
  await expectBlocks(field(page, "Role EN"), ["My role", "Second line"]);
  await expectBlocks(field(page, "Summary EN"), ["Seeded summary"]);
  await expect(status(page)).toHaveText("Unsaved changes");
  await expect(page).toHaveTitle("• Portfolio CMS");
  await expectNoBlockingViolations(page);

  // Copy: the changed fields as labelled plain text; nothing else changes.
  await conflict.getByRole("button", { name: "Copy my changes" }).click();
  await expect(status(page)).toHaveText("Your changes are copied.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `Title EN: ${mine}\n\nRole EN:\nMy role\nSecond line`,
  );
  await expect(field(page, "Title EN")).toHaveValue(mine);
  expect(writes).toHaveLength(1);

  // Cancel changes nothing and returns focus to the trigger.
  const keep = conflict.getByRole("button", { name: "Keep my version" });
  await keep.click();
  const dialog = page.getByRole("dialog", { name: "Keep your version?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(
    "This may overwrite changes saved elsewhere.",
  );
  await expect(dialog).toContainText(
    new RegExp(`Your version replaces the version saved at ${TIME}\\.`),
  );
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expectNoBlockingViolations(page);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await reflowProblems(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(keep).toBeFocused();
  await keep.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toHaveLength(1);
  await expect(conflict).toBeVisible();
  expect(await reflowProblems(page)).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 800 });

  // Another change lands before the confirmation: Keep is stale too, and a
  // new banner asks again; nothing is overwritten.
  const third = await saveElsewhere(request, seeded.id, inTabB.etag, {
    body: { title: { en: `${title} (third)` } },
    governance: {},
  });
  await keep.click();
  await dialog.getByRole("button", { name: "Keep my version" }).click();
  await expect(banner(page)).toBeFocused();
  expect(writes.map((write) => write.headers()["if-match"])).toEqual([
    seeded.etag,
    inTabB.etag,
  ]);
  expect(stored(await readProject(request, seeded.id))).toEqual(stored(third));
  await expect(field(page, "Title EN")).toHaveValue(mine);

  // Keep, confirmed again: the whole editor version, with the newest ETag.
  await banner(page).getByRole("button", { name: "Keep my version" }).click();
  await dialog.getByRole("button", { name: "Keep my version" }).click();
  await expect(status(page)).toHaveText(SAVED);
  await expect(banner(page)).toHaveCount(0);
  expect(writes.at(-1)?.headers()["if-match"]).toBe(third.etag);
  expect(stored(await readProject(request, seeded.id))).toEqual({
    body: {
      title: { en: mine },
      summary: { en: doc("Seeded summary") },
      role: { en: doc("My role", "Second line") },
    },
    governance: {},
  });
  await expect(page).toHaveTitle("Portfolio CMS");
  await watch.expectClean();
});

test("discarded in another tab: the Discard dialog, then Save and a confirmed Keep", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { live, liveTitle, pending, pendingTitle } = await seedPending(
    request,
    "discarded",
  );
  await openEditor(page, pending.id);
  await typeRichText(page, field(page, "Summary EN"), "Edited in tab A");

  // Tab B, clean, discards: the dialog, then Published with focus on it.
  const other = await page.context().newPage();
  const otherWatch = await watchPage(other);
  await openEditor(other, pending.id);
  await expect(stateBlock(other)).toContainText(PENDING);
  const discardButton = stateBlock(other).getByRole("button", {
    name: "Discard changes",
  });
  await discardButton.click();
  const dialog = other.getByRole("dialog", {
    name: `Discard Pending Changes: ${pendingTitle}`,
  });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(
    "Your saved edits are removed and the project returns to its published version. The live version does not change.",
  );
  await expect(dialog).not.toContainText("unsaved edits");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Discard changes" }).click();
  await expect(stateBlock(other).getByText(PUBLISHED)).toBeFocused();
  await expect(discardButton).toHaveCount(0);
  await expect(field(other, "Title EN")).toHaveValue(liveTitle);
  await expect(other).toHaveTitle("Portfolio CMS");
  const afterDiscard = await readProject(request, pending.id);
  expect(afterDiscard.contentState).toBe("published");
  expect(stored(afterDiscard)).toEqual(live);
  await otherWatch.expectClean();

  // Tab A's Save: the discarded banner; Keep makes new Pending Changes.
  await saveButton(page).click();
  const conflict = banner(page);
  await expect(bannerText(page)).toHaveText(
    new RegExp(
      `^The Pending Changes you were editing were discarded at ${TIME}\\. ${KEPT}$`,
    ),
  );
  await expectBlocks(field(page, "Summary EN"), ["Edited in tab A"]);
  await conflict.getByRole("button", { name: "Keep my version" }).click();
  const keep = page.getByRole("dialog", { name: "Keep your version?" });
  await expect(keep).toContainText(
    "Your version is saved as new Pending Changes. The published version is unchanged.",
  );
  await keep.getByRole("button", { name: "Keep my version" }).click();
  await expect(status(page)).toHaveText(SAVED);
  await expect(stateBlock(page)).toContainText(PENDING);
  const kept = await readProject(request, pending.id);
  expect(kept.contentState).toBe("published_with_pending_changes");
  expect(kept.body.summary).toEqual({ en: doc("Edited in tab A") });
  expect(kept.body.title).toEqual({ en: pendingTitle });
  await watch.expectClean();
});

test("published elsewhere: a confirmed Load the saved version replaces the edits", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const title = uniqueTitle("published");
  const content = publishable(title);
  const seeded = await seedProject(request, content);
  await openEditor(page, seeded.id);
  await field(page, "Title EN").fill("Synthetic edit to lose");
  await publishElsewhere(request, seeded.id, seeded.etag);
  await saveButton(page).click();
  const conflict = banner(page);
  await expect(bannerText(page)).toHaveText(
    new RegExp(
      `^This item was published at ${TIME}, after you started editing\\. ${KEPT}$`,
    ),
  );
  await expect(field(page, "Title EN")).toHaveValue("Synthetic edit to lose");

  const load = conflict.getByRole("button", { name: "Load the saved version" });
  await load.click();
  const dialog = page.getByRole("dialog", { name: "Load the saved version?" });
  await expect(dialog).toContainText(
    "Your edits on this page will be lost. Copy them first if you need them.",
  );
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expectNoBlockingViolations(page);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(load).toBeFocused();
  await expect(field(page, "Title EN")).toHaveValue("Synthetic edit to lose");

  await load.click();
  await dialog.getByRole("button", { name: "Load the saved version" }).click();
  await expect(stateBlock(page).getByText(PUBLISHED)).toBeFocused();
  await expect(banner(page)).toHaveCount(0);
  await expect(field(page, "Title EN")).toHaveValue(title);
  await expect(status(page)).toHaveText("");
  await expect(page).toHaveTitle("Portfolio CMS");
  // The loaded version is current: the next Save is accepted.
  await field(page, "Title EN").fill("Synthetic edit after loading");
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
  await expect(stateBlock(page)).toContainText(PENDING);
  await watch.expectClean();
});

test("a 412 without unsaved edits reloads quietly and says what changed", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { liveTitle, pending } = await seedPending(request, "quiet");
  await openEditor(page, pending.id);
  await discardElsewhere(request, pending.id, pending.etag);
  const writes = recordWrites(page);

  await stateBlock(page)
    .getByRole("button", { name: "Discard changes" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Discard changes" })
    .click();
  const notice = banner(page);
  await expect(bannerText(page)).toHaveText(
    new RegExp(
      `^This item changed at ${TIME} \\(discarded\\)\\. The editor now shows the current version\\.$`,
    ),
  );
  await expect(notice).toBeFocused();
  await expect(notice.getByRole("button")).toHaveCount(0);
  await expect(stateBlock(page)).toContainText(PUBLISHED);
  await expect(field(page, "Title EN")).toHaveValue(liveTitle);
  await expect(status(page)).toHaveText("");
  expect(writes.map((write) => write.method())).toEqual(["POST"]);
  await expectNoBlockingViolations(page);
  await watch.expectClean();
});

test("Discard while there are unsaved edits says they are lost too", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { live, liveTitle, pending } = await seedPending(
    request,
    "dirty discard",
  );
  await openEditor(page, pending.id);
  await field(page, "Title EN").fill("Synthetic unsaved title");
  const trigger = stateBlock(page).getByRole("button", {
    name: "Discard changes",
  });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(
    "Your unsaved edits on this page are lost too.",
  );
  await expectNoBlockingViolations(page);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await reflowProblems(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(trigger).toBeFocused();
  await expect(field(page, "Title EN")).toHaveValue("Synthetic unsaved title");
  await expect(status(page)).toHaveText("Unsaved changes");
  expect(await reflowProblems(page)).toEqual([]);

  await trigger.click();
  await dialog.getByRole("button", { name: "Discard changes" }).click();
  await expect(stateBlock(page).getByText(PUBLISHED)).toBeFocused();
  await expect(field(page, "Title EN")).toHaveValue(liveTitle);
  await expect(page).toHaveTitle("Portfolio CMS");
  const after = await readProject(request, pending.id);
  expect(after.contentState).toBe("published");
  expect(stored(after)).toEqual(live);
  await watch.expectClean();
});

test("a Copy the clipboard refuses changes nothing", async ({
  page,
  request,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("refused")) },
    });
  });
  const watch = await watchPage(page);
  const seeded = await seedProject(request, {
    body: { title: { en: uniqueTitle("copy refused") } },
    governance: {},
  });
  await openEditor(page, seeded.id);
  await saveElsewhere(request, seeded.id, seeded.etag, {
    body: { title: { en: "Synthetic saved elsewhere" } },
    governance: {},
  });
  await field(page, "Title EN").fill("Synthetic kept title");
  await saveButton(page).click();
  const conflict = banner(page);
  await expect(conflict).toBeFocused();
  const writes = recordWrites(page);
  await conflict.getByRole("button", { name: "Copy my changes" }).click();
  await expect(
    conflict.getByText("Could not copy. Your edits are still in their fields."),
  ).toBeFocused();
  await expect(conflict).toContainText("This item was saved elsewhere");
  await expect(
    conflict.getByRole("button", { name: "Keep my version" }),
  ).toBeVisible();
  await expect(field(page, "Title EN")).toHaveValue("Synthetic kept title");
  await expect(status(page)).toHaveText("Unsaved changes");
  expect(writes).toHaveLength(0);
  await watch.expectClean();
});

test("edits typed while Load is in flight are kept, and Save stays stale", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const seeded = await seedProject(request, {
    body: { title: { en: uniqueTitle("in flight") } },
    governance: {},
  });
  await openEditor(page, seeded.id);
  const elsewhere = await saveElsewhere(request, seeded.id, seeded.etag, {
    body: { title: { en: "Synthetic saved elsewhere" } },
    governance: {},
  });
  await field(page, "Title EN").fill("Synthetic first edit");
  await saveButton(page).click();
  await banner(page)
    .getByRole("button", { name: "Load the saved version" })
    .click();

  // Hold the Load's GET, type meanwhile, then let it answer.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/projects/*", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await held;
    await route.continue();
  });
  const read = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      new URL(response.url()).pathname.startsWith("/api/projects/"),
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Load the saved version" })
    .click();
  await field(page, "Title EN").fill("Synthetic typed meanwhile");
  release();
  await read;
  await page.unroute("**/api/projects/*");

  await expect(bannerText(page)).toHaveText(
    new RegExp(`^This item was saved elsewhere at ${TIME}\\. ${KEPT}$`),
  );
  await expect(banner(page)).toBeFocused();
  await expect(field(page, "Title EN")).toHaveValue(
    "Synthetic typed meanwhile",
  );
  // A plain Save keeps the old If-Match: stale again, nothing overwritten.
  const writes = recordWrites(page);
  await saveButton(page).click();
  await expect(banner(page)).toBeFocused();
  expect(writes.map((write) => write.headers()["if-match"])).toEqual([
    seeded.etag,
  ]);
  expect(stored(await readProject(request, seeded.id))).toEqual(
    stored(elsewhere),
  );
  await watch.expectClean();
});

test("a Discard with no answer is checked, not repeated; Try again sends it once more", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { live, pending } = await seedPending(request, "unknown discard");
  await openEditor(page, pending.id);
  const writes = recordWrites(page);
  await page.route("**/api/projects/*/discard", (route) => route.abort());
  await stateBlock(page)
    .getByRole("button", { name: "Discard changes" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Discard changes" })
    .click();
  const alert = pageAlert(page).filter({
    hasText: "Could not discard. Nothing changed.",
  });
  await expect(alert).toBeFocused();
  expect(writes).toHaveLength(1);
  await expect(stateBlock(page)).toContainText(PENDING);
  expect((await readProject(request, pending.id)).contentState).toBe(
    "published_with_pending_changes",
  );

  await page.unroute("**/api/projects/*/discard");
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(stateBlock(page).getByText(PUBLISHED)).toBeFocused();
  expect(writes.map((write) => write.headers()["if-match"])).toEqual([
    pending.etag,
    pending.etag,
  ]);
  expect(stored(await readProject(request, pending.id))).toEqual(live);
  await watch.expectClean();
});

test("a 412 without an ETag offers no Keep; a failed Load keeps the edits", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const seeded = await seedProject(request, {
    body: { title: { en: uniqueTitle("no etag") } },
    governance: {},
  });
  await openEditor(page, seeded.id);
  await saveElsewhere(request, seeded.id, seeded.etag, {
    body: { title: { en: "Synthetic saved elsewhere" } },
    governance: {},
  });
  // The real 412, delivered without its ETag header.
  await page.route(`**/api/projects/${seeded.id}`, async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    const response = await route.fetch();
    const headers = { ...response.headers() };
    delete headers["etag"];
    await route.fulfill({ response, headers });
  });
  await field(page, "Title EN").fill("Synthetic kept title");
  await saveButton(page).click();
  const conflict = banner(page);
  await expect(conflict).toBeFocused();
  await expect(
    conflict.getByRole("button", { name: "Copy my changes" }),
  ).toBeVisible();
  const load = conflict.getByRole("button", { name: "Load the saved version" });
  await expect(load).toBeVisible();
  await expect(
    conflict.getByRole("button", { name: "Keep my version" }),
  ).toHaveCount(0);
  await page.unroute(`**/api/projects/${seeded.id}`);

  // Load's GET fails: the notice, and nothing else changes.
  await page.route(`**/api/projects/${seeded.id}`, (route) =>
    route.request().method() === "GET" ? route.abort() : route.continue(),
  );
  await load.click();
  await page
    .getByRole("dialog", { name: "Load the saved version?" })
    .getByRole("button", { name: "Load the saved version" })
    .click();
  await expect(
    conflict.getByText(
      "Could not load the saved version. Your edits are still here.",
    ),
  ).toBeFocused();
  await expect(bannerText(page)).toHaveText(
    new RegExp(`^This item was saved elsewhere at ${TIME}\\. ${KEPT}$`),
  );
  await expect(load).toBeVisible();
  await expect(
    conflict.getByRole("button", { name: "Copy my changes" }),
  ).toBeVisible();
  await expect(field(page, "Title EN")).toHaveValue("Synthetic kept title");
  await expect(status(page)).toHaveText("Unsaved changes");
  await expect(page).toHaveTitle("• Portfolio CMS");
  await watch.expectClean();
});
