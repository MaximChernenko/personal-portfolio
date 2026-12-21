// Publish and the publication status (story 9.12) on the real API, on the
// editor server with the shared session (editor.setup.ts). GitHub and the
// public site are the server's stub (apps/api/src/testing/site-stub.ts),
// set through `/__test/e2e/site-stub`; the stub is one per server, so these
// tests run one at a time in their own project, after every other editor
// spec (playwright.config.ts `cms-publish`). Status polling runs on the
// page's clock (`page.clock`), so 15 s pass at once. Synthetic data only.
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
  pageAlert,
  publishElsewhere,
  readProject,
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

interface StubState {
  readonly dispatches: number;
  readonly contentVersion: number;
}

/** Sets the stub's modes; answers the dispatch count and desired version. */
async function stub(
  request: APIRequestContext,
  update: Record<string, unknown>,
): Promise<StubState> {
  const response = await request.post(STUB, { data: update });
  expect(response.ok(), `stub ${JSON.stringify(update)}`).toBe(true);
  return (await response.json()) as StubState;
}

const stubState = async (request: APIRequestContext): Promise<StubState> =>
  (await (await request.get(STUB)).json()) as StubState;

/** The site serves what it serves now: later Publishes are not live. */
async function siteBehind(request: APIRequestContext): Promise<StubState> {
  const { contentVersion } = await stubState(request);
  return stub(request, { site: contentVersion });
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

const actions = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" });
const publishButton = (page: Page) =>
  actions(page).getByRole("button", { name: /^Publish( changes)?$/ });
const stateBlock = (page: Page) =>
  page.getByRole("region", { name: "Content state" });
/** The state block's status text (the paragraph focus moves to). */
const statusText = (page: Page) =>
  stateBlock(page).locator("p[tabindex='-1']").last();
const polite = (page: Page) => page.locator("header [aria-live='polite']");
const assertive = (page: Page) =>
  page.locator("header [aria-live='assertive']");
const review = (page: Page) =>
  page.getByRole("dialog", { name: /^Publish (project|changes): / });

async function openEditor(page: Page, id: string) {
  await page.goto(`/projects/edit/?id=${id}`);
  await expect(field(page, "Title EN")).toBeVisible();
}

/** Publish through Publish Review. */
async function publishThroughReview(page: Page, title: string) {
  await publishButton(page).click();
  const dialog = review(page);
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: `Publish project: ${title}` }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: "Publish project" }).click();
  await expect(dialog).toBeHidden();
}

/** Lets the next status poll run (15 s on the page's clock). */
const nextPoll = (page: Page) => page.clock.fastForward(15_000);

test("a publish-ready Draft is published through Publish Review; Deploying until the site serves it, then Live, announced without moving focus", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const before = await siteBehind(request);
  const title = uniqueTitle("publish");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await expect(publishButton(page)).toHaveText("Publish");

  await publishButton(page).click();
  const dialog = review(page);
  await expect(
    dialog.getByRole("heading", { name: `Publish project: ${title}` }),
  ).toBeFocused();
  await expect(dialog).toContainText(
    "Your saved version becomes the published version.",
  );
  await expectNoBlockingViolations(page);
  await dialog.getByRole("button", { name: "Publish project" }).click();
  await expect(dialog).toBeHidden();

  await expect(
    stateBlock(page).getByText("Published", { exact: true }),
  ).toBeVisible();
  await expect(statusText(page)).toBeFocused();
  await expect(statusText(page)).toContainText(
    "Deploying Your published revision is saved. The public site still shows the previous version until the deployment finishes.",
  );
  await expect(stateBlock(page)).not.toContainText("Live");
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 1);
  expect((await readProject(request, draft.id)).contentState).toBe("published");
  // Nothing to publish now: Publish is unavailable with its reason.
  await expect(publishButton(page)).toHaveAttribute("aria-disabled", "true");
  await expect(publishButton(page)).toHaveAccessibleDescription(
    "Nothing to preview or publish: the published version matches your saved version.",
  );
  await expectNoBlockingViolations(page);

  // Still behind after a poll: still Deploying, nothing announced.
  await nextPoll(page);
  await expect(statusText(page)).toContainText("Deploying");
  await expect(polite(page)).toHaveText("");

  // The site serves it: Live on the next poll, announced, focus kept.
  await stub(request, { site: "follow" });
  await nextPoll(page);
  await expect(statusText(page)).toContainText(/^Live · published \d/);
  const live = statusText(page).getByRole("link", { name: /^View live page/ });
  await expect(live).toHaveAttribute(
    "href",
    new RegExp(
      `^http://127\\.0\\.0\\.1:3100/en/work/synthetic-publish-[a-z0-9-]+/$`,
    ),
  );
  await expect(polite(page)).toHaveText("Live");
  await expect(statusText(page)).toBeFocused();
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 1);
  await watch.expectClean();
});

test("a refused dispatch: Not yet deployed with Rebuild site; Rebuild deploys, then a failed run is announced with its link", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  await siteBehind(request);
  const before = await stub(request, { dispatch: "refused" });
  const title = uniqueTitle("refused");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await publishThroughReview(page, title);

  await expect(statusText(page)).toBeFocused();
  await expect(statusText(page)).toContainText(
    "Not yet deployed Your published revision is saved, but no site deployment has started.",
  );
  const rebuild = stateBlock(page).getByRole("button", {
    name: "Rebuild site",
  });
  await expect(rebuild).toBeVisible();
  await expect(stateBlock(page)).toContainText(
    "Deploys the public site from what is already published. No content is changed or needed.",
  );
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 1);
  await expectNoBlockingViolations(page);

  await stub(request, { dispatch: "ok" });
  await rebuild.click();
  await expect(statusText(page)).toContainText("Deploying");
  await expect(statusText(page)).toBeFocused();
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 2);

  // The run fails: announced assertively, with the run's link and Rebuild.
  await stub(request, { run: { status: "completed", conclusion: "failure" } });
  await nextPoll(page);
  await expect(statusText(page)).toContainText(
    "Deployment failed The site deployment failed.",
  );
  await expect(assertive(page)).toHaveText("Deployment failed");
  await expect(statusText(page)).toBeFocused();
  const run = stateBlock(page).getByRole("link", {
    name: /^View the failed run/,
  });
  await expect(run).toHaveAttribute(
    "href",
    /^https:\/\/github\.com\/portfolio-owner\/portfolio-test\/actions\/runs\/[0-9]+$/,
  );
  // Another website (ExternalLink): a new tab, announced in its name.
  await expect(run).toHaveAttribute("target", "_blank");
  await expect(run).toHaveAttribute("rel", "noopener noreferrer");
  await expect(run).toHaveAccessibleName(
    "View the failed run (opens in a new tab)",
  );
  await expect(
    stateBlock(page).getByRole("button", { name: "Rebuild site" }),
  ).toBeVisible();
  await expectNoBlockingViolations(page);
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 2);
  await watch.expectClean();
});

test("a dispatch that times out: Status unavailable with its reason and Rebuild site; Rebuild deploys", async ({
  page,
  request,
}) => {
  await siteBehind(request);
  const before = await stub(request, { dispatch: "timeout" });
  const title = uniqueTitle("timeout");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await publishThroughReview(page, title);

  await expect(statusText(page)).toContainText(
    "Status unavailable The CMS could not confirm that a site deployment started.",
  );
  await expect(stateBlock(page)).not.toContainText("failed");
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 1);
  await expectNoBlockingViolations(page);

  await stub(request, { dispatch: "ok" });
  await stateBlock(page).getByRole("button", { name: "Rebuild site" }).click();
  await expect(statusText(page)).toContainText("Deploying");
  await expect(statusText(page)).toBeFocused();
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 2);

  // A run did deploy: the served version says Live by itself.
  await stub(request, { site: "follow" });
  await nextPoll(page);
  await expect(statusText(page)).toContainText(/^Live · published/);
});

test("a Rebuild request that does not answer: its message is shown and announced, focus on the status; a later change clears it", async ({
  page,
  request,
}) => {
  await siteBehind(request);
  const before = await stub(request, { dispatch: "timeout" });
  const title = uniqueTitle("rebuild-lost");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await publishThroughReview(page, title);
  await expect(statusText(page)).toContainText("Status unavailable");

  await page.route("**/api/site/rebuild", (route) => route.abort());
  await stateBlock(page).getByRole("button", { name: "Rebuild site" }).click();
  const message =
    "Could not confirm whether Rebuild started a site deployment. The status shown is current; nothing is sent again on its own.";
  await expect(stateBlock(page)).toContainText(message);
  await expect(polite(page)).toHaveText(message);
  await expect(statusText(page)).toBeFocused();
  await expect(statusText(page)).toContainText("Status unavailable");
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 1);
  await page.unroute("**/api/site/rebuild");

  // The site serves it: the status changes and the message is gone.
  await stub(request, { site: "follow" });
  await nextPoll(page);
  await expect(statusText(page)).toContainText(/^Live · published/);
  await expect(stateBlock(page)).not.toContainText(message);
  await expect(polite(page)).toHaveText("Live");
});

test("unsaved changes: Publish asks to save first; Cancel publishes nothing; Save and review publish saves, then reviews", async ({
  page,
  request,
}) => {
  const before = await siteBehind(request);
  const title = uniqueTitle("unsaved");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  const edited = `${title} edited`;
  await field(page, "Title EN").fill(edited);

  await publishButton(page).click();
  const ask = page.getByRole("dialog", { name: "Save before publishing?" });
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toBeHidden();
  expect((await readProject(request, draft.id)).body.title).toEqual({
    en: title,
  });

  await publishButton(page).click();
  await ask.getByRole("button", { name: "Save and review publish" }).click();
  const dialog = review(page);
  await expect(
    dialog.getByRole("heading", { name: `Publish project: ${edited}` }),
  ).toBeFocused();
  expect((await readProject(request, draft.id)).body.title).toEqual({
    en: edited,
  });
  // Cancel in the review changes nothing.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect((await readProject(request, draft.id)).contentState).toBe("draft");
  expect((await stubState(request)).dispatches).toBe(before.dispatches);
});

test("the publish tier: missing fields show the summary, nothing opens or is sent", async ({
  page,
  request,
}) => {
  const before = await stubState(request);
  const draft = await seedProject(request, {
    body: { title: { en: uniqueTitle("incomplete") } },
    governance: {},
  });
  await openEditor(page, draft.id);
  const publishes: string[] = [];
  page.on("request", (sent) => {
    if (sent.url().endsWith("/publish")) publishes.push(sent.url());
  });
  await publishButton(page).click();
  const summary = page.getByRole("group", {
    name: "Fix 4 fields before publishing",
  });
  await expect(summary).toBeFocused();
  await expect(summary).toContainText(
    "Summary, English: Required in English to publish.",
  );
  await expect(summary).toContainText(
    "Evidence label: Choose an Evidence label to publish.",
  );
  await expect(review(page)).toHaveCount(0);
  expect(publishes).toEqual([]);
  expect((await stubState(request)).dispatches).toBe(before.dispatches);
  await expectNoBlockingViolations(page);
});

test("refusals: the NDA block stays in Publish Review; a Publish elsewhere is the stale-write conflict", async ({
  page,
  request,
}) => {
  const before = await stubState(request);
  const commercialTitle = uniqueTitle("commercial");
  const commercial = await seedProject(request, {
    ...publishable(commercialTitle),
    governance: { evidenceLabel: "commercial", ndaSensitive: true },
  });
  await openEditor(page, commercial.id);
  await publishButton(page).click();
  const dialog = review(page);
  await dialog.getByRole("button", { name: "Publish project" }).click();
  const refusal = dialog.getByRole("alert");
  await expect(refusal).toHaveText(
    "Not published. NDA-sensitive and Commercial content cannot be published in this version of the CMS.",
  );
  await expect(refusal).toBeFocused();
  await expectNoBlockingViolations(page);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect((await readProject(request, commercial.id)).contentState).toBe(
    "draft",
  );

  const title = uniqueTitle("stale");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await publishElsewhere(request, draft.id, draft.etag);
  await publishButton(page).click();
  await review(page).getByRole("button", { name: "Publish project" }).click();
  await expect(review(page)).toBeHidden();
  await expect(pageAlert(page).first()).toContainText(/\(published\)/);
  await expect(
    stateBlock(page).getByText("Published", { exact: true }),
  ).toBeVisible();
  // One dispatch: the Publish elsewhere; the refused ones sent none.
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 1);
});

test("a lost Publish response: the item is read again and its actual state shown", async ({
  page,
  request,
}) => {
  await siteBehind(request);
  const title = uniqueTitle("lost");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  // The Publish reaches the API; its answer never reaches the page.
  await page.route("**/api/projects/*/publish", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await publishThroughReview(page, title);
  await expect(
    stateBlock(page).getByText("Published", { exact: true }),
  ).toBeVisible();
  await expect(statusText(page)).toContainText("Deploying");
  await expect(statusText(page)).toBeFocused();
});

test("the list shows the status as a second chip and announces a change", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  await siteBehind(request);
  const title = uniqueTitle("list");
  const draft = await seedProject(request, publishable(title));
  await publishElsewhere(request, draft.id, draft.etag);
  await page.goto("/projects/");
  const row = page.getByRole("row", { name: new RegExp(`^${title}`) });
  await expect(row.getByText("Published", { exact: true })).toBeVisible();
  await expect(row.getByText("Deploying", { exact: true })).toBeVisible();
  await expectNoBlockingViolations(page);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await reflowProblems(page)).toEqual([]);

  const heading = page.getByRole("heading", { level: 1 });
  await page.getByRole("link", { name: title }).focus();
  await stub(request, { site: "follow" });
  await nextPoll(page);
  await expect(row.getByText("Deploying", { exact: true })).toHaveCount(0);
  await expect(page.locator("[aria-live='polite']").first()).toHaveText(
    new RegExp(`${title}: Live`),
  );
  await expect(page.getByRole("link", { name: title })).toBeFocused();
  await expect(heading).toHaveText("Projects");
  await watch.expectClean();
});

// --------------------------------- the status read (refinement 2026-12-21)

const CHECKING = "Checking the public site for the published version…";

/**
 * A slow status API: while armed, each `GET /api/site/publication` waits
 * until `release()`; the editor is otherwise real.
 */
async function holdPublication(page: Page, armed: boolean) {
  let held = armed;
  let open = () => {};
  let gate = new Promise<void>((resolve) => (open = resolve));
  await page.route("**/api/site/publication", async (route) => {
    if (held) await gate;
    await route.continue();
  });
  return {
    arm() {
      held = true;
      gate = new Promise<void>((resolve) => (open = resolve));
    },
    release() {
      held = false;
      open();
    },
  };
}

/**
 * Where the state block's parts and the first field are in the document
 * (not the viewport: focus moving to the status may scroll), rounded.
 */
const stateGeometry = (page: Page) =>
  page.evaluate(() => {
    const block = document.querySelector('[aria-label="Content state"]')!;
    const box = (element: Element | null) => {
      const rect = element!.getBoundingClientRect();
      return [rect.x + scrollX, rect.y + scrollY, rect.height].map(Math.round);
    };
    return {
      parts: [...block.children].map(box),
      field: box(document.querySelector("main input")),
    };
  });

for (const width of [1280, 360]) {
  test(`at ${width}px a slow status read holds the status's place: Checking…, the editor editable, Live arriving in place, unannounced`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const title = uniqueTitle("slow");
    const draft = await seedProject(request, publishable(title));
    await publishElsewhere(request, draft.id, draft.etag);
    const status = await holdPublication(page, true);
    await openEditor(page, draft.id);

    // The placeholder chip and line hold the status's places; the chip is
    // hidden from assistive tech, the line says what is happening.
    await expect(stateBlock(page).getByText(CHECKING)).toBeVisible();
    await expect(stateBlock(page)).not.toContainText("Live");
    await expect(stateBlock(page).locator("[aria-hidden='true']")).toHaveText(
      "…",
    );
    // The editor does not wait for the status.
    await field(page, "Title EN").fill(`${title} edited`);
    await expect(field(page, "Title EN")).toHaveValue(`${title} edited`);
    const before = await stateGeometry(page);

    status.release();
    await expect(statusText(page)).toContainText(/^Live · published \d/);
    await expect(stateBlock(page).getByText(CHECKING)).toHaveCount(0);
    expect(await stateGeometry(page)).toEqual(before);
    // The first answer is not a change: nothing announced.
    await expect(polite(page)).toHaveText("");
    await expect(assertive(page)).toHaveText("");
  });
}

test("at 360px the read after Publish shows Checking…; Not yet deployed then adds its Rebuild below without moving the explanation or the status line", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await siteBehind(request);
  await stub(request, { dispatch: "refused" });
  const title = uniqueTitle("slow publish");
  const draft = await seedProject(request, publishable(title));
  const status = await holdPublication(page, false);
  await openEditor(page, draft.id);

  status.arm();
  await publishThroughReview(page, title);
  await expect(stateBlock(page).getByText(CHECKING)).toBeVisible();
  await expect(
    stateBlock(page).getByText("Published", { exact: true }),
  ).toBeVisible();
  const before = await stateGeometry(page);

  status.release();
  await expect(statusText(page)).toContainText(
    "Not yet deployed Your published revision is saved, but no site deployment has started.",
  );
  await expect(statusText(page)).toBeFocused();
  await expect(
    stateBlock(page).getByRole("button", { name: "Rebuild site" }),
  ).toBeVisible();
  const after = await stateGeometry(page);
  // The Content State chip, the explanation and the status line stay; the
  // Rebuild row is the new information below them.
  expect(after.parts.slice(0, 1)).toEqual(before.parts.slice(0, 1));
  expect(after.parts.slice(2, 4).map(([x, y]) => [x, y])).toEqual(
    before.parts.slice(2, 4).map(([x, y]) => [x, y]),
  );
  await expect(polite(page)).toHaveText("");
  await expect(assertive(page)).toHaveText("");
});

test("Publish Review is a full-screen sheet below 720px with Cancel at the top", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const title = uniqueTitle("sheet");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await publishButton(page).click();
  const dialog = review(page);
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box?.width).toBe(360);
  expect(box?.height).toBe(740);
  await expect(dialog.getByRole("button", { name: "Cancel" })).toHaveCount(2);
  await dialog.getByRole("button", { name: "Cancel" }).first().click();
  await expect(dialog).toBeHidden();
  await expect(publishButton(page)).toBeFocused();
  expect((await readProject(request, draft.id)).contentState).toBe("draft");
});
