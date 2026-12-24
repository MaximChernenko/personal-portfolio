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
  CONFIRM_FALLBACK,
  EDITOR_STATE,
  pageAlert,
  publishElsewhere,
  readProject,
  saveElsewhere,
  seedProject,
  translationStatus,
  useOwnClient,
  watchPage,
  type ProjectContent,
} from "@e2e/support/cms";
import { field } from "@e2e/support/editor";
import { seedInState } from "@e2e/support/preview";
import { reflowProblems } from "@e2e/support/reflow";
import { expectTheme, storeTheme } from "@e2e/support/theme";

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

/** `publishable` with every Tier-1 field in Ukrainian too (story 18.2). */
const bilingual = (title: string): ProjectContent => ({
  ...publishable(title),
  body: {
    title: { en: title, uk: "Синтетичний проєкт" },
    summary: { en: doc("Synthetic summary"), uk: doc("Опис") },
    role: { en: doc("Synthetic role"), uk: doc("Роль") },
    keyOutcomes: { en: doc("Synthetic outcome"), uk: doc("Підсумок") },
  },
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
  await dialog.getByRole("button", { name: CONFIRM_FALLBACK }).click();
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
  const draft = await seedProject(request, bilingual(title));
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
  // Complete Ukrainian: no warning, and the ordinary button (story 18.2).
  await expect(dialog).not.toContainText("Ukrainian");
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

test("a Publish elsewhere is the stale-write conflict", async ({
  page,
  request,
}) => {
  const before = await stubState(request);
  const title = uniqueTitle("stale");
  const draft = await seedProject(request, publishable(title));
  await openEditor(page, draft.id);
  await publishElsewhere(request, draft.id, draft.etag);
  await publishButton(page).click();
  await review(page).getByRole("button", { name: CONFIRM_FALLBACK }).click();
  await expect(review(page)).toBeHidden();
  await expect(pageAlert(page).first()).toContainText(/\(published\)/);
  await expect(
    stateBlock(page).getByText("Published", { exact: true }),
  ).toBeVisible();
  // One dispatch: the Publish elsewhere; the refused one sent none.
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
    await expect(
      stateBlock(page).getByText("…", { exact: true }),
    ).toHaveAttribute("aria-hidden", "true");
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

// ------------------------------------ the English Fallback warning (18.2)

const WARNING = "Ukrainian translation incomplete";
const listRow = (page: Page, title: string) =>
  page.getByRole("row", { name: new RegExp(`^${title}`) });

test("missing Ukrainian: the review names every gap; Cancel sends nothing; Publish with English fallback publishes, still listed as incomplete", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const title = uniqueTitle("fallback");
  const { body, governance } = bilingual(title);
  const gaps: ProjectContent = {
    body: {
      ...body,
      summary: { en: doc("Synthetic summary") },
      problem: { en: doc("Synthetic problem") },
      constraints: { en: doc("Tier-2, English is enough") },
    },
    governance,
  };
  const draft = await seedProject(request, gaps);
  await openEditor(page, draft.id);
  const sent = publishRequests(page);
  await publishButton(page).click();
  const dialog = review(page);
  await expect(dialog.getByRole("heading", { name: WARNING })).toBeVisible();
  const text =
    "This version has no Ukrainian in 2 fields. This Project's Ukrainian address will show the English content with a notice. It will not be listed as a separate Ukrainian page: the sitemap and the language links (hreflang) leave it out, and it names the English page as its canonical address.";
  await expect(dialog).toContainText(text);
  await expect(dialog).toHaveAccessibleDescription(
    new RegExp(`${text.slice(0, 42)}`),
  );
  await expect(dialog.getByRole("listitem")).toHaveText(["Summary", "Problem"]);
  const confirm = dialog.getByRole("button", { name: CONFIRM_FALLBACK });
  await expect(confirm).not.toHaveAttribute("aria-disabled");
  await expectNoBlockingViolations(page);
  for (const width of [360, 320, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    expect(await reflowProblems(page), `${width}px`).toEqual([]);
  }

  await dialog.getByRole("button", { name: "Cancel" }).last().click();
  await expect(dialog).toBeHidden();
  expect(sent).toEqual([]);
  expect((await readProject(request, draft.id)).contentState).toBe("draft");
  await expect(translationStatus(page)).toHaveText(
    "Ukrainian translation · Saved version: 2 fields missing",
  );

  await publishButton(page).click();
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(translationStatus(page)).toHaveText(
    "Ukrainian translation · Published version: 2 fields missing",
  );
  expect(sent).toHaveLength(1);
  expect((await readProject(request, draft.id)).contentState).toBe("published");
  await page.goto("/projects/");
  await expect(listRow(page, title)).toContainText(
    "2 missing Summary, Problem",
  );
  await watch.expectClean();
});

test("Pending Changes that differ in completeness: list, summary and review describe the Pending Changes, never the published page", async ({
  page,
  request,
}) => {
  // Published without Ukrainian, translated since.
  const translated = uniqueTitle("translated");
  const first = await seedProject(request, publishable(translated));
  const firstLive = await publishElsewhere(request, first.id, first.etag);
  await saveElsewhere(request, first.id, firstLive.etag, bilingual(translated));
  // Published with Ukrainian, a gap since.
  const lapsed = uniqueTitle("lapsed");
  const second = await seedProject(request, bilingual(lapsed));
  const secondLive = await publishElsewhere(request, second.id, second.etag);
  const { body, governance } = bilingual(lapsed);
  await saveElsewhere(request, second.id, secondLive.etag, {
    body: { ...body, role: { en: doc("Synthetic role") } },
    governance,
  });

  await page.goto("/projects/");
  await expect(listRow(page, translated)).toContainText(
    "Pending Changes: Complete",
  );
  await expect(listRow(page, lapsed)).toContainText(
    "Pending Changes: 1 missing Role",
  );

  await openEditor(page, first.id);
  await expect(translationStatus(page)).toHaveText(
    "Ukrainian translation · Pending Changes: complete",
  );
  await publishButton(page).click();
  await expect(review(page)).toBeVisible();
  await expect(review(page)).not.toContainText("Ukrainian");
  await expect(
    review(page).getByRole("button", { name: "Publish changes" }),
  ).toBeVisible();

  await openEditor(page, second.id);
  await expect(translationStatus(page)).toHaveText(
    "Ukrainian translation · Pending Changes: 1 field missing",
  );
  await publishButton(page).click();
  await expect(review(page)).toContainText(
    "This version has no Ukrainian in 1 field.",
  );
  await expect(review(page).getByRole("listitem")).toHaveText(["Role"]);
  await expect(
    review(page).getByRole("button", { name: CONFIRM_FALLBACK }),
  ).toBeVisible();
});

// ------------------------------------------- the NDA checklist (story 16.1)

const NDA_TITLE = "NDA-safe Publishing Checklist";

/** Invented content, labelled Commercial. */
const commercial = (title: string): ProjectContent => ({
  ...publishable(title),
  governance: { evidenceLabel: "commercial", ndaSensitive: true },
});

const checklist = (page: Page) =>
  review(page).getByRole("group", { name: NDA_TITLE });
const boxes = (page: Page) => checklist(page).getByRole("checkbox");
const confirmButton = (page: Page) =>
  review(page).getByRole("button", {
    name: /^Publish (project|changes|with English fallback)$/,
  });

/** Opens the review and waits for its title. */
async function openReview(page: Page) {
  await publishButton(page).click();
  await expect(review(page)).toBeVisible();
}

async function tickAll(page: Page) {
  for (const box of await boxes(page).all()) await box.check();
  await expect(checklist(page)).toContainText("8 of 8 confirmed");
}

/** Counts the page's own Publish requests. */
function publishRequests(page: Page): string[] {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/publish")) sent.push(request.url());
  });
  return sent;
}

test("a Commercial Project is published once all eight items are confirmed, and its new version needs a new checklist", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const before = await siteBehind(request);
  const title = uniqueTitle("commercial");
  const draft = await seedProject(request, commercial(title));
  await openEditor(page, draft.id);
  const sent = publishRequests(page);

  await openReview(page);
  await expect(checklist(page)).toContainText("This version is NDA-sensitive.");
  await expect(checklist(page)).toContainText(
    "This records your own review. It does not replace any required approval from your employer or client, or compliance with your confidentiality obligations.",
  );
  await expect(boxes(page)).toHaveCount(8);
  for (const box of await boxes(page).all())
    await expect(box).not.toBeChecked();
  await expect(checklist(page)).toContainText("0 of 8 confirmed");
  await expectNoBlockingViolations(page);

  // Disabled until all eight are confirmed. A press before that sends nothing
  // and moves focus to the first open item.
  await expect(confirmButton(page)).toHaveAttribute("aria-disabled", "true");
  await expect(confirmButton(page)).toHaveAccessibleDescription(
    "0 of 8 confirmed",
  );
  await boxes(page).first().check();
  await expect(confirmButton(page)).toHaveAttribute("aria-disabled", "true");
  // Playwright waits for a disabled button; a person can press it.
  await confirmButton(page).click({ force: true });
  await expect(checklist(page)).toContainText("Confirm all 8 items – 7 left");
  await expect(boxes(page).nth(1)).toBeFocused();
  await expect(boxes(page).nth(1)).toHaveAttribute("aria-invalid", "true");
  await expect(boxes(page).nth(1)).toHaveAccessibleDescription(
    "Confirm all 8 items – 7 left",
  );
  await expect(boxes(page).first()).not.toHaveAttribute("aria-invalid", "true");
  await expect(boxes(page).first()).toBeChecked();
  await expectNoBlockingViolations(page);
  expect(sent).toEqual([]);
  expect((await readProject(request, draft.id)).contentState).toBe("draft");

  // Cancel forgets the ticks.
  await review(page).getByRole("button", { name: "Cancel" }).click();
  await openReview(page);
  await expect(checklist(page)).toContainText("0 of 8 confirmed");
  await expect(checklist(page)).not.toContainText("left");

  // The eighth tick enables it, and taking any one back disables it again.
  for (const box of (await boxes(page).all()).slice(0, 7)) await box.check();
  await expect(confirmButton(page)).toHaveAttribute("aria-disabled", "true");
  await boxes(page).last().check();
  await expect(confirmButton(page)).not.toHaveAttribute("aria-disabled");
  await boxes(page).first().uncheck();
  await expect(confirmButton(page)).toHaveAttribute("aria-disabled", "true");
  await boxes(page).first().check();
  await confirmButton(page).click();
  await expect(review(page)).toBeHidden();
  await expect(statusText(page)).toBeFocused();
  expect(sent).toHaveLength(1);
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 1);
  await expect(stateBlock(page)).toContainText(
    /NDA-safe Publishing Checklist confirmed \d.* for the published version\./,
  );
  await expect(stateBlock(page)).not.toContainText("Not confirmed yet");
  await expectNoBlockingViolations(page);

  // A newer draft: the approval stays the live version's.
  await field(page, "Title EN").fill(`${title} two`);
  await publishButton(page).click();
  await page
    .getByRole("dialog", { name: "Save before publishing?" })
    .getByRole("button", { name: "Save and review publish" })
    .click();
  await expect(checklist(page)).toContainText("0 of 8 confirmed");
  await review(page).getByRole("button", { name: "Cancel" }).click();
  await expect(stateBlock(page)).toContainText(
    /for the published version\. Not confirmed yet for your pending changes\./,
  );
  await watch.expectClean();
});

test("relabelled as Personal: one more review, then none", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("relabel");
  const draft = await seedProject(request, commercial(title));
  await openEditor(page, draft.id);
  await openReview(page);
  // The English Fallback warning stands above the checklist (story 18.2).
  await expect(confirmButton(page)).toHaveText(CONFIRM_FALLBACK);
  const [warning, list] = [
    await review(page).getByRole("heading", { name: WARNING }).boundingBox(),
    await checklist(page).boundingBox(),
  ];
  expect(warning!.y).toBeLessThan(list!.y);
  await tickAll(page);
  await confirmButton(page).click();
  await expect(review(page)).toBeHidden();

  const live = await readProject(request, draft.id);
  await saveElsewhere(request, draft.id, live.etag, publishable(title));
  await openEditor(page, draft.id);
  await openReview(page);
  await expect(checklist(page)).toContainText(
    "The last published version was NDA-sensitive, so this change is reviewed too.",
  );
  await tickAll(page);
  await confirmButton(page).click();
  await expect(review(page)).toBeHidden();

  const personal = await readProject(request, draft.id);
  await saveElsewhere(request, draft.id, personal.etag, publishable(title));
  await openEditor(page, draft.id);
  await openReview(page);
  await expect(checklist(page)).toHaveCount(0);
  await confirmButton(page).click();
  await expect(review(page)).toBeHidden();
  await expect(stateBlock(page)).not.toContainText(NDA_TITLE);
});

test("a temporary failure keeps the ticks and sends nothing again; a refused checklist clears them; a conflict starts over", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("ticks");
  const draft = await seedProject(request, commercial(title));
  await openEditor(page, draft.id);
  const sent = publishRequests(page);
  const answer = (status: number, code: string) =>
    page.route(
      "**/api/projects/*/publish",
      (route) =>
        route.fulfill({
          status,
          contentType: "application/problem+json",
          body: JSON.stringify({ title: "Refused", status, code }),
        }),
      { times: 1 },
    );

  await openReview(page);
  await tickAll(page);
  for (const [status, code] of [
    [503, "lock_timeout"],
    [429, "rate_limited"],
  ] as const) {
    await answer(status, code);
    const count = sent.length;
    await confirmButton(page).click();
    await expect(review(page).getByRole("alert")).toHaveText(
      "Not published. Nothing changed and your content is kept.",
    );
    await expect(review(page).getByRole("alert")).toBeFocused();
    await expect(checklist(page)).toContainText("8 of 8 confirmed");
    await page.clock.fastForward(30_000);
    expect(sent).toHaveLength(count + 1);
  }

  await answer(409, "nda_publish_blocked");
  await confirmButton(page).click();
  await expect(review(page).getByRole("alert")).toHaveText(
    "Not published. The NDA-safe Publishing Checklist was not accepted and your confirmations were cleared. Reload the page, then review again.",
  );
  await expect(checklist(page)).toContainText("0 of 8 confirmed");
  await expectNoBlockingViolations(page);

  // Saved in another tab after the review opened.
  await tickAll(page);
  await saveElsewhere(
    request,
    draft.id,
    draft.etag,
    commercial(`${title} elsewhere`),
  );
  await confirmButton(page).click();
  await expect(review(page)).toBeHidden();
  await expect(field(page, "Title EN")).toHaveValue(`${title} elsewhere`);
  expect((await readProject(request, draft.id)).contentState).toBe("draft");
  await openReview(page);
  await expect(checklist(page)).toContainText("0 of 8 confirmed");
});

test("a lost answer closes the review and shows the actual state; Rebuild site needs no new checklist", async ({
  page,
  request,
}) => {
  await siteBehind(request);
  const before = await stub(request, { dispatch: "refused" });
  const title = uniqueTitle("nda-lost");
  const draft = await seedProject(request, commercial(title));
  await openEditor(page, draft.id);
  const sent = publishRequests(page);
  // The Publish reaches the API; its answer never reaches the page.
  await page.route("**/api/projects/*/publish", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await openReview(page);
  await tickAll(page);
  await confirmButton(page).click();
  await expect(review(page)).toBeHidden();
  expect(sent).toHaveLength(1);
  const confirmed = /NDA-safe Publishing Checklist confirmed .* version\./;
  await expect(stateBlock(page)).toContainText(confirmed);
  await expect(statusText(page)).toContainText("Not yet deployed");
  const live = await readProject(request, draft.id);
  expect(live.contentState).toBe("published");

  await stub(request, { dispatch: "ok" });
  await stateBlock(page).getByRole("button", { name: "Rebuild site" }).click();
  await expect(statusText(page)).toContainText("Deploying");
  await expect(review(page)).toHaveCount(0);
  await expect(stateBlock(page)).toContainText(confirmed);
  expect((await stubState(request)).dispatches).toBe(before.dispatches + 2);

  // The ticks went with the dialog.
  await saveElsewhere(request, draft.id, live.etag, commercial(`${title} two`));
  await openEditor(page, draft.id);
  await openReview(page);
  await expect(checklist(page)).toContainText("0 of 8 confirmed");
});

test("an item whose NDA status cannot be verified: the reason in place of the checklist, and no way to publish", async ({
  page,
  request,
}) => {
  // Out of band: a live Commercial version nobody confirmed.
  const title = uniqueTitle("unverifiable");
  const id = await seedInState(
    request,
    "published_with_pending_changes",
    `unverifiable-${Date.now().toString(36)}`,
    commercial(title),
  );
  await openEditor(page, id);
  const sent = publishRequests(page);
  await openReview(page);
  await expect(review(page)).toContainText(
    "Not published. The CMS cannot verify the NDA status of this item or its last published version. The checklist cannot resolve this; see the operations runbook.",
  );
  await expect(checklist(page)).toHaveCount(0);
  // Only that reason, although this version lacks Ukrainian too.
  await expect(review(page)).not.toContainText("Ukrainian");
  await expect(confirmButton(page)).toHaveText("Publish changes");
  await expect(confirmButton(page)).toHaveAttribute("aria-disabled", "true");
  await confirmButton(page).click({ force: true });
  await expectNoBlockingViolations(page);
  await review(page).getByRole("button", { name: "Cancel" }).click();
  await expect(review(page)).toBeHidden();
  expect(sent).toEqual([]);
});

for (const theme of ["dark", "light"] as const) {
  for (const enlarged of [false, true]) {
    test(`at 320px${enlarged ? " with 200% text" : ""} in ${theme} the checklist scrolls, fits and works by keyboard`, async ({
      page,
      request,
    }) => {
      await storeTheme(page, theme);
      await page.setViewportSize({ width: 320, height: 640 });
      const title = uniqueTitle("narrow");
      const draft = await seedProject(request, commercial(title));
      await openEditor(page, draft.id);
      await expectTheme(page, theme);
      if (enlarged) {
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
      }
      await publishButton(page).focus();
      await page.keyboard.press("Enter");
      await expect(review(page)).toBeVisible();
      expect(await reflowProblems(page)).toEqual([]);
      const scrolls = await review(page).evaluate(
        (dialog) => dialog.scrollHeight > dialog.clientHeight,
      );
      expect(scrolls).toBe(true);
      const rows = await boxes(page).evaluateAll((inputs) =>
        inputs.map(
          (input) => input.parentElement!.getBoundingClientRect().height,
        ),
      );
      for (const height of rows) expect(height).toBeGreaterThanOrEqual(44);

      // Title, the top Cancel behind it, then the eight in order.
      for (let index = 0; index < 8; index += 1) {
        await page.keyboard.press("Tab");
        await expect(boxes(page).nth(index)).toBeFocused();
        await expect(boxes(page).nth(index)).toBeInViewport();
        await page.keyboard.press("Space");
      }
      await expect(checklist(page)).toContainText("8 of 8 confirmed");
      await expectNoBlockingViolations(page);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(confirmButton(page)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(review(page)).toBeHidden();
      expect((await readProject(request, draft.id)).contentState).toBe(
        "published",
      );
    });
  }
}
