// The Profile editor and Profile Preview (story 13.1), on the editor server
// after every other editor spec (the cms-profile project): the Singleton is
// one item per server, and Project Preview renders its live revision, so
// nothing else may run on that server while these tests change it. Each
// test leaves the Profile as the 0010 seed left it: Published, with the
// fixture's identity.
//
// Covered: the seeded form; save-tier validation on a contact; Save with
// Pending Changes; Preview of the saved version in both Locales (header,
// Homepage and footer from the Working Copy); Discard; Publish through
// Publish Review; the Profile Preview's DOM equal to the published static
// Homepage (FR-28 parity); axe on the editor and Preview.
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { LOCALES } from "@portfolio/contracts";
import { SITE_EXPORT } from "@e2e/site/pages";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  CMS_EDITOR_URL,
  EDITOR_STATE,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import { field, showLocale } from "@e2e/support/editor";
import {
  compositionTree,
  previewBar,
  previewView,
  PUBLIC_SITE_URL,
  SAVED_STATUS,
} from "@e2e/support/preview";

test.describe.configure({ mode: "serial" });
test.use({ storageState: EDITOR_STATE });

const PROFILE_API = `${CMS_EDITOR_URL}/__test/api/profile`;
const STUB = `${CMS_EDITOR_URL}/__test/e2e/site-stub`;
const SEEDED = SITE_EXPORT.profile;
const SAVED = /^Saved \d\d:\d\d$/;

/** The seeded body, as the CMS stores it. */
const SEEDED_BODY = {
  name: { en: SEEDED.locales.en.name, uk: SEEDED.locales.uk.name },
  professionalTitle: {
    en: SEEDED.locales.en.professionalTitle,
    uk: SEEDED.locales.uk.professionalTitle,
  },
  introduction: {
    en: SEEDED.locales.en.introduction,
    uk: SEEDED.locales.uk.introduction,
  },
  email: SEEDED.contact.email!.text,
  githubUrl: SEEDED.contact.github!.href,
  linkedinUrl: SEEDED.contact.linkedin!.href,
};

/** JSON with every object's keys sorted, for order-insensitive equality. */
function sortedJson(value: unknown): string {
  return JSON.stringify(value, (_key, member: unknown) =>
    member !== null && typeof member === "object" && !Array.isArray(member)
      ? Object.fromEntries(
          Object.entries(member).sort(([a], [b]) => a.localeCompare(b)),
        )
      : member,
  );
}

async function profileEtag(request: APIRequestContext): Promise<string> {
  const response = await request.get(PROFILE_API);
  expect(response.ok()).toBe(true);
  return response.headers().etag;
}

/** Back to the seed: no Working Copy, the seeded body live. */
async function restoreSeed(request: APIRequestContext): Promise<void> {
  const current = await request.get(PROFILE_API);
  const item = (await current.json()) as {
    contentState: string;
    body: unknown;
  };
  if (item.contentState === "published_with_pending_changes") {
    await request.post(`${PROFILE_API}/discard`, {
      headers: { "if-match": current.headers().etag },
    });
  }
  const live = (await (await request.get(PROFILE_API)).json()) as {
    body: unknown;
  };
  // jsonb returns keys in its own order: compare ignoring it.
  if (sortedJson(live.body) === sortedJson(SEEDED_BODY)) return;
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: { body: SEEDED_BODY, governance: {} },
  });
  expect(saved.ok()).toBe(true);
  const published = await request.post(`${PROFILE_API}/publish`, {
    headers: { "if-match": saved.headers().etag },
  });
  expect(published.ok()).toBe(true);
}

const actions = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" });
const stateBlock = (page: Page) =>
  page.getByRole("region", { name: "Content state" });

async function openEditor(page: Page) {
  await page.goto("/profile/");
  await expect(field(page, "Name EN")).toBeVisible();
}

async function save(page: Page) {
  await actions(page).getByRole("button", { name: "Save" }).click();
  await expect(actions(page).getByText(SAVED)).toBeVisible();
}

test.beforeEach(async ({ page, request }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
  await request.post(STUB, { data: { reset: true } });
  await restoreSeed(request);
});

test.afterAll(async ({ request }) => {
  await restoreSeed(request);
});

test("the editor shows the seeded, Published Profile under the Profile nav item; axe clean", async ({
  page,
}) => {
  const watch = await watchPage(page);
  await openEditor(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profile");
  await expect(
    page.getByRole("navigation", { name: "CMS" }).getByRole("link", {
      name: "Profile",
    }),
  ).toHaveAttribute("aria-current", "page");
  await expect(stateBlock(page)).toContainText("Published");
  await expect(field(page, "Name EN")).toHaveValue(SEEDED.locales.en.name);
  await expect(field(page, "Professional title EN")).toHaveValue(
    SEEDED.locales.en.professionalTitle,
  );
  await expect(field(page, "Introduction EN")).toHaveValue(
    SEEDED.locales.en.introduction.join("\n\n"),
  );
  await showLocale(page, "Name", "УКР");
  await expect(field(page, "Name УКР")).toHaveValue(SEEDED.locales.uk.name);
  await expect(field(page, "Email")).toHaveValue(SEEDED.contact.email!.text);
  await expect(field(page, "GitHub")).toHaveValue(SEEDED.contact.github!.href);
  await expect(field(page, "LinkedIn")).toHaveValue(
    SEEDED.contact.linkedin!.href,
  );
  await expectNoBlockingViolations(page);
  await watch.expectClean();
});

test("an invalid contact is refused on its field; nothing is saved and the input is kept", async ({
  page,
  request,
}) => {
  const etag = await profileEtag(request);
  await openEditor(page);
  await field(page, "GitHub").fill("https://github.com.evil.example/x");
  await actions(page).getByRole("button", { name: "Save" }).click();
  await expect(field(page, "GitHub")).toBeFocused();
  await expect(field(page, "GitHub")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/Enter your GitHub profile link/)).toBeVisible();
  await expect(field(page, "GitHub")).toHaveValue(
    "https://github.com.evil.example/x",
  );
  expect(await profileEtag(request)).toBe(etag);
});

test("Save makes Pending Changes; Preview shows the saved version in both Locales, header, Homepage and footer; Discard returns to the live version", async ({
  page,
}) => {
  const watch = await watchPage(page);
  await openEditor(page);
  await field(page, "Name EN").fill("Synthetic Preview Name");
  await field(page, "Introduction EN").fill(
    "First synthetic paragraph.\n\nSecond synthetic paragraph.",
  );
  await field(page, "Email").fill("preview@example.org");
  await save(page);
  await expect(stateBlock(page)).toContainText(
    "Published with Pending Changes",
  );

  await actions(page).getByRole("link", { name: "Preview" }).click();
  await expect(page).toHaveURL(/\/profile\/preview\/\?locale=en$/);
  await expect(previewBar(page).getByText(SAVED_STATUS)).toBeVisible();
  const view = previewView(page);
  await expect(view.getByRole("heading", { level: 1 })).toHaveText(
    "Synthetic Preview Name",
  );
  await expect(
    view
      .getByRole("banner")
      .getByRole("link", { name: /Synthetic Preview Name/ }),
  ).toBeVisible();
  // Plain paragraphs, one <p> each.
  for (const text of [
    "First synthetic paragraph.",
    "Second synthetic paragraph.",
  ]) {
    await expect(
      view.getByRole("main").locator("p", { hasText: text }),
    ).toHaveText(text);
  }
  await expect(
    view.getByRole("contentinfo").getByRole("link", { name: /^Email/ }),
  ).toHaveAttribute("href", "mailto:preview@example.org");
  await expectNoBlockingViolations(page);

  // The Language Switch stays in Preview: the Ukrainian Working Copy.
  await view.getByRole("banner").getByRole("link", { name: /^УКР/ }).click();
  await expect(page).toHaveURL(/\/profile\/preview\/\?locale=uk$/);
  await expect(previewView(page)).toHaveAttribute("lang", "uk");
  await expect(previewView(page).getByRole("heading", { level: 1 })).toHaveText(
    SEEDED.locales.uk.name,
  );
  await watch.expectClean();

  await previewBar(page).getByRole("link", { name: "Back to editor" }).click();
  await expect(field(page, "Name EN")).toHaveValue("Synthetic Preview Name");
  await stateBlock(page)
    .getByRole("button", { name: "Discard changes" })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Discard Pending Changes: Profile",
  });
  await dialog.getByRole("button", { name: "Discard changes" }).click();
  await expect(stateBlock(page)).not.toContainText("Pending Changes");
  await expect(field(page, "Name EN")).toHaveValue(SEEDED.locales.en.name);
});

test("Publish goes through Publish Review and leaves the Profile Published", async ({
  page,
  request,
}) => {
  await openEditor(page);
  await field(page, "Professional title EN").fill("Synthetic Published Title");
  await actions(page)
    .getByRole("button", { name: /^Publish( changes)?$/ })
    .click();
  const ask = page.getByRole("dialog", { name: "Save before publishing?" });
  await ask.getByRole("button", { name: "Save and review publish" }).click();
  const review = page.getByRole("dialog", { name: /^Publish changes: / });
  await expect(
    review.getByRole("heading", {
      name: `Publish changes: ${SEEDED.locales.en.name}`,
    }),
  ).toBeFocused();
  await review.getByRole("button", { name: "Publish changes" }).click();
  await expect(review).toBeHidden();
  await expect(stateBlock(page)).toContainText("Published");
  await expect(stateBlock(page)).not.toContainText("Pending Changes");
  const live = (await (await request.get(PROFILE_API)).json()) as {
    body: { professionalTitle: { en: string } };
  };
  expect(live.body.professionalTitle.en).toBe("Synthetic Published Title");
});

test("without a Ukrainian introduction, the Ukrainian Homepage is a whole-item English Fallback with the notice", async ({
  page,
  request,
}) => {
  const { introduction, ...body } = SEEDED_BODY;
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: {
      body: { ...body, introduction: { en: introduction.en } },
      governance: {},
    },
  });
  expect(saved.ok()).toBe(true);
  await page.goto("/profile/preview/?locale=uk");
  const view = previewView(page);
  await expect(view).toHaveAttribute("lang", "uk");
  await expect(view.getByRole("note")).toHaveText(
    /^EN\s*Український переклад ще не готовий — сторінку показано англійською\.$/,
  );
  const name = view.getByRole("heading", { level: 1 });
  await expect(name).toHaveText(SEEDED.locales.en.name);
  await expect(name).toHaveAttribute("lang", "en");
  await expect(
    view.getByRole("banner").locator("[lang='en']", {
      hasText: SEEDED.locales.en.name,
    }),
  ).toBeVisible();
  await expect(
    view.getByRole("main").getByText(SEEDED.locales.en.introduction[0]),
  ).toBeVisible();
  await expectNoBlockingViolations(page);
});

for (const locale of LOCALES) {
  test(`Profile Preview (${locale}) of the live content: its DOM equals the published Homepage's`, async ({
    page,
    context,
    request,
  }) => {
    // A Working Copy equal to the live revision, so both render the same.
    const saved = await request.put(PROFILE_API, {
      headers: { "if-match": await profileEtag(request) },
      data: { body: SEEDED_BODY, governance: {} },
    });
    expect(saved.ok()).toBe(true);
    const watch = await watchPage(page);
    await page.goto(`/profile/preview/?locale=${locale}`);
    await expect(previewBar(page).getByText(SAVED_STATUS)).toBeVisible();
    await expect(previewView(page).getByRole("main")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const preview = await compositionTree(previewView(page), {
      cmsOrigin: CMS_EDITOR_URL,
      profile: true,
    });
    await watch.expectClean();

    const site = await context.newPage();
    await site.goto(`${PUBLIC_SITE_URL}/${locale}/`);
    await expect(site.getByRole("main")).toBeVisible();
    const published = await compositionTree(site.locator("body"));
    await site.close();

    expect(preview).toEqual(published);
  });
}
