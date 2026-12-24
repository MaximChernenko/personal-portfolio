// Unpublish and Delete (story 12.1) on the real API, on the editor server
// with the shared session. GitHub and the public site are the server's stub,
// one per server, so these tests run one at a time in their own project,
// last (playwright.config.ts `cms-withdraw`). Polling runs on the page's
// clock. Synthetic data only. No test shows a verified removal: nothing in
// the product can record one yet, and one test proves that a successful
// deployment does not.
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

test("Unpublish by keyboard: confirmed, then requested and never verified by a successful deployment; a failed one says act now, with the procedure", async ({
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
  await expectNoBlockingViolations(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(action(page, "Unpublish")).toBeFocused();
  expect((await readProject(request, id)).contentState).toBe("published");

  const before = await stub(request, {});
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(statusText(page)).toBeFocused();
  await expect(statusText(page)).toContainText(REQUESTED);
  await expect(stateBlock(page)).toContainText("Unpublished");
  expect((await readProject(request, id)).contentState).toBe("unpublished");
  expect((await stub(request, {})).dispatches).toBe(before.dispatches + 1);
  await expect(action(page, "Unpublish")).toHaveCount(0);
  await expectUnavailable(
    page,
    "To delete, wait until its removal from the public site is verified.",
  );
  await expectNoBlockingViolations(page);

  // The deployment succeeds and the site serves a newer version.
  await stub(request, { run: { status: "completed", conclusion: "success" } });
  await page.clock.fastForward(15_000);
  await page.reload();
  await expect(statusText(page)).toContainText(REQUESTED);
  await expect(page.getByText("Removed — verified")).toHaveCount(0);

  await stub(request, { run: { status: "completed", conclusion: "failure" } });
  await page.clock.fastForward(15_000);
  await expect(statusText(page)).toContainText(FAILED);
  await expect(assertive(page)).toHaveText(FAILED);
  await expect(
    stateBlock(page).getByRole("link", { name: /^Emergency takedown/ }),
  ).toHaveAttribute(
    "href",
    "https://github.com/portfolio-owner/portfolio-test/blob/main/docs/operations.md#emergency-takedown",
  );
  await expect(
    stateBlock(page).getByRole("link", { name: /^View the failed run/ }),
  ).toBeVisible();
  await expectNoBlockingViolations(page);

  // [Rebuild site] deploys again; the removal is requested again.
  await stub(request, { reset: true });
  await stateBlock(page).getByRole("button", { name: "Rebuild site" }).click();
  await expect(statusText(page)).toContainText(REQUESTED);
  await expect(statusText(page)).toBeFocused();

  // The list says so too, in a second chip.
  await page.goto("/projects/");
  const row = page.getByRole("row").filter({ hasText: title });
  await expect(row).toContainText("Unpublished");
  await expect(row).toContainText(REQUESTED);
  await watch.expectClean();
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
  await expect(page.getByRole("table")).toBeVisible();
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
