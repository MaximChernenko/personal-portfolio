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
// Homepage (FR-28 parity); axe on the editor and Preview. Story 13.3:
// Experience, Skills and Education added, edited, reordered and removed,
// with a Save and reload round trip that keeps each NDA flag on its entry;
// Employer Disclosure making the descriptor required; a rich-text summary;
// the NDA Publish refusal and Discard; a published English-Fallback Profile
// beside a Ukrainian Project Preview; axe on the expanded editor.
import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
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
import { chooseMonth, field, showLocale } from "@e2e/support/editor";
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

// ------------------------------------------------------------ story 13.3

/** One entry of a section, by its title ("Experience 2", "Skills group 1"). */
const entry = (page: Page, title: RegExp) =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3, name: title }) });

const section = (page: Page, name: string) =>
  page.getByRole("region", { name });

/** The entry's reorder menu: one move. */
async function move(scope: Locator, page: Page, action: string) {
  await scope
    .getByRole("button", { name: /Reorder$/ })
    .first()
    .click();
  await page.getByRole("menuitem", { name: action }).click();
}

interface StoredSections {
  readonly contentState: string;
  readonly body: {
    readonly experience?: readonly {
      readonly id: string;
      readonly roleTitle?: { readonly en?: string };
      readonly summary?: { readonly en?: unknown };
      readonly employerDisclosure?: string;
    }[];
    readonly skills?: readonly {
      readonly name?: { readonly en?: string };
      readonly skills: readonly { readonly en?: string }[];
    }[];
    readonly education?: readonly {
      readonly institution?: { readonly en?: string };
    }[];
  };
  readonly governance: {
    readonly experience?: Readonly<Record<string, { ndaSensitive: boolean }>>;
  };
}

async function stored(request: APIRequestContext): Promise<StoredSections> {
  return (await (await request.get(PROFILE_API)).json()) as StoredSections;
}

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

test("Experience, Skills and Education: add, edit, reorder and remove; Save and reload keep every value, its order and each flag on its entry; axe on the expanded editor", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  await openEditor(page);
  const experience = section(page, "Experience");
  await expect(
    experience.getByText("No Experience entries yet."),
  ).toBeVisible();
  for (const title of [
    "Synthetic Role One",
    "Synthetic Role Two",
    "Synthetic Role Three",
  ]) {
    await experience
      .getByRole("button", { name: "Add Experience entry" })
      .click();
    // The new entry's role title has focus.
    await expect(page.locator(":focus")).toHaveAccessibleName("Role title EN");
    await page.keyboard.insertText(title);
  }
  // One and Two are flagged; One is removed below, its flag with it.
  for (const flagged of [/^Experience 1 /, /^Experience 2 /]) {
    await entry(page, flagged).getByLabel("NDA-sensitive content").check();
  }

  const skills = section(page, "Skills");
  await skills.getByRole("button", { name: "Add Skills group" }).click();
  await page.keyboard.insertText("Synthetic Languages");
  const group = entry(page, /^Skills group 1 /);
  for (const name of ["TypeScript", "SQL"]) {
    await group.getByRole("button", { name: "Add skill" }).click();
    await page.keyboard.insertText(name);
  }
  await move(
    group.getByRole("listitem").filter({ hasText: "Skill 2" }),
    page,
    "Move earlier",
  );
  await skills.getByRole("button", { name: "Add Skills group" }).click();
  await page.keyboard.insertText("Synthetic Practices");

  await section(page, "Education")
    .getByRole("button", { name: "Add Education entry" })
    .click();
  await page.keyboard.insertText("Synthetic University");
  await save(page);

  // The ids the first Save stored, and each entry's flag under its own id.
  const initial = await stored(request);
  const idOf = Object.fromEntries(
    initial.body.experience!.map((each) => [each.roleTitle?.en, each.id]),
  );
  const [oneId, twoId, threeId] = [
    "Synthetic Role One",
    "Synthetic Role Two",
    "Synthetic Role Three",
  ].map((title) => idOf[title]!);
  expect(new Set([oneId, twoId, threeId]).size).toBe(3);
  expect(initial.governance.experience).toEqual({
    [oneId!]: { ndaSensitive: true },
    [twoId!]: { ndaSensitive: true },
    [threeId!]: { ndaSensitive: false },
  });

  // Reorder (Three first) and remove (One), then Save again.
  await move(entry(page, /^Experience 3 /), page, "Move to start");
  await expect(page.locator(":focus")).toHaveAccessibleName(
    /^Experience 1 \(Synthetic Role Three\), 1 of 3\. Reorder$/,
  );
  await entry(page, /\(Synthetic Role One\)$/)
    .getByRole("button", { name: /^Remove Experience/ })
    .click();
  await move(entry(page, /^Skills group 2 /), page, "Move to start");
  await save(page);

  // Three and Two keep their first-Save ids, Two keeps its flag, and the
  // removed (flagged) One is gone with its id and flag.
  const first = await stored(request);
  expect(
    first.body.experience!.map((each) => [each.roleTitle?.en, each.id]),
  ).toEqual([
    ["Synthetic Role Three", threeId],
    ["Synthetic Role Two", twoId],
  ]);
  expect(first.governance.experience).toEqual({
    [threeId!]: { ndaSensitive: false },
    [twoId!]: { ndaSensitive: true },
  });
  expect(JSON.stringify(first)).not.toContain(oneId!);
  expect(first.body.skills!.map((each) => each.name?.en)).toEqual([
    "Synthetic Practices",
    "Synthetic Languages",
  ]);
  expect(first.body.skills![1]!.skills.map((each) => each.en)).toEqual([
    "SQL",
    "TypeScript",
  ]);
  expect(first.body.education!.map((each) => each.institution?.en)).toEqual([
    "Synthetic University",
  ]);

  // Reload: every value in its order, the flag on the same entry.
  await page.reload();
  await expect(field(page, "Name EN")).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: /^Experience \d/ }),
  ).toHaveText([
    "Experience 1 (Synthetic Role Three)",
    "Experience 2 (Synthetic Role Two)",
  ]);
  await expect(
    entry(page, /\(Synthetic Role Two\)$/).getByLabel("NDA-sensitive content"),
  ).toBeChecked();
  await expect(
    entry(page, /\(Synthetic Role Three\)$/).getByLabel(
      "NDA-sensitive content",
    ),
  ).not.toBeChecked();
  await expect(
    page.getByRole("heading", { level: 3, name: /^Skills group/ }),
  ).toHaveText([
    "Skills group 1 (Synthetic Practices)",
    "Skills group 2 (Synthetic Languages)",
  ]);
  const languages = entry(page, /\(Synthetic Languages\)$/);
  await expect(languages.getByLabel("Skill 1, English")).toHaveValue("SQL");
  await expect(languages.getByLabel("Skill 2, English")).toHaveValue(
    "TypeScript",
  );
  await expect(
    actions(page).getByRole("button", { name: "Save" }),
  ).toBeDisabled();
  await expectNoBlockingViolations(page);
  await watch.expectClean();
  expect((await stored(request)).governance).toEqual(first.governance);
});

test("Employer Disclosure: Anonymized makes the neutral descriptor required, with the consequence line; Named requires the employer name and never sends the hidden descriptor", async ({
  page,
  request,
}) => {
  await openEditor(page);
  await section(page, "Experience")
    .getByRole("button", { name: "Add Experience entry" })
    .click();
  const one = entry(page, /^Experience 1/);
  const disclosure = one.getByRole("group", { name: "Employer disclosure" });
  await expect(disclosure).toContainText(
    "Anonymized: the public site shows the neutral descriptor instead of the employer's name, including page metadata and link previews.",
  );
  await expect(one.getByLabel("Neutral descriptor EN")).toHaveCount(0);
  await disclosure.getByLabel("Anonymized").check();
  const descriptor = one.getByRole("group", {
    name: "Neutral descriptor",
    exact: true,
  });
  await expect(descriptor).toContainText("Required");
  await expect(one.getByLabel("Neutral descriptor EN")).toHaveAttribute(
    "aria-required",
    "true",
  );
  await expect(one.getByText(/Kept in the CMS only/)).toBeVisible();
  // A descriptor over the limit, then Named: the hidden descriptor is kept
  // in the form but never sent, so it cannot block Save.
  const tooLong = "D".repeat(161);
  await one.getByLabel("Neutral descriptor EN").fill(tooLong);
  await disclosure.getByLabel("Named").check();
  await expect(one.getByLabel("Neutral descriptor EN")).toHaveCount(0);
  await expect(one.getByLabel("Employer name")).toHaveAttribute(
    "aria-required",
    "true",
  );
  await save(page);
  const saved = (await stored(request)).body.experience!;
  expect(saved).toHaveLength(1);
  expect(saved[0]!.employerDisclosure).toBe("named");
  expect(saved[0]).not.toHaveProperty("employerDescriptor");
  await disclosure.getByLabel("Anonymized").check();
  await expect(one.getByLabel("Neutral descriptor EN")).toHaveValue(tooLong);
});

test("a rich-text summary with a list and a link is stored as AD-18 rich text", async ({
  page,
  request,
}) => {
  await openEditor(page);
  await section(page, "Experience")
    .getByRole("button", { name: "Add Experience entry" })
    .click();
  await page.keyboard.insertText("Synthetic Rich Role");
  const summary = entry(page, /^Experience 1/).getByLabel("Summary EN", {
    exact: true,
  });
  await summary.click();
  await page.keyboard.type("Built synthetic tools.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- One");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Two");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("See ");
  await page.keyboard.press("ControlOrMeta+k");
  const popover = page.getByRole("dialog", { name: "Link" });
  await popover
    .getByLabel("Link address")
    .fill("https://example.com/synthetic");
  await popover.getByLabel("Link address").press("Enter");
  await expect(popover).toBeHidden();
  await save(page);
  const text = JSON.stringify(
    (await stored(request)).body.experience![0]!.summary!.en,
  );
  expect(text).toContain('"type":"bulletList"');
  expect(text).toContain('"href":"https://example.com/synthetic"');
  expect(text).toContain("Built synthetic tools.");
});

test("an NDA-sensitive entry: Publish is refused with the Profile wording and nothing changes; Discard returns to the live version", async ({
  page,
  request,
}) => {
  await openEditor(page);
  await section(page, "Experience")
    .getByRole("button", { name: "Add Experience entry" })
    .click();
  const one = entry(page, /^Experience 1/);
  await page.keyboard.insertText("Synthetic NDA Role");
  await chooseMonth(page, "Start date", 2021, 4, one);
  await one
    .getByRole("group", { name: "Employer disclosure" })
    .getByLabel("Named")
    .check();
  await one.getByLabel("Employer name").fill("Synthetic Works");
  await one.getByLabel("Summary EN", { exact: true }).click();
  await page.keyboard.type("Synthetic summary.");
  await one.getByLabel("NDA-sensitive content").check();
  await save(page);
  const before = await stored(request);

  await actions(page)
    .getByRole("button", { name: /^Publish( changes)?$/ })
    .click();
  const review = page.getByRole("dialog", { name: /^Publish changes: / });
  await review.getByRole("button", { name: "Publish changes" }).click();
  await expect(review).toContainText(
    "Not published. A profile with NDA-sensitive Experience cannot be published in this version of the CMS.",
  );
  await review.getByRole("button", { name: "Cancel" }).click();
  expect(await stored(request)).toEqual(before);
  await expect(stateBlock(page)).toContainText(
    "Published with Pending Changes",
  );

  await stateBlock(page)
    .getByRole("button", { name: "Discard changes" })
    .click();
  await page
    .getByRole("dialog", { name: "Discard Pending Changes: Profile" })
    .getByRole("button", { name: "Discard changes" })
    .click();
  await expect(stateBlock(page)).not.toContainText("Pending Changes");
  await expect(
    section(page, "Experience").getByText("No Experience entries yet."),
  ).toBeVisible();
});

test("a published English-Fallback Profile leaves a Ukrainian Project Preview in Ukrainian, with the header name in English", async ({
  page,
  request,
}) => {
  // One skill without Ukrainian text: the whole Profile is an English
  // Fallback in Ukrainian (AD-6).
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: {
      body: {
        ...SEEDED_BODY,
        skills: [
          {
            name: { en: "Synthetic Languages", uk: "Синтетичні мови" },
            skills: [{ en: "Synthetic Skill" }],
          },
        ],
      },
      governance: {},
    },
  });
  expect(saved.ok()).toBe(true);
  const published = await request.post(`${PROFILE_API}/publish`, {
    headers: { "if-match": saved.headers().etag },
  });
  expect(published.ok()).toBe(true);
  expect((await stored(request)).contentState).toBe("published");

  const created = await request.post(`${CMS_EDITOR_URL}/__test/api/projects`, {
    data: {
      body: {
        title: { en: "Synthetic Fallback Project", uk: "Синтетичний проєкт" },
        summary: { en: doc("Summary."), uk: doc("Підсумок.") },
        role: { en: doc("Role."), uk: doc("Роль.") },
        keyOutcomes: { en: doc("Outcomes."), uk: doc("Результати.") },
      },
      governance: { evidenceLabel: "personal" },
    },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  await page.goto(`/projects/preview/?id=${id}&locale=uk`);
  const view = previewView(page);
  await expect(view.getByRole("heading", { level: 1 })).toHaveText(
    "Синтетичний проєкт",
  );
  await expect(
    view.getByRole("main").locator("[lang='uk']").first(),
  ).toBeVisible();
  await expect(
    view.getByRole("banner").locator("[lang='en']", {
      hasText: SEEDED.locales.en.name,
    }),
  ).toBeVisible();
});
