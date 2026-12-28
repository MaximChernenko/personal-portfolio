// Unpublish and Delete (story 12.1) on the real API, on the editor server
// with the shared session. GitHub and the public site are the server's stub,
// one per server, so these tests run one at a time in their own project,
// last (playwright.config.ts `cms-withdraw`). Polling runs on the page's
// clock. Synthetic data only. The check from outside is the server's own, on
// the stub site: `pages` says how its addresses answer.
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  CMS_EDITOR_URL,
  EDITOR_STATE,
  publishElsewhere,
  readProject,
  saveElsewhere,
  seedProject,
  useOwnClient,
  watchPage,
  type ProjectContent,
} from "@e2e/support/cms";
import { field } from "@e2e/support/editor";
import { reflowProblems } from "@e2e/support/reflow";

test.describe.configure({ mode: "serial" });
test.use({ storageState: EDITOR_STATE });

const STUB = `${CMS_EDITOR_URL}/__test/e2e/site-stub`;
const PROFILE_API = `${CMS_EDITOR_URL}/__test/api/profile`;
const REQUESTED = "Removal requested — still publicly reachable";
const FAILED = "Removal failed — act now";

async function stub(
  request: APIRequestContext,
  update: Record<string, unknown>,
): Promise<{ readonly dispatches: number }> {
  const response = await request.post(STUB, { data: update });
  expect(response.ok(), `stub ${JSON.stringify(update)}`).toBe(true);
  return (await response.json()) as { dispatches: number };
}

test.beforeEach(async ({ page, request }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
  await stub(request, { reset: true });
  await page.clock.install();
});

test.afterAll(async ({ request }) => {
  await stub(request, { reset: true });
});

let titles = 0;
const uniqueTitle = (what: string) =>
  `Synthetic ${what} ${Date.now().toString(36)}-${(titles += 1)}`;

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const publishable = (title: string): ProjectContent => ({
  body: {
    title: { en: title },
    summary: { en: doc("Synthetic summary") },
    role: { en: doc("Synthetic role") },
    keyOutcomes: { en: doc("Synthetic outcome") },
  },
  governance: { evidenceLabel: "personal" },
});

const stateBlock = (page: Page) =>
  page.getByRole("region", { name: "Content state" });
const statusText = (page: Page) =>
  stateBlock(page).locator("p[tabindex='-1']").last();
const itemActions = (page: Page) =>
  page.getByRole("region", { name: "Item actions" });
const action = (page: Page, name: "Unpublish" | "Delete") =>
  itemActions(page).getByRole("button", { name, exact: true });
const assertive = (page: Page) =>
  page.locator("header [aria-live='assertive']");

async function openEditor(page: Page, id: string) {
  await page.goto(`/projects/edit/?id=${id}`);
  await expect(field(page, "Title EN")).toBeVisible();
}

/** A Project published from outside the browser; its id and title. */
async function published(request: APIRequestContext, what: string) {
  const title = uniqueTitle(what);
  const draft = await seedProject(request, publishable(title));
  await publishElsewhere(request, draft.id, draft.etag);
  return { id: draft.id, title };
}

async function confirmUnpublish(page: Page, title: string) {
  await action(page, "Unpublish").click();
  const dialog = page.getByRole("dialog", {
    name: `Unpublish project: ${title}`,
  });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Unpublish project" }).click();
  return dialog;
}

/** A disabled-looking action keeps focus and says why. */
async function expectUnavailable(page: Page, reason: string) {
  const button = action(page, "Delete");
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toHaveAccessibleDescription(reason);
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button).toBeFocused();
}

const SUCCEEDED = { status: "completed", conclusion: "success" };
const nextPoll = (page: Page) => page.clock.fastForward(15_000);
const checkAgain = (page: Page) =>
  stateBlock(page).getByRole("button", { name: "Check again" });
const polite = (page: Page) => page.locator("header [aria-live='polite']");

test("Unpublish by keyboard: confirmed, deployed, checked by the open CMS; an old cached copy is a failure until [Check again] finds it gone; then Delete", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id, title } = await published(request, "withdrawn");
  await openEditor(page, id);
  await expectUnavailable(page, "To delete, unpublish first.");

  // Cancel changes nothing and gives focus back.
  await action(page, "Unpublish").focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", {
    name: `Unpublish project: ${title}`,
  });
  await expect(dialog).toContainText(
    "Until then they are still publicly reachable.",
  );
  await expect(dialog).toContainText(
    "Cached copies can stay public for up to about two weeks, even after the site deployment has succeeded. For content that must go at once, start with the emergency takedown procedure in docs/operations.md.",
  );
  await expectNoBlockingViolations(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(action(page, "Unpublish")).toBeFocused();
  expect((await readProject(request, id)).contentState).toBe("published");

  const before = await stub(request, { pages: "cached" });
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(statusText(page)).toBeFocused();
  await expect(statusText(page)).toContainText(REQUESTED);
  await expect(statusText(page)).toContainText("Keep this page open");
  await expect(stateBlock(page)).toContainText("Unpublished");
  await expect(checkAgain(page)).toHaveCount(0);
  expect((await readProject(request, id)).contentState).toBe("unpublished");
  expect((await stub(request, {})).dispatches).toBe(before.dispatches + 1);
  await expect(action(page, "Unpublish")).toHaveCount(0);
  await expectUnavailable(
    page,
    "To delete, its removal check must have passed first.",
  );
  await expectNoBlockingViolations(page);

  // The deployment succeeds: that alone is no proof, so the page has the
  // addresses checked, and an old copy still answers.
  await stub(request, { run: SUCCEEDED });
  await nextPoll(page);
  await expect(statusText(page)).toContainText(FAILED);
  await expect(statusText(page)).toContainText(
    "still got old copies from Cloudflare's cache",
  );
  await expect(statusText(page)).toContainText(
    "Nothing is checked again on its own",
  );
  await expect(assertive(page)).toHaveText(FAILED);
  await expect(
    stateBlock(page).getByRole("link", { name: /^Emergency takedown/ }),
  ).toHaveAttribute(
    "href",
    "https://github.com/portfolio-owner/portfolio-test/blob/main/docs/operations.md#emergency-takedown",
  );
  await expect(
    stateBlock(page).getByRole("button", { name: "Rebuild site" }),
  ).toBeVisible();
  await expectNoBlockingViolations(page);

  // It stays failed, also after a reload, until the Owner asks again.
  await stub(request, { pages: "gone" });
  await nextPoll(page);
  await page.reload();
  await expect(statusText(page)).toContainText(FAILED);
  await expect(checkAgain(page)).toBeVisible();
  await checkAgain(page).focus();
  await page.keyboard.press("Enter");
  await expect(statusText(page)).toContainText(
    /Removal check passed \d+ \w+ \d{4}, \d\d:\d\d/,
  );
  await expect(statusText(page)).toContainText(
    "Elsewhere, cached copies can stay public for up to about two weeks.",
  );
  await expect(statusText(page)).toBeFocused();
  expect((await stub(request, {})).dispatches).toBe(before.dispatches + 1);
  await expectNoBlockingViolations(page);

  // Verified: the list says so too, and Delete is available.
  await page.goto("/projects/");
  const row = page.getByRole("row").filter({ hasText: title });
  await expect(row).toContainText("Unpublished");
  await expect(row).toContainText("Removal check passed");
  await openEditor(page, id);
  await expect(statusText(page)).toContainText("Removal check passed");
  await action(page, "Delete").click();
  const remove = page.getByRole("dialog", { name: `Delete project: ${title}` });
  await expect(remove).toContainText("its published versions are deleted");
  await remove.getByRole("button", { name: "Delete project" }).click();
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(page.getByRole("link", { name: "New project" })).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
  await watch.expectClean();
});

test("while an Unpublish or a Delete runs, its button looks unavailable, as Cancel does", async ({
  page,
  request,
}) => {
  const live = await published(request, "busy");
  const draftTitle = uniqueTitle("busy draft");
  const draft = await seedProject(request, publishable(draftTitle));
  for (const { id, title, name, busy, url } of [
    { ...live, name: "Unpublish", busy: "Unpublishing…", url: "**/unpublish" },
    {
      id: draft.id,
      title: draftTitle,
      name: "Delete",
      busy: "Deleting…",
      url: `**/api/projects/${draft.id}`,
    },
  ] as const) {
    await openEditor(page, id);
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route(url, async (route) => {
      await held;
      await route.continue();
    });
    await action(page, name).click();
    const dialog = page.getByRole("dialog", {
      name: `${name} project: ${title}`,
    });
    const look = (button: string) =>
      dialog
        .getByRole("button", { name: button })
        .evaluate((element) => [
          getComputedStyle(element).color,
          getComputedStyle(element).cursor,
          getComputedStyle(element, "::before").backgroundColor,
        ]);
    const ready = await look(`${name} project`);
    expect(ready[1]).toBe("pointer");
    // The pointer stays on it: no hover or press shows either.
    await dialog.getByRole("button", { name: `${name} project` }).click();
    await expect(dialog.getByRole("button", { name: busy })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    const unavailable = await look("Cancel");
    expect(unavailable[1]).toBe("not-allowed");
    await expect.poll(() => look(busy), { message: name }).toEqual(unavailable);
    expect(unavailable).not.toEqual(ready);
    await expectNoBlockingViolations(page);
    answer();
    await expect(dialog).toBeHidden();
    await page.unroute(url);
  }
});

test("a check without a clear answer says why, offers [Check again] only, and announces nothing gone; a later one verifies", async ({
  page,
  request,
}) => {
  const { id, title } = await published(request, "unclear");
  await stub(request, { pages: "error", run: SUCCEEDED });
  await openEditor(page, id);
  await confirmUnpublish(page, title);
  await expect(statusText(page)).toContainText(REQUESTED);
  await expect(statusText(page)).toContainText(
    "got no clear answer: the public site answered with a server error",
  );
  await expect(polite(page)).toHaveText(REQUESTED);
  await expect(
    stateBlock(page).getByRole("button", { name: "Rebuild site" }),
  ).toHaveCount(0);

  // No answer to the CMS: the status is read again, nothing is sent twice.
  await page.route("**/api/site/removals/*/check", (route) => route.abort());
  await checkAgain(page).click();
  await expect(stateBlock(page)).toContainText(
    "No result: the check could not run, or its answer was lost.",
  );
  await expect(statusText(page)).toBeFocused();
  await page.unroute("**/api/site/removals/*/check");

  await stub(request, { pages: "gone" });
  await checkAgain(page).click();
  await expect(statusText(page)).toContainText("Removal check passed");
  await expect(stateBlock(page)).not.toContainText("No result");
});

test("a failed deployment says act now, with the run; Rebuild deploys, and the list's open page has it checked", async ({
  page,
  request,
}) => {
  const { id, title } = await published(request, "failed run");
  await openEditor(page, id);
  await confirmUnpublish(page, title);
  await stub(request, { run: { status: "completed", conclusion: "failure" } });
  await nextPoll(page);
  await expect(statusText(page)).toContainText(FAILED);
  await expect(statusText(page)).toContainText(
    "The last site deployment failed",
  );
  await expect(
    stateBlock(page).getByRole("link", { name: /^View the failed run/ }),
  ).toBeVisible();
  await expect(checkAgain(page)).toHaveCount(0);

  await stub(request, { reset: true });
  await stateBlock(page).getByRole("button", { name: "Rebuild site" }).click();
  await expect(statusText(page)).toContainText(REQUESTED);
  await expect(statusText(page)).toBeFocused();

  await page.goto("/projects/");
  const row = page.getByRole("row").filter({ hasText: title });
  await expect(row).toContainText(REQUESTED);
  await stub(request, { run: SUCCEEDED });
  await nextPoll(page);
  await expect(row).toContainText("Removal check passed");
  await expect(row).toContainText("Unpublished");
  // A status the API cannot give is said, never left out.
  await page.route("**/api/site/publication", (route) => route.abort());
  await page.reload();
  await expect(row).toContainText("Status unavailable");
});

test("a deployment that takes too long: the page says that it has stopped following, and a reload follows again", async ({
  page,
  request,
}) => {
  const { id, title } = await published(request, "slow");
  await openEditor(page, id);
  await confirmUnpublish(page, title);
  await expect(statusText(page)).toContainText("Keep this page open");
  const stopped = stateBlock(page).getByText(
    "This page has stopped following the removal.",
  );
  await expect(stopped).toHaveCount(0);
  await page.clock.fastForward(16 * 60_000);
  await expect(stopped).toBeVisible();
  await page.goto("/projects/");
  await expect(page.getByRole("table")).toBeVisible();
  await page.clock.fastForward(16 * 60_000);
  await expect(
    page.getByText("This page has stopped following the removal."),
  ).toBeVisible();
  await openEditor(page, id);
  await stub(request, { run: SUCCEEDED });
  await page.reload();
  await expect(statusText(page)).toContainText("Removal check passed");
});

test("unpublished in another tab: a refused Save here brings its removal's status, also with unsaved edits", async ({
  page,
  request,
}) => {
  const { id, title } = await published(request, "elsewhere");
  await openEditor(page, id);
  const edited = `${title} edited`;
  await field(page, "Title EN").fill(edited);
  const { etag } = await readProject(request, id);
  const response = await request.post(
    `${CMS_EDITOR_URL}/__test/api/projects/${id}/unpublish`,
    { headers: { "if-match": etag } },
  );
  expect(response.ok()).toBe(true);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^This item was unpublished at/)).toBeVisible();
  await page.getByRole("button", { name: "Keep my version" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Keep my version" })
    .click();
  await expect(statusText(page)).toContainText(REQUESTED);
  await expect(field(page, "Title EN")).toHaveValue(edited);
});

test("Unpublish keeps unsaved edits, which the next Save stores", async ({
  page,
  request,
}) => {
  const { id, title } = await published(request, "edited");
  await openEditor(page, id);
  const edited = `${title} edited`;
  await field(page, "Title EN").fill(edited);
  const dialog = await confirmUnpublish(page, title);
  await expect(dialog).toBeHidden();
  await expect(statusText(page)).toContainText(REQUESTED);
  await expect(field(page, "Title EN")).toHaveValue(edited);
  expect((await readProject(request, id)).body).toMatchObject({
    title: { en: title },
  });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(page.getByText(/^Saved \d\d:\d\d$/)).toBeVisible();
  expect(await readProject(request, id)).toMatchObject({
    contentState: "unpublished",
    body: { title: { en: edited } },
  });
});

test("a Project on the live Homepage: Unpublish names the Profile, changes nothing and opens it", async ({
  page,
  request,
}) => {
  const { id, title } = await published(request, "featured");
  const profile = await request.get(PROFILE_API);
  const { body, governance } = (await profile.json()) as ProjectContent;
  const { featuredProjects: before, ...rest } = body;
  const feature = async (ids: unknown) => {
    const current = await request.get(PROFILE_API);
    const saved = await request.put(PROFILE_API, {
      headers: { "if-match": current.headers().etag! },
      data: {
        body: ids === undefined ? rest : { ...rest, featuredProjects: ids },
        governance,
      },
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    const live = await request.post(`${PROFILE_API}/publish`, {
      headers: { "if-match": saved.headers().etag! },
    });
    expect(live.ok(), await live.text()).toBe(true);
  };
  await feature([id]);
  try {
    await openEditor(page, id);
    await confirmUnpublish(page, title);
    const blocked = page.getByRole("dialog", {
      name: `Cannot unpublish: ${title}`,
    });
    await expect(
      blocked.getByRole("heading", { name: `Cannot unpublish: ${title}` }),
    ).toBeFocused();
    await expect(blocked).toContainText("Profile");
    await expect(blocked).toContainText(
      "Its published version features this project.",
    );
    await expect(blocked).toContainText("Nothing was changed.");
    await expectNoBlockingViolations(page);
    expect((await readProject(request, id)).contentState).toBe("published");

    await blocked.getByRole("button", { name: "Close" }).click();
    await expect(blocked).toBeHidden();
    await expect(action(page, "Unpublish")).toBeFocused();

    await confirmUnpublish(page, title);
    // A new tab leaves this page and its dialog as they are.
    const popup = page.context().waitForEvent("page");
    await blocked
      .getByRole("link", { name: "Open Profile" })
      .click({ modifiers: ["ControlOrMeta"] });
    await (await popup).close();
    await expect(blocked).toBeVisible();
    await blocked.getByRole("link", { name: "Open Profile" }).click();
    await expect(page).toHaveURL(/\/profile\/$/);
  } finally {
    await feature(before);
  }
});

test("Delete a Draft with unsaved edits: named, confirmed, then the Projects list without it and without a leave prompt", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const title = uniqueTitle("deleted");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await expect(action(page, "Unpublish")).toHaveCount(0);
  await field(page, "Title EN").fill("Never saved");
  await action(page, "Delete").click();
  const dialog = page.getByRole("dialog", { name: `Delete project: ${title}` });
  await expect(dialog).toContainText("This cannot be undone.");
  await expect(dialog).toContainText(
    "Your unsaved edits on this page are lost too.",
  );
  await expectNoBlockingViolations(page);
  await dialog.getByRole("button", { name: "Delete project" }).click();
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(page.getByRole("link", { name: "New project" })).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const gone = await request.get(
    `${CMS_EDITOR_URL}/__test/api/projects/${draft.id}`,
  );
  expect(gone.status()).toBe(404);
  await watch.expectClean();
});

test("a Draft saved elsewhere since: Delete changes nothing and the editor shows the current version", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("stale");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await saveElsewhere(
    request,
    draft.id,
    draft.etag,
    publishable(`${title} newer`),
  );
  await action(page, "Delete").click();
  await page
    .getByRole("dialog", { name: `Delete project: ${title}` })
    .getByRole("button", { name: "Delete project" })
    .click();
  await expect(page.getByText(/^This item changed at/)).toBeVisible();
  await expect(field(page, "Title EN")).toHaveValue(`${title} newer`);
  expect((await readProject(request, draft.id)).contentState).toBe("draft");
});

for (const width of [320, 1280]) {
  test(`at ${width}px the removal chip, the item actions and the list fit`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const { id, title } = await published(request, `narrow ${width}`);
    await openEditor(page, id);
    await confirmUnpublish(page, title);
    await expect(statusText(page)).toContainText(REQUESTED);
    expect(await reflowProblems(page)).toEqual([]);
    await page.goto("/projects/");
    await expect(
      page.getByRole("row").filter({ hasText: title }),
    ).toContainText(REQUESTED);
    expect(await reflowProblems(page)).toEqual([]);
  });
}
