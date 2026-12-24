// Project Preview (story 8.8; AD-13, EXPERIENCE.md Preview bar, UX-H8): the
// plan's I/O matrix on the real API, on the editor server with the shared
// session. Each test seeds its own Project, so tests run in parallel. The
// one interception aborts the Preview request for the network failure.
import { expect, test, type Page } from "@playwright/test";
import { CASE_STUDY } from "@e2e/site/pages";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  CMS_EDITOR_URL,
  EDITOR_STATE,
  expectGate,
  pageAlert,
  readProject,
  saveElsewhere,
  seedProject,
  useOwnClient,
  watchPage,
  type ProjectContent,
} from "@e2e/support/cms";
import { field, expectActionBarLayout } from "@e2e/support/editor";
import {
  FAILED_STATUS,
  fixtureContent,
  previewBar,
  previewUrl,
  previewView,
  PUBLIC_SITE_URL,
  SAVED_STATUS,
  seedFixtureMedia,
  seedInState,
} from "@e2e/support/preview";
import { reflowProblems } from "@e2e/support/reflow";

test.use({ storageState: EDITOR_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

let count = 0;
/** A synthetic, unique title, and the slug a Draft previews with. */
function unique(what: string) {
  const title = `Synthetic preview ${what} ${Date.now().toString(36)} ${(count += 1)}`;
  return { title, slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-") };
}

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

/** Publish-ready content, English, or English and Ukrainian. */
function ready(title: string, uk?: string): ProjectContent {
  const both = (en: string, ukText?: string) =>
    ukText === undefined ? { en } : { en, uk: ukText };
  const rich = (en: string, ukText?: string) =>
    ukText === undefined ? { en: doc(en) } : { en: doc(en), uk: doc(ukText) };
  return {
    body: {
      title: both(title, uk),
      summary: rich("Synthetic summary.", uk && "Синтетичний огляд."),
      role: rich("Synthetic role.", uk && "Синтетична роль."),
      keyOutcomes: rich("Synthetic outcome.", uk && "Синтетичний результат."),
    },
    governance: { evidenceLabel: "personal" },
  };
}

const actions = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" });
/** [Preview]: a link with nothing unsaved, otherwise a button. */
const previewButton = (page: Page) =>
  actions(page)
    .getByRole("link", { name: "Preview", exact: true })
    .or(actions(page).getByRole("button", { name: "Preview", exact: true }));

async function expectReady(page: Page, title: string) {
  await expect(previewBar(page).getByText(SAVED_STATUS)).toBeVisible();
  await expect(
    previewView(page).getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
}

test("a publish-ready Draft: the bar, then the public page with its provisional slug; links leave to the public site", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { title } = unique("draft");
  const draft = await seedProject(request, ready(title));
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" && r.method() !== "HEAD") writes.push(r.url());
  });
  await page.goto(previewUrl(draft.id));
  await expectReady(page, title);
  await previewView(page).getByRole("link", { name: /^УКР/ }).click();
  await expect(page).toHaveURL(new RegExp("locale=uk$"));
  await previewView(page).getByRole("link", { name: /^EN/ }).click();
  await expectReady(page, title);
  // Previewing sends no write (AD-13).
  expect(writes).toEqual([]);
  const bar = previewBar(page);
  await expect(
    bar.getByRole("link", { name: "Back to editor" }),
  ).toHaveAttribute("href", `/projects/edit/?id=${draft.id}`);
  // The bar is in the flow above the public header, never over it.
  const barBox = await bar.boundingBox();
  const header = await previewView(page).getByRole("banner").boundingBox();
  expect((header?.y ?? 0) >= (barBox?.y ?? 0) + (barBox?.height ?? 0)).toBe(
    true,
  );
  // Links that leave the item go to the live public site; its own
  // Language Switch stays in Preview.
  // They open in a new tab, announced, with secure attributes (story 8.8):
  // the header's brand link and the level nav's Home.
  for (const name of [
    "Maksym Chernenko (opens in a new tab)",
    "Home (opens in a new tab)",
  ]) {
    const link = previewView(page).getByRole("link", { name, exact: true });
    await expect(link).toHaveAttribute("href", `${PUBLIC_SITE_URL}/en/`);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  // Story 13.2: the header's Work cell (current within its section) and
  // Profile cell, and the level nav's Work, leave for the live site too.
  const nav = previewView(page)
    .getByRole("banner")
    .getByRole("navigation", { name: "Primary" });
  const work = nav.getByRole("link", { name: "Work (opens in a new tab)" });
  await expect(work).toHaveAttribute("href", `${PUBLIC_SITE_URL}/en/work/`);
  await expect(work).toHaveAttribute("aria-current", "true");
  await expect(work).toHaveAttribute("target", "_blank");
  await expect(
    nav.getByRole("link", { name: "Profile (opens in a new tab)" }),
  ).toHaveAttribute("href", `${PUBLIC_SITE_URL}/en/profile/`);
  await expect(
    previewView(page)
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Work (opens in a new tab)" }),
  ).toHaveAttribute("href", `${PUBLIC_SITE_URL}/en/work/`);
  // The Contact disclosure is a control, not a link (story 13.2, D6).
  await expect(
    previewView(page)
      .getByRole("banner")
      .getByRole("button", { name: "Contact", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  // The Language Switch and [Back to editor] stay here.
  const own = previewView(page).getByRole("link", { name: /^УКР/ });
  await expect(own).toHaveAttribute(
    "href",
    previewUrl(draft.id, { locale: "uk" }),
  );
  for (const link of [
    own,
    previewBar(page).getByRole("link", { name: "Back to editor" }),
  ]) {
    await expect(link).not.toHaveAttribute("target", /.+/);
  }
  // The Evidence Label always; no period or technologies were supplied, so
  // neither appears (omitted, not empty).
  const main = previewView(page).getByRole("main");
  await expect(main.locator("p").first()).toContainText(
    "Evidence label: Personal",
  );
  await expect(main.locator("time")).toHaveCount(0);
  await expect(main.getByRole("region", { name: "Technologies" })).toHaveCount(
    0,
  );
  await expect(page).toHaveTitle("Portfolio CMS");
  await expectNoBlockingViolations(page);
  await watch.expectClean();
});

test("the Language Switch keeps the Project and stays on the protected Preview route", async ({
  page,
  request,
}) => {
  const { title, slug } = unique("bilingual");
  const id = await seedInState(
    request,
    "published_with_pending_changes",
    slug,
    ready(title, "Синтетичний двомовний"),
  );
  await page.goto(previewUrl(id));
  await expectReady(page, title);
  await previewView(page).getByRole("link", { name: /^УКР/ }).click();
  await expect(page).toHaveURL(
    `${CMS_EDITOR_URL}${previewUrl(id, { locale: "uk" })}`,
  );
  await expectReady(page, "Синтетичний двомовний");
  await expect(previewView(page)).toHaveAttribute("lang", "uk");
  await previewView(page).getByRole("link", { name: /^EN/ }).click();
  await expectReady(page, title);
});

test("an English-only Pending Changes item in Ukrainian: the English Fallback with its notice", async ({
  page,
  request,
}) => {
  const { title, slug } = unique("fallback");
  const id = await seedInState(
    request,
    "published_with_pending_changes",
    slug,
    ready(title),
  );
  await page.goto(previewUrl(id, { locale: "uk" }));
  await expectReady(page, title);
  await expect(
    previewView(page).getByText(
      "Український переклад ще не готовий — сторінку показано англійською.",
    ),
  ).toBeVisible();
});

test("Unpublished: its Working Copy, which the editor saved", async ({
  page,
  request,
}) => {
  const { title, slug } = unique("unpublished");
  const id = await seedInState(request, "unpublished", slug, ready(title));
  const stored = await readProject(request, id);
  await saveElsewhere(request, id, stored.etag, ready(`${title} edited`));
  await page.goto(previewUrl(id));
  await expectReady(page, `${title} edited`);
});

test("not publish-ready: only the failure, focus on its heading, [Try again] and [Back to editor]", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const draft = await seedProject(request, {
    body: { title: { en: "Synthetic incomplete" } },
    governance: {},
  });
  await page.goto(previewUrl(draft.id));
  await expect(previewBar(page)).toContainText(FAILED_STATUS);
  const heading = page.getByRole("heading", {
    level: 1,
    name: "Preview could not be shown: it does not meet the publish requirements yet: an English title, summary, role and key outcomes, an Evidence Label, an English problem when there is a case study, and every case-study entry and ADR complete in English. Your saved content is unchanged.",
  });
  await expect(heading).toBeFocused();
  await expect(previewView(page)).toHaveCount(0);
  await expect(page.getByText("Synthetic incomplete")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Back to editor" })
    .click();
  await expect(page).toHaveURL(
    `${CMS_EDITOR_URL}/projects/edit/?id=${draft.id}`,
  );
  await expect(field(page, "Title EN")).toHaveValue("Synthetic incomplete");
  await watch.expectClean();
});

test("the failure state passes axe and reflows at 320", async ({
  page,
  request,
}) => {
  const draft = await seedProject(request, {
    body: { title: { en: "Synthetic incomplete" } },
    governance: {},
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(previewUrl(draft.id));
  await expect(previewBar(page)).toContainText(FAILED_STATUS);
  await expectNoBlockingViolations(page);
  expect(await reflowProblems(page)).toEqual([]);
});

test("a network failure: the failure with its reason; [Try again] recovers", async ({
  page,
  request,
}) => {
  const { title } = unique("network");
  const draft = await seedProject(request, ready(title));
  await page.route("**/api/projects/*/preview", (route) => route.abort());
  await page.goto(previewUrl(draft.id));
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Preview could not be shown: the CMS could not be reached. Your saved content is unchanged.",
    }),
  ).toBeFocused();
  await page.unroute("**/api/projects/*/preview");
  await page.getByRole("button", { name: "Try again" }).click();
  await expectReady(page, title);
});

test("Published with nothing new: nothing to preview; in the editor [Preview] is unavailable with its reason", async ({
  page,
  request,
}) => {
  const { title, slug } = unique("published");
  const id = await seedInState(request, "published", slug, ready(title));
  await page.goto(previewUrl(id));
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Nothing to preview: the published version matches your saved version.",
    }),
  ).toBeFocused();
  await expectNoBlockingViolations(page);

  await page.goto(`/projects/edit/?id=${id}`);
  const button = previewButton(page);
  await expect(button).toHaveAttribute("aria-disabled", "true");
  // One line with Publish's reason (story 9.12).
  await expect(button).toHaveAccessibleDescription(
    "Nothing to preview or publish: the published version matches your saved version.",
  );
  // A press does nothing (force: Playwright waits on aria-disabled).
  await button.click({ force: true });
  await expect(page).toHaveURL(/\/projects\/edit\//);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // The longest text the bar holds: on a phone it still fits two rows and the
  // sticky budget; at 320px it exceeds it on a short screen and sits in the
  // flow (accepted, 2026-12-22).
  const position = () =>
    actions(page).evaluate((element) => getComputedStyle(element).position);
  for (const [width, height, sticky] of [
    [390, 664, true],
    [375, 553, true],
    [360, 640, true],
    [320, 568, false],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expectActionBarLayout(page);
    await expect
      .poll(position, { message: `${width}x${height}` })
      .toBe(sticky ? "sticky" : "static");
  }
});

test("an unknown or malformed id, or none: not found, with a way back", async ({
  page,
}) => {
  for (const url of [
    previewUrl("999999999"),
    "/projects/preview/?id=abc",
    "/projects/preview/",
  ]) {
    await page.goto(url);
    await expect(
      page.getByRole("heading", { level: 1, name: "Project not found." }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("main").getByRole("link", { name: "Back to projects" }),
  ).toHaveAttribute("href", "/projects/");
});

test("signed out: the sign-in gate in place, and no Preview request before sign-in", async ({
  browser,
  request,
}) => {
  const { title } = unique("gated");
  const draft = await seedProject(request, ready(title));
  // No session: Playwright would otherwise apply this file's storageState.
  const context = await browser.newContext({
    baseURL: CMS_EDITOR_URL,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  const previews: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/preview")) {
      if (new URL(r.url()).pathname.startsWith("/api/")) previews.push(r.url());
    }
  });
  await page.goto(previewUrl(draft.id));
  await expectGate(page);
  await expect(page.getByText(title)).toHaveCount(0);
  expect(previews).toEqual([]);
  // Straight to the API: 401, no content, no existence signal.
  const api = await page.request.get(`/api/projects/${draft.id}/preview`);
  expect(api.status()).toBe(401);
  expect(api.headers()["cache-control"] ?? "").not.toContain("public");
  expect(await api.text()).not.toContain(title);
  await context.close();
});

test("a new, never-saved Project: [Preview] is unavailable with its reason, edited or not", async ({
  page,
}) => {
  await page.goto("/projects/edit/");
  const button = previewButton(page);
  // Untouched, Publish has nothing to do either: one line says so for
  // both (story 9.12); edited, Publish offers to save first.
  for (const [title, reason] of [
    ["", "Save the project to preview or publish it."],
    ["Synthetic never saved", "Save the project to preview it."],
  ] as const) {
    if (title !== "") await field(page, "Title EN").fill(title);
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).toHaveAccessibleDescription(reason);
    await button.click({ force: true });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/projects\/edit\/$/);
  }
});

test("a clean editor opens Preview directly; Back to editor returns", async ({
  page,
  request,
}) => {
  const { title } = unique("clean");
  const draft = await seedProject(request, ready(title));
  await page.goto(`/projects/edit/?id=${draft.id}`);
  await expect(field(page, "Title EN")).toHaveValue(title);
  await previewButton(page).click();
  await expect(page).toHaveURL(`${CMS_EDITOR_URL}${previewUrl(draft.id)}`);
  await expectReady(page, title);
  await previewBar(page).getByRole("link", { name: "Back to editor" }).click();
  await expect(field(page, "Title EN")).toHaveValue(title);
});

test("unsaved edits: [Preview] asks first; Cancel keeps them; [Save and preview] saves, then shows the saved version", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { title } = unique("unsaved");
  const draft = await seedProject(request, ready(title));
  await page.goto(`/projects/edit/?id=${draft.id}`);
  const edited = `${title} edited`;
  await field(page, "Title EN").fill(edited);
  await previewButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Save before previewing?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/projects\/edit\//);
  await expect(field(page, "Title EN")).toHaveValue(edited);
  expect((await readProject(request, draft.id)).body.title).toEqual({
    en: title,
  });

  await previewButton(page).click();
  await dialog.getByRole("button", { name: "Save and preview" }).click();
  await expect(page).toHaveURL(`${CMS_EDITOR_URL}${previewUrl(draft.id)}`);
  await expectReady(page, edited);
  expect((await readProject(request, draft.id)).body.title).toEqual({
    en: edited,
  });
  // Back returns to the editor, with no leave prompt and nothing unsaved.
  await page.goBack();
  await expect(field(page, "Title EN")).toHaveValue(edited);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await watch.expectClean();
});

test("[Save and preview] on a stale version: the conflict, the edits kept, and no Preview", async ({
  page,
  request,
}) => {
  const { title } = unique("stale");
  const draft = await seedProject(request, ready(title));
  await page.goto(`/projects/edit/?id=${draft.id}`);
  await expect(field(page, "Title EN")).toHaveValue(title);
  await saveElsewhere(
    request,
    draft.id,
    draft.etag,
    ready(`${title} elsewhere`),
  );
  const mine = `${title} mine`;
  await field(page, "Title EN").fill(mine);
  await previewButton(page).click();
  await page
    .getByRole("dialog", { name: "Save before previewing?" })
    .getByRole("button", { name: "Save and preview" })
    .click();
  await expect(
    pageAlert(page).filter({ hasText: /were not saved\./ }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/edit\//);
  await expect(field(page, "Title EN")).toHaveValue(mine);
  expect((await readProject(request, draft.id)).body.title).toEqual({
    en: `${title} elsewhere`,
  });
});

test("[Save and preview] that fails validation stays in the editor with its errors", async ({
  page,
  request,
}) => {
  const { title } = unique("invalid");
  const draft = await seedProject(request, ready(title));
  await page.goto(`/projects/edit/?id=${draft.id}`);
  await field(page, "Title EN").fill("x".repeat(201));
  await previewButton(page).click();
  await page
    .getByRole("dialog", { name: "Save before previewing?" })
    .getByRole("button", { name: "Save and preview" })
    .click();
  await expect(page).toHaveURL(/\/projects\/edit\//);
  await expect(page.getByText("Use at most 200 characters.")).toBeVisible();
  await expect(actions(page).getByRole("status")).toHaveText("Unsaved changes");
  expect((await readProject(request, draft.id)).body.title).toEqual({
    en: title,
  });
});

test("the Preview of a publish-ready page reflows at 320 with the bar's status above its control", async ({
  page,
  request,
}) => {
  const { title } = unique("narrow");
  const draft = await seedProject(request, ready(title));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(previewUrl(draft.id));
  await expectReady(page, title);
  expect(await reflowProblems(page)).toEqual([]);
  const status = await previewBar(page).getByText(SAVED_STATUS).boundingBox();
  const back = await previewBar(page)
    .getByRole("link", { name: "Back to editor" })
    .boundingBox();
  expect((back?.y ?? 0) >= (status?.y ?? 0) + (status?.height ?? 0)).toBe(true);
});

test("a Commercial case study previews with its statement under the title; its ADR opens in Preview; Publish answers 409", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { title } = unique("commercial case");
  const adrId = "ffffffff-0000-4000-8000-000000000001";
  const content = ready(title);
  const draft = await seedProject(request, {
    body: {
      ...content.body,
      problem: { en: doc("Synthetic problem.") },
      adrs: [
        {
          id: adrId,
          title: { en: "Synthetic record" },
          date: "2026-12-21",
          context: { en: doc("Context.") },
          decision: { en: doc("Decision.") },
          alternatives: { en: doc("Alternatives.") },
          consequences: { en: doc("Consequences.") },
        },
      ],
    },
    governance: { evidenceLabel: "commercial", ndaSensitive: true },
  });
  await page.goto(previewUrl(draft.id));
  await expectReady(page, title);
  const view = previewView(page);
  const statement = view.getByRole("note");
  await expect(statement).toHaveText(
    "This case study presents an anonymized account of commercial engineering work. Only information cleared for public disclosure is included.",
  );
  // Under the title, before the first section.
  const [h1, note, summary] = await Promise.all(
    [
      view.getByRole("heading", { level: 1 }),
      statement,
      view.locator("#project-summary"),
    ].map(async (locator) => (await locator.boundingBox())!.y),
  );
  expect(h1).toBeLessThan(note);
  expect(note).toBeLessThan(summary);

  // A provisional number, in this tab; nothing registers it.
  await view.getByRole("link", { name: "ADR-001 Synthetic record" }).click();
  await expect(page).toHaveURL(/&adr=1$/);
  await expect(previewView(page).getByRole("heading", { level: 1 })).toHaveText(
    "Synthetic record",
  );
  expect((await readProject(request, draft.id)).adrNumbers).toEqual({});

  const refused = await request.post(
    `${CMS_EDITOR_URL}/__test/api/projects/${draft.id}/publish`,
    { headers: { "if-match": draft.etag } },
  );
  expect(refused.status()).toBe(409);

  // An ADR the saved version does not have.
  await page.goto(previewUrl(draft.id, { adr: 9 }));
  await expect(
    page.getByRole("heading", { name: "The saved version has no such ADR." }),
  ).toBeFocused();
  await watch.expectClean();
});

// Story 17.2: the previewed page has the public compact header, below the
// Preview bar's place in the flow, and its anchors land clear of it.
test("the compact header works in Preview: it follows the page past the bar, and an anchor lands below it", async ({
  page,
  request,
}) => {
  await seedFixtureMedia(request);
  // Its own title: the parity test finds the fixture's Projects by theirs.
  const { title, slug } = unique("compact");
  const content = fixtureContent(CASE_STUDY);
  const id = await seedInState(
    request,
    "published_with_pending_changes",
    slug,
    {
      ...content,
      body: { ...content.body, title: { en: title, uk: title } },
    },
  );
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(previewUrl(id, { theme: "light" }));
    const view = previewView(page);
    const station = view.locator('main nav a[href^="#"]').nth(3);
    await expect(station).toBeVisible();
    const target = (await station.getAttribute("href"))!;
    const header = view.locator("header");
    const place = (await header.boundingBox())!.height;
    await station.click();
    await expect(header).toHaveAttribute("data-compact", /.*/);
    await expect(station).toHaveAttribute("aria-current", "location");
    // Slid in.
    const bar = header.locator("> div");
    await expect.poll(async () => (await bar.boundingBox())!.y).toBe(0);
    expect((await header.boundingBox())!.height).toBe(place);
    const section = (await view.locator(target).boundingBox())!;
    expect(section.y, `${width}`).toBeGreaterThanOrEqual(
      (await bar.boundingBox())!.height,
    );
  }
});
