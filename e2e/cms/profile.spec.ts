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
// the NDA checklist at Publish and Discard; a published English-Fallback Profile
// beside a Ukrainian Project Preview; axe on the expanded editor.
// Refinement 2026-12-20: collapsible cards (collapsed on load, summaries,
// one open per section, values and Locale kept, a new entry opens); drag
// and drop by mouse and touch from the handle only, nested skills within
// their group, values, flags and the open card moving with the entry;
// dynamic validation with card error counts, summary links into collapsed
// cards and hidden Locales, reorder and remove; the skill row's alignment
// in every feedback state; the fallback notice's presentation in Preview.
// Refinement 2026-12-21: the action bar at 320, 360, 390 and desktop;
// narrow card headers; an edit's dependent error (Named → Employer name)
// appearing at once while untouched new cards stay quiet.
// Story 13.2: the Preview's Homepage (readout bay) and Profile page views
// equal to the published static pages for a Working Copy equal to the
// fixture's whole Profile (R29); the Profile cell and "Full profile →"
// staying in Preview; an English-Fallback Profile page view with axe.
// Story 14.3: the featured Projects chosen, reordered by keyboard and by
// drag, removed, saved, previewed and published; the refusals for a Project
// that is not published; the Project list failing beside a working Save; the
// Preview's Homepage equal to the published one with its three platforms.
// Story 20.3: the CV uploaded, saved, previewed, published with what Publish
// Review says of it, replaced, removed and refused; the parity tests above
// render it on both sides.
import { readFileSync } from "node:fs";
import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { LOCALES } from "@portfolio/contracts";
import { SITE_EXPORT, UI } from "@e2e/site/pages";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  CMS_EDITOR_URL,
  CONFIRM_FALLBACK,
  EDITOR_STATE,
  expectFocusedInTheClear,
  openGaps,
  translationStatus,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import {
  chooseMonth,
  expectActionBarLayout,
  field,
  showLocale,
} from "@e2e/support/editor";
import { pngFile } from "@e2e/support/images";
import { holdUploads, sendProgress } from "@e2e/support/uploads";
import {
  compositionTree,
  FAILED_STATUS,
  FIXTURE_CV,
  FIXTURE_CV_FILE,
  liveFeaturedIds,
  seedFixtureCv,
  seedFixtureMedia,
  previewBar,
  previewView,
  PUBLIC_SITE_URL,
  SAVED_STATUS,
} from "@e2e/support/preview";
import { reflowProblems } from "@e2e/support/reflow";
import {
  expectTheme,
  GROUND,
  otherTheme,
  storedTheme,
  storeTheme,
  type Theme,
} from "@e2e/support/theme";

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

/** The fixture's Anonymized entry's employer: the CI denylist's sentinel. */
const ANONYMIZED_SOURCE = "Quillfeather Analytics";

/**
 * A Working Copy whose Preview model equals the fixture export's Profile
 * (story 13.2): the seeded identity plus the fixture's primary expertise,
 * Experience (a Named entry and an Anonymized one, with cleared flags),
 * Skills and Education, so Preview and the static site render one Profile.
 */
function fixtureWorkingCopy(featuredProjects?: readonly string[]) {
  const { en, uk } = SEEDED.locales;
  const ids = en.experience.map(
    (_, index) =>
      `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  );
  return {
    body: {
      ...SEEDED_BODY,
      ...(featuredProjects === undefined ? {} : { featuredProjects }),
      cv: { sha256: FIXTURE_CV.sha256 },
      primaryExpertise: { en: en.primaryExpertise!, uk: uk.primaryExpertise! },
      experience: en.experience.map((entry, index) => {
        const other = uk.experience[index]!;
        // The fixture's Named entry has one employer text in both Locales.
        const named = entry.employer === other.employer;
        return {
          id: ids[index]!,
          roleTitle: { en: entry.roleTitle, uk: other.roleTitle },
          period: entry.period,
          summary: { en: entry.summary, uk: other.summary },
          employerDisclosure: named ? "named" : "anonymized",
          employerName: named ? entry.employer : ANONYMIZED_SOURCE,
          ...(named
            ? {}
            : {
                employerDescriptor: { en: entry.employer, uk: other.employer },
              }),
        };
      }),
      skills: en.skills.map((group, index) => ({
        name: { en: group.name, uk: uk.skills[index]!.name },
        skills: group.skills.map((skill, at) => ({
          en: skill,
          uk: uk.skills[index]!.skills[at]!,
        })),
      })),
      education: en.education.map((entry, index) => ({
        institution: {
          en: entry.institution,
          uk: uk.education[index]!.institution,
        },
        qualification: {
          en: entry.qualification,
          uk: uk.education[index]!.qualification,
        },
        ...(entry.period === undefined ? {} : { period: entry.period }),
      })),
    },
    governance: {
      experience: Object.fromEntries(
        ids.map((id) => [id, { ndaSensitive: false }]),
      ),
    },
  };
}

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

// The fixture's Experience places an image, which a Save must find (15.2).
test.beforeAll(async ({ request }) => {
  await seedFixtureMedia(request);
  await seedFixtureCv(request);
});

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

test("at 390px with Pending Changes, a slow status read holds the status's place: Checking…, then Live in place, unannounced (refinement 2026-12-21)", async ({
  page,
  request,
}) => {
  // "Published with Pending Changes" and the placeholder chip share one row
  // exactly as that chip and "Live" do (the placeholder is as wide as Live).
  await page.setViewportSize({ width: 390, height: 844 });
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: fixtureWorkingCopy(),
  });
  expect(saved.ok()).toBe(true);
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  await page.route("**/api/site/publication", async (route) => {
    await gate;
    await route.continue();
  });
  await openEditor(page);
  const checking = stateBlock(page).getByText(
    "Checking the public site for the published version…",
  );
  await expect(checking).toBeVisible();
  await expect(stateBlock(page)).toContainText(
    "Published with Pending Changes",
  );
  const geometry = () =>
    page.evaluate(() => {
      const block = document.querySelector('[aria-label="Content state"]')!;
      return [...block.children, document.querySelector("main input")!].map(
        (element) => {
          const rect = element.getBoundingClientRect();
          return [rect.x + scrollX, rect.y + scrollY, rect.height].map(
            Math.round,
          );
        },
      );
    });
  const before = await geometry();

  open();
  await expect(stateBlock(page)).toContainText(/Live · published \d/);
  await expect(checking).toHaveCount(0);
  expect(await geometry()).toEqual(before);
  await expect(page.locator("header [aria-live='polite']")).toHaveText("");
  await expect(page.locator("header [aria-live='assertive']")).toHaveText("");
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

// Story 14.2 (Owner, 2026-12-22); the Project's are in editor-theme.spec.ts.
for (const cms of ["light", "dark"] as const) {
  test(`every Profile Preview opened from the editor starts in the ${cms} CMS's theme, whatever the last one showed`, async ({
    page,
  }) => {
    const other = otherTheme(cms);
    const shows = async (theme: Theme) => {
      await expect(previewView(page)).toHaveAttribute("data-theme", theme);
      await expect(previewView(page)).toHaveCSS(
        "background-color",
        GROUND[theme],
      );
    };
    const switchTheme = () =>
      previewBar(page)
        .getByRole("group", { name: "Theme" })
        .getByRole("button", { name: other === "dark" ? "Dark" : "Light" })
        .click();
    const back = previewBar(page).getByRole("link", { name: "Back to editor" });
    await storeTheme(page, cms);
    await openEditor(page);

    // By [Save and preview], then by the link.
    await field(page, "Name EN").fill("Synthetic Themed Name");
    await actions(page).getByRole("button", { name: "Preview" }).click();
    await page.getByRole("button", { name: "Save and preview" }).click();
    await shows(cms);
    await switchTheme();
    await shows(other);
    // The Profile page view keeps the Preview's theme.
    await previewView(page)
      .getByRole("banner")
      .getByRole("link", { name: "Profile", exact: true })
      .click();
    await expect(page).toHaveURL(/&view=profile/);
    await shows(other);
    await back.click();
    await expectTheme(page, cms);
    await actions(page).getByRole("link", { name: "Preview" }).click();
    await shows(cms);
    expect(await storedTheme(page)).toBe(cms);

    await back.click();
    await stateBlock(page)
      .getByRole("button", { name: "Discard changes" })
      .click();
    await page
      .getByRole("dialog", { name: "Discard Pending Changes: Profile" })
      .getByRole("button", { name: "Discard changes" })
      .click();
    await expect(field(page, "Name EN")).toHaveValue(SEEDED.locales.en.name);
  });
}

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

const cvField = (page: Page) => page.getByRole("region", { name: "CV" });
/** The panel's name of the fixture's file; its size stands under it. */
const cvNamed = (cv: Locator) =>
  cv.getByText(FIXTURE_CV_FILE.name, { exact: true });
const CV_LINE = /^Synthetic CV\.pdf \(PDF, 1\sKB\)$/;

/** Chooses a file with this button of the CV field. */
async function chooseCv(
  page: Page,
  button: string,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const chooser = page.waitForEvent("filechooser");
  await cvField(page).getByRole("button", { name: button }).click();
  await (await chooser).setFiles(file);
}

const cvOf = async (request: APIRequestContext) =>
  (
    (await (await request.get(PROFILE_API)).json()) as {
      body: { cv?: unknown };
    }
  ).body.cv;

test("the CV: uploaded, saved, previewed and published, with what Publish Review says; then removed", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  await openEditor(page);
  const cv = cvField(page);
  await expect(cv.getByText("No CV.")).toBeVisible();
  // What to check is there before anything is chosen.
  await expect(cv).toContainText("your phone number, your home address");
  await expect(cv).toContainText(
    "The CMS does not check the PDF for personal or confidential information.",
  );
  await expect(cv).toContainText(
    "Old copies may remain accessible in caches for some time after replacement or removal.",
  );
  await chooseCv(page, "Choose a PDF", FIXTURE_CV_FILE);
  await expect(cvNamed(cv)).toBeVisible();
  await expect(cv.getByRole("button", { name: "Replace CV" })).toBeFocused();
  await expect(cv.getByRole("status")).toHaveText(
    "Synthetic CV.pdf is uploaded. Save to keep it.",
  );
  // An unsaved change, and nothing more: the stored Profile has none.
  await expect(page).toHaveTitle("• Portfolio CMS");
  expect(await cvOf(request)).toBeUndefined();
  await expectNoBlockingViolations(page);
  await save(page);
  expect(await cvOf(request)).toEqual({ sha256: FIXTURE_CV.sha256 });

  await page.reload();
  await expect(cvNamed(cv)).toBeVisible();
  const [kept] = await Promise.all([
    page.waitForEvent("download"),
    cv.getByRole("link", { name: "Download CV" }).click(),
  ]);
  expect(kept.suggestedFilename()).toBe("Synthetic CV.pdf");
  expect(readFileSync(await kept.path()).equals(FIXTURE_CV_FILE.buffer)).toBe(
    true,
  );

  // Preview offers the Owner-only file where the site offers the public one.
  for (const view of ["", "&view=profile"]) {
    await page.goto(`/profile/preview/?locale=uk${view}`);
    const link = previewView(page)
      .getByRole("main")
      .getByRole("link", { name: "Завантажити CV PDF, 1 КБ англійською" });
    await expect(link).toHaveAttribute(
      "href",
      `/api/profile/cv/${FIXTURE_CV.sha256}/file`,
    );
    const [shown] = await Promise.all([
      page.waitForEvent("download"),
      link.click(),
    ]);
    expect(
      readFileSync(await shown.path()).equals(FIXTURE_CV_FILE.buffer),
    ).toBe(true);
  }

  await openEditor(page);
  const publish = actions(page).getByRole("button", {
    name: /^Publish( changes)?$/,
  });
  await publish.click();
  const review = page.getByRole("dialog", { name: /^Publish changes: / });
  await expect(
    review.getByRole("heading", { name: "This version has a CV" }),
  ).toBeVisible();
  await expect(review.getByText(CV_LINE)).toBeVisible();
  await expect(review).toHaveAccessibleDescription(/phone number/);
  await expectNoBlockingViolations(page);
  await review.getByRole("button", { name: "Publish changes" }).click();
  await expect(review).toBeHidden();
  await expect(stateBlock(page)).not.toContainText("Pending Changes");
  expect(await cvOf(request)).toEqual({ sha256: FIXTURE_CV.sha256 });

  // Without it: a change like any other, and its review says nothing of one.
  await cv.getByRole("button", { name: "Remove CV" }).click();
  await expect(cv.getByText("No CV.")).toBeVisible();
  await expect(cv.getByRole("button", { name: "Choose a PDF" })).toBeFocused();
  await save(page);
  await publish.click();
  await expect(review).toBeVisible();
  await expect(review.getByText("This version has a CV")).toHaveCount(0);
  await review.getByRole("button", { name: "Publish changes" }).click();
  await expect(review).toBeHidden();
  expect(await cvOf(request)).toBeUndefined();
  await watch.expectClean();
});

/** A file over 1 MB, whose upload shows its progress at once. */
const LARGE_CV_FILE = {
  ...FIXTURE_CV_FILE,
  name: "Large CV.pdf",
  buffer: Buffer.concat([
    FIXTURE_CV_FILE.buffer,
    Buffer.alloc(1024 * 1024, "%"),
    Buffer.from("\n%%EOF\n"),
  ]),
};

/** What the card's picture shows: how much of it is ink, 0 without one. */
const inkOf = (cv: Locator) =>
  cv.evaluate((region) => {
    const canvas = region.querySelector("canvas");
    if (canvas === null || canvas.width === 0) return 0;
    const { data } = canvas
      .getContext("2d")!
      .getImageData(0, 0, canvas.width, canvas.height);
    let ink = 0;
    for (let at = 0; at < data.length; at += 4) if (data[at]! < 128) ink += 1;
    return ink;
  });

for (const width of [1440, 360]) {
  test(`the CV at ${width}px: one compact card as large in every state; progress, then processing; the file stays until its replacement is stored`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await holdUploads(page);
    await openEditor(page);
    const cv = cvField(page);
    const area = cv.getByRole("button", { name: "Choose a PDF" });
    const card = (await area.boundingBox())!;
    const note = cv.getByText(/^Old copies may remain/);
    const total = async () => (await cv.boundingBox())!.height;
    const field = await total();
    await expect(note).toBeVisible();

    let release = () => undefined as void;
    const hold = () =>
      page.route("**/api/profile/cv", async (route) => {
        await new Promise<void>((resolve) => (release = resolve));
        await route.continue().catch(() => undefined);
      });
    await hold();
    await chooseCv(page, "Choose a PDF", LARGE_CV_FILE);
    const bar = cv.getByRole("progressbar");
    await expect(bar).toHaveAttribute("value", "0");
    expect(await total()).toBe(field);
    await sendProgress(page, 0.456);
    await expect(bar).toHaveAttribute("value", "45");
    await expect(cv.getByText("45%")).toBeVisible();
    await expect(
      cv.getByText("Uploading Large CV.pdf", { exact: true }),
    ).toBeVisible();
    // All of it is sent: the server works, and no number says how far it is.
    await sendProgress(page, 1);
    await expect(cv.getByText("Processing Large CV.pdf…")).toBeVisible();
    await expect(cv.getByText("Uploaded", { exact: true })).toBeVisible();
    await expect(cv.getByText(/%/)).toHaveCount(0);
    await expect(bar).toHaveAttribute("aria-valuetext", "Uploaded, processing");
    expect(await total()).toBe(field);
    await expectNoBlockingViolations(page);
    release();
    const large = cv.getByText(LARGE_CV_FILE.name, { exact: true });
    await expect(large).toBeVisible();
    await expect(bar).toHaveCount(0);
    expect(await total()).toBe(field);
    // Portrait and no wider than its page needs.
    expect(card.width).toBeLessThanOrEqual(320);
    expect(card.height / card.width).toBeGreaterThan(1.4);
    // The actions stand in the page's top right corner, each a finger's target.
    const sheet = (await cv
      .locator("canvas")
      .locator("xpath=..")
      .boundingBox())!;
    const [download, replace, remove] = await Promise.all(
      [
        cv.getByRole("link", { name: "Download CV" }),
        cv.getByRole("button", { name: "Replace CV" }),
        cv.getByRole("button", { name: "Remove CV" }),
      ].map(async (each) => (await each.boundingBox())!),
    );
    for (const each of [download!, replace!, remove!]) {
      expect(each).toMatchObject({ width: 44, height: 44 });
      expect(each.y).toBeCloseTo(sheet.y, 0);
    }
    expect(remove!.x + 44).toBeCloseTo(sheet.x + sheet.width, 0);
    expect(replace!.x).toBeCloseTo(remove!.x - 44, 1);
    expect(download!.x).toBeCloseTo(remove!.x - 88, 1);
    await cv.getByRole("button", { name: "Remove CV" }).hover();
    await expect(cv.getByRole("tooltip")).toHaveText("Remove");
    await page.mouse.move(1, 1);

    // Its first page as a still picture of a bounded size, no stop of the Tab
    // key and nothing to press.
    const picture = cv.locator("canvas");
    await expect(picture).toHaveCount(1);
    const ink = await inkOf(cv);
    expect(ink).toBeGreaterThan(500);
    expect(
      await picture.evaluate(({ width, height }: HTMLCanvasElement) => [
        width,
        height,
      ]),
    ).toEqual([740, 1047]);
    await expect(picture.locator("xpath=..")).toHaveAttribute("inert", "");
    await expect(cv.locator("iframe, embed, object")).toHaveCount(0);

    // A replacement, cancelled, then refused: what was chosen stays.
    // Other bytes: the same ones again would rename the stored file.
    const next = {
      ...FIXTURE_CV_FILE,
      name: "Next.pdf",
      buffer: Buffer.concat([LARGE_CV_FILE.buffer, Buffer.from("%next\n")]),
    };
    await chooseCv(page, "Replace CV", next);
    await expect(
      cv.getByText("Uploading Next.pdf", { exact: true }),
    ).toBeVisible();
    await expect(large).toBeVisible();
    expect(await inkOf(cv)).toBe(ink);
    expect(await total()).toBe(field);
    await cv.getByRole("button", { name: "Cancel upload" }).click();
    release();
    await expect(cv.getByRole("button", { name: "Replace CV" })).toBeFocused();
    expect(await total()).toBe(field);
    await page.unroute("**/api/profile/cv");
    await chooseCv(page, "Replace CV", {
      ...next,
      buffer: Buffer.from("not a PDF"),
    });
    await expect(cv.getByText(/^Upload failed: it is not a PDF/)).toBeFocused();
    await expect(large).toBeVisible();
    expect(await inkOf(cv)).toBe(ink);
    expect(await total()).toBe(field);
    // A long name ends in the card, on its two lines.
    const long = `${"A_very_long_file_name_".repeat(8)}.pdf`;
    await chooseCv(page, "Choose another file", { ...next, name: long });
    const name = cv.getByText(long, { exact: true });
    await expect(name).toBeVisible();
    const box = (await name.boundingBox())!;
    expect(box.x + box.width).toBeLessThan(card.x + card.width);
    expect(await total()).toBe(field);
    await cv.getByRole("button", { name: "Remove CV" }).click();
    await expect(area).toBeFocused();
    expect(await total()).toBe(field);
  });
}

test("the CV: nothing blinks between two files; a small upload shows no progress unless it is slow", async ({
  page,
}) => {
  await openEditor(page);
  const cv = cvField(page);
  // Every screen the card has been, from now on.
  await cv.evaluate((region) => {
    const seen = ((window as unknown as { __seen: string[] }).__seen = []);
    const look = () => {
      const area = [...region.querySelectorAll("button")].some((button) =>
        button.textContent!.startsWith("Choose a PDF"),
      );
      const screen = region.querySelector("progress")
        ? "progress"
        : area
          ? "area"
          : region.querySelector("canvas") !== null
            ? "page"
            : "between";
      if ((seen as string[]).at(-1) !== screen) (seen as string[]).push(screen);
      requestAnimationFrame(look);
    };
    look();
  });
  const seen = () =>
    page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);

  // A first file, then another: straight from one to the next.
  await chooseCv(page, "Choose a PDF", FIXTURE_CV_FILE);
  await expect(cvNamed(cv)).toBeVisible();
  await expect(cv.getByRole("button", { name: "Replace CV" })).toBeFocused();
  const other = {
    ...FIXTURE_CV_FILE,
    name: "Other.pdf",
    buffer: Buffer.concat([FIXTURE_CV_FILE.buffer, Buffer.from("%other\n")]),
  };
  await chooseCv(page, "Replace CV", other);
  await expect(cv.getByText("Other.pdf", { exact: true })).toBeVisible();
  await expect(cvNamed(cv)).toHaveCount(0);
  expect(await seen()).toEqual(["area", "page"]);

  // A slow connection: after a while it says what it does, and can be stopped.
  let release = () => undefined as void;
  await page.route("**/api/profile/cv", async (route) => {
    await new Promise<void>((resolve) => (release = resolve));
    await route.continue().catch(() => undefined);
  });
  await chooseCv(page, "Replace CV", FIXTURE_CV_FILE);
  await page.waitForTimeout(500);
  await expect(cv.getByRole("progressbar")).toHaveCount(0);
  await expect(cv.getByRole("progressbar")).toBeVisible();
  const cancel = cv.getByRole("button", { name: "Cancel upload" });
  await expect(cancel).toBeFocused();
  await cancel.click();
  release();
  await expect(cv.getByText("Other.pdf", { exact: true })).toBeVisible();
  await expect(cv.getByRole("button", { name: "Replace CV" })).toBeFocused();
  await expect.poll(seen).toEqual(["area", "page", "progress", "page"]);
});

test("the CV: pdf.js loads only for a file, from the CMS itself; one that cannot be drawn keeps its actions", async ({
  page,
}) => {
  const watch = await watchPage(page);
  const scripts: string[] = [];
  page.on("request", (each) => {
    if (/\.m?js(\?|$)/.test(each.url())) scripts.push(each.url());
  });
  await openEditor(page);
  const cv = cvField(page);
  await expect(cv.getByRole("button", { name: "Choose a PDF" })).toBeVisible();
  const worker = () => scripts.filter((url) => url.includes("pdf.worker"));
  expect(worker()).toEqual([]);

  await chooseCv(page, "Choose a PDF", FIXTURE_CV_FILE);
  await expect.poll(() => inkOf(cv)).toBeGreaterThan(500);
  expect(worker()).toHaveLength(1);
  const origin = new URL(page.url()).origin;
  expect(scripts.every((url) => new URL(url).origin === origin)).toBe(true);
  // No scripting of the PDF's.
  expect(scripts.filter((url) => /sandbox|quickjs/.test(url))).toEqual([]);
  await watch.expectClean();

  // The API takes it, because it starts and ends as a PDF does.
  await chooseCv(page, "Replace CV", {
    ...FIXTURE_CV_FILE,
    name: "Unreadable.pdf",
    buffer: Buffer.from("%PDF-1.4\nnothing in it\n%%EOF\n"),
  });
  await expect(cv.getByText("Unreadable.pdf", { exact: true })).toBeVisible();
  await expect(cv.getByText(/^No preview of this file\./)).toBeVisible();
  await expect(cv.locator("canvas")).toHaveCount(0);
  await expect(cv.getByRole("link", { name: "Download CV" })).toBeVisible();
  await expect(cv.getByRole("button", { name: "Remove CV" })).toBeVisible();
  await expectNoBlockingViolations(page);
});

test("the CV: a file that is no longer stored shows the icon and offers no download", async ({
  page,
}) => {
  await openEditor(page);
  const cv = cvField(page);
  await chooseCv(page, "Choose a PDF", FIXTURE_CV_FILE);
  await expect(cvNamed(cv)).toBeVisible();
  await save(page);
  await page.route(`**/api/profile/cv/${FIXTURE_CV.sha256}`, (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/problem+json",
      json: { title: "Not Found", status: 404, code: "not_found" },
    }),
  );
  await page.reload();
  await expect(cv.getByText(/^This file is no longer stored\./)).toBeVisible();
  await expect(cv.getByText(/^No preview/)).toHaveCount(0);
  await expect(cv.locator("canvas")).toHaveCount(0);
  await expect(cv.getByRole("link", { name: "Download CV" })).toHaveCount(0);
  await cv.getByRole("button", { name: "Remove CV" }).click();
  await save(page);
});

test("the CV: its download stays when the file's name cannot be read", async ({
  page,
  request,
}) => {
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: {
      body: { ...SEEDED_BODY, cv: { sha256: FIXTURE_CV.sha256 } },
      governance: {},
    },
  });
  expect(saved.ok()).toBe(true);
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/api/profile/cv/${FIXTURE_CV.sha256}`, async (route) => {
    await held;
    await route.abort();
  });
  await openEditor(page);
  const cv = cvField(page);
  const link = cv.getByRole("link", { name: "Download CV" });
  await expect(cv.getByText("Reading the file’s name…")).toBeVisible();
  await expect(link).toHaveCount(0);
  release();
  await expect(cv.getByText(/^Could not read the file’s name/)).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    link.click(),
  ]);
  expect(download.suggestedFilename()).toBe(FIXTURE_CV_FILE.name);
  expect(
    readFileSync(await download.path()).equals(FIXTURE_CV_FILE.buffer),
  ).toBe(true);
});

test("the CV: a refused file changes nothing and says why; a file the server no longer has is an error on the field", async ({
  page,
}) => {
  await openEditor(page);
  const cv = cvField(page);
  await chooseCv(page, "Choose a PDF", FIXTURE_CV_FILE);
  await expect(cvNamed(cv)).toBeVisible();
  let requests = 0;
  page.on("request", (each) => {
    if (each.method() === "POST" && each.url().endsWith("/api/profile/cv")) {
      requests += 1;
    }
  });
  const pdf = (name: string, buffer: Buffer) => ({
    name,
    mimeType: "application/pdf",
    buffer,
  });
  for (const [button, file, reason, sent] of [
    ["Replace CV", pdf("Image.pdf", pngFile(20, 20, 1)), "it is not a PDF", 1],
    [
      "Choose another file",
      pdf("Cut.pdf", FIXTURE_CV_FILE.buffer.subarray(0, 300)),
      "the PDF is cut off",
      2,
    ],
    [
      "Choose another file",
      pdf("Large.pdf", Buffer.alloc(5 * 1024 * 1024 + 1, "%PDF-")),
      "it is larger than 5 MB",
      2,
    ],
  ] as const) {
    await chooseCv(page, button, file);
    const failure = cv.getByText(
      `Upload failed: ${reason}. The CV did not change.`,
    );
    await expect(failure).toBeFocused();
    await expect(cvNamed(cv)).toBeVisible();
    expect(requests).toBe(sent);
  }
  await expectNoBlockingViolations(page);

  // Another tab saved meanwhile, and the day-old upload was cleaned up.
  const gone = "e".repeat(64);
  await page.route("**/api/profile/cv", (route) =>
    route.fulfill({
      json: {
        sha256: gone,
        bytes: 2048,
        fileName: "Gone.pdf",
        uploadedAt: "2026-12-28T10:00:00.000Z",
      },
    }),
  );
  await chooseCv(page, "Choose another file", FIXTURE_CV_FILE);
  await expect(cv.getByText(/^Gone\.pdf/)).toBeVisible();
  await field(page, "Email").fill("kept@example.org");
  await actions(page).getByRole("button", { name: "Save" }).click();
  await expect(
    cv.getByText(
      "This file is no longer stored. Choose it again or remove it.",
    ),
  ).toBeVisible();
  await expect(cv.getByRole("button", { name: "Replace CV" })).toBeFocused();
  await expect(field(page, "Email")).toHaveValue("kept@example.org");
  await page.unroute("**/api/profile/cv");
  await cv.getByRole("button", { name: "Remove CV" }).click();
  await save(page);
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
  // As on a Project page (refinement 2026-12-20): its own padding, at the
  // reading measure, inside the content column, never across the page.
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await view.getByRole("note").evaluate((el) => {
      const probe = document.createElement("div");
      probe.style.width = "var(--space-measure)";
      el.append(probe);
      const measure = probe.getBoundingClientRect().width;
      probe.remove();
      const box = el.getBoundingClientRect();
      const column = el.parentElement!;
      const outer = column.getBoundingClientRect();
      const style = getComputedStyle(column);
      const own = getComputedStyle(el);
      return {
        padding: `${own.paddingTop} ${own.paddingLeft}`,
        overMeasure: box.width - measure,
        left: box.left - (outer.left + parseFloat(style.paddingLeft)),
        right: outer.right - parseFloat(style.paddingRight) - box.right,
      };
    });
    expect(layout.padding, `${width}`).toBe("12px 16px");
    expect(layout.overMeasure).toBeLessThanOrEqual(0.5);
    expect(Math.abs(layout.left)).toBeLessThan(0.5);
    expect(layout.right).toBeGreaterThanOrEqual(-0.5);
  }
  const name = view.getByRole("heading", { level: 1 });
  await expect(name).toHaveText(SEEDED.locales.en.name);
  await expect(name).toHaveAttribute("lang", "en");
  // The header's identity (the Contact panel's name, closed, too).
  await expect(
    view
      .getByRole("banner")
      .getByRole("link", { name: SEEDED.locales.en.name })
      .locator("[lang='en']", { hasText: SEEDED.locales.en.name }),
  ).toBeVisible();
  await expect(
    view.getByRole("main").getByText(SEEDED.locales.en.introduction[0]),
  ).toBeVisible();
  await expectNoBlockingViolations(page);
});

for (const locale of LOCALES) {
  for (const view of ["home", "profile"] as const) {
    const sitePath = view === "home" ? `/${locale}/` : `/${locale}/profile/`;
    test(`Profile Preview (${locale}, ${view}) of the fixture's Profile: its DOM equals the published ${sitePath}`, async ({
      page,
      context,
      request,
    }) => {
      // A Working Copy equal to the fixture's Profile (story 13.2: the
      // readout and the Profile page render its sections), so both render
      // the same.
      const saved = await request.put(PROFILE_API, {
        headers: { "if-match": await profileEtag(request) },
        data: fixtureWorkingCopy(await liveFeaturedIds(request)),
      });
      expect(saved.ok()).toBe(true);
      const watch = await watchPage(page);
      await page.goto(
        view === "home"
          ? `/profile/preview/?locale=${locale}`
          : `/profile/preview/?locale=${locale}&view=profile`,
      );
      await expect(previewBar(page).getByText(SAVED_STATUS)).toBeVisible();
      const main = previewView(page).getByRole("main");
      await expect(main).toBeVisible();
      // The populated sections are rendered, not only equal.
      if (view === "home") {
        await expect(main).toContainText(
          SEEDED.locales[locale].primaryExpertise!,
        );
        await expect(
          main.getByRole("region", { name: UI[locale].featured }).locator("h3"),
        ).toHaveCount(3);
      } else {
        await expect(
          main.getByRole("heading", { level: 3 }).first(),
        ).toHaveText(SEEDED.locales[locale].experience[0]!.roleTitle);
      }
      await expect(main).not.toContainText(ANONYMIZED_SOURCE);
      // Hydrated: the header's Contact is the disclosure on both sides,
      // beside the Theme switch (story 17.1).
      await expect(
        previewView(page).getByRole("banner").getByRole("button"),
      ).toHaveCount(2);
      await page.evaluate(() => document.fonts.ready);
      const preview = await compositionTree(previewView(page), {
        cmsOrigin: CMS_EDITOR_URL,
        profile: true,
      });
      await watch.expectClean();

      const site = await context.newPage();
      await site.goto(`${PUBLIC_SITE_URL}${sitePath}`);
      await expect(site.getByRole("main")).toBeVisible();
      await expect(site.getByRole("banner").getByRole("button")).toHaveCount(2);
      const published = await compositionTree(site.locator("body"));
      await site.close();

      expect(preview).toEqual(published);
    });
  }
}

test("the Profile's own pages stay in Preview: the Profile cell, Full profile → and the Language Switch", async ({
  page,
  request,
}) => {
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: fixtureWorkingCopy(),
  });
  expect(saved.ok()).toBe(true);
  await page.goto("/profile/preview/?locale=en");
  const view = previewView(page);
  const full = view.getByRole("link", {
    name: "Full profile",
    exact: true,
  });
  await expect(full).toHaveAttribute(
    "href",
    "/profile/preview/?locale=en&view=profile",
  );
  await expect(full).not.toHaveAttribute("target", /./);
  // Work leaves Preview for the live site, in a new tab.
  await expect(
    view.getByRole("main").getByRole("link", { name: /^View work/ }),
  ).toHaveAttribute("target", "_blank");
  await full.click();
  await expect(page).toHaveURL(/\/profile\/preview\/\?locale=en&view=profile$/);
  const cell = view
    .getByRole("banner")
    .getByRole("navigation")
    .getByRole("link", { name: "Profile", exact: true });
  await expect(cell).toHaveAttribute("aria-current", "page");
  await expect(cell).toHaveAttribute(
    "href",
    "/profile/preview/?locale=en&view=profile",
  );
  await view.getByRole("banner").getByRole("link", { name: /^УКР/ }).click();
  await expect(page).toHaveURL(/\/profile\/preview\/\?locale=uk&view=profile$/);
  await expect(previewView(page).getByRole("heading", { level: 1 })).toHaveText(
    SEEDED.locales.uk.name,
  );
  // The previewed theme (story 17.1): the bar and the page's own header set
  // it, its own pages keep it, and the CMS stays Dark.
  await previewBar(page)
    .getByRole("group", { name: "Theme" })
    .getByRole("button", { name: "Light" })
    .click();
  await expect(page).toHaveURL(/\?locale=uk&view=profile&theme=light$/);
  await view.getByRole("banner").getByRole("link", { name: /^EN/ }).click();
  await expect(page).toHaveURL(/\?locale=en&view=profile&theme=light$/);
  await expect(view).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await view.getByRole("button", { name: "Dark theme" }).click();
  await expect(page).toHaveURL(/\?locale=en&view=profile$/);
  await expect(view).toHaveAttribute("data-theme", "dark");
});

test("without a Ukrainian skill, the Ukrainian Profile page view is a whole-item English Fallback, with no axe violation", async ({
  page,
  request,
}) => {
  const copy = fixtureWorkingCopy();
  const [group] = copy.body.skills;
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: {
      ...copy,
      body: {
        ...copy.body,
        skills: [{ ...group!, skills: [{ en: "English only skill" }] }],
      },
    },
  });
  expect(saved.ok()).toBe(true);
  await page.goto("/profile/preview/?locale=uk&view=profile");
  const view = previewView(page);
  await expect(view).toHaveAttribute("lang", "uk");
  await expect(view.getByRole("note")).toContainText(
    "Український переклад ще не готовий — сторінку показано англійською.",
  );
  const main = view.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveAttribute(
    "lang",
    "en",
  );
  await expect(
    main.getByRole("heading", {
      level: 3,
      name: SEEDED.locales.en.experience[0]!.roleTitle,
    }),
  ).toHaveAttribute("lang", "en");
  // The interface stays Ukrainian: the section headings.
  await expect(main.getByRole("heading", { level: 2 }).first()).toHaveText(
    "Досвід",
  );
  await expectNoBlockingViolations(page);

  // The same Working Copy as the Homepage view: the readout bay's English
  // Fallback state (one axe pass per fallback state).
  await page.goto("/profile/preview/?locale=uk");
  const home = previewView(page);
  await expect(home.getByRole("note")).toContainText(
    "Український переклад ще не готовий — сторінку показано англійською.",
  );
  const bay = home.getByRole("region", { name: "Показники профілю" });
  await expect(
    bay.getByText(SEEDED.locales.en.experience[0]!.roleTitle, { exact: true }),
  ).toHaveAttribute("lang", "en");
  await expectNoBlockingViolations(page);
});

// ------------------------------------------------------------ story 13.3

/**
 * One entry's card, by its title ("Synthetic Role One", "Untitled role";
 * refinement 2026-12-20: the card's heading is the entry's title).
 */
const entry = (page: Page, title: string | RegExp) =>
  page.locator("ol > li").filter({
    has: page.getByRole("heading", {
      level: 3,
      name: title,
      exact: typeof title === "string",
    }),
  });

/** A section's cards, in order (not the skills inside a group). */
const cards = (page: Page, name: string) =>
  section(page, name).locator(":scope > ol > li");

/** A card's disclosure toggle. */
const toggle = (card: Locator) =>
  card.getByRole("heading", { level: 3 }).getByRole("button");

/** Each card's `aria-expanded`, in order. */
const openStates = (list: Locator) =>
  toggle(list).evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute("aria-expanded")),
  );

/** Expands a card (collapsing the open one of its section). */
async function expand(card: Locator) {
  const button = toggle(card);
  if ((await button.getAttribute("aria-expanded")) !== "true") {
    await button.click();
  }
  await expect(button).toHaveAttribute("aria-expanded", "true");
}

const section = (page: Page, name: string) =>
  page.getByRole("region", { name });

/** The entry's reorder menu: one move. */
async function move(scope: Locator, page: Page, action: string) {
  await scope
    .getByRole("button", { name: /Reorder$/ })
    .first()
    .click();
  await page.getByRole("menuitem", { name: action }).click();
  // Faded away, so that the next menu is the only one.
  await expect(page.getByRole("menu")).toHaveCount(0);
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
  // One and Two are flagged; One is removed below, its flag with it. Each
  // added card opened and closed the one before.
  await expect
    .poll(() => openStates(cards(page, "Experience")))
    .toEqual(["false", "false", "true"]);
  for (const flagged of ["Synthetic Role One", "Synthetic Role Two"]) {
    await expand(entry(page, flagged));
    await entry(page, flagged).getByLabel("NDA-sensitive content").check();
  }

  const skills = section(page, "Skills");
  await skills.getByRole("button", { name: "Add Skills group" }).click();
  await page.keyboard.insertText("Synthetic Languages");
  const group = entry(page, "Synthetic Languages");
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
  await move(entry(page, "Synthetic Role Three"), page, "Move to start");
  await expect(page.locator(":focus")).toHaveAccessibleName(
    /^Experience 1 \(Synthetic Role Three\), 1 of 3\. Reorder$/,
  );
  await entry(page, "Synthetic Role One")
    .getByRole("button", { name: /^Remove Experience/ })
    .click();
  await move(entry(page, "Synthetic Practices"), page, "Move to start");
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
  // Every card loads collapsed.
  await expect(toggle(cards(page, "Experience"))).toHaveText([
    "Synthetic Role Three",
    "Synthetic Role Two",
  ]);
  await expect
    .poll(() => openStates(cards(page, "Experience")))
    .toEqual(["false", "false"]);
  await expand(entry(page, "Synthetic Role Two"));
  await expect(
    entry(page, "Synthetic Role Two").getByLabel("NDA-sensitive content"),
  ).toBeChecked();
  await expand(entry(page, "Synthetic Role Three"));
  await expect(
    entry(page, "Synthetic Role Three").getByLabel("NDA-sensitive content"),
  ).not.toBeChecked();
  await expect(toggle(cards(page, "Skills"))).toHaveText([
    "Synthetic Practices",
    "Synthetic Languages",
  ]);
  const languages = entry(page, "Synthetic Languages");
  await expand(languages);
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
  const one = entry(page, "Untitled role");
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
  const summary = entry(page, "Synthetic Rich Role").getByLabel("Summary EN", {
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

test("an NDA-sensitive entry: Publish asks for the checklist, an incomplete one changes nothing; Discard returns to the live version", async ({
  page,
  request,
}) => {
  await openEditor(page);
  await section(page, "Experience")
    .getByRole("button", { name: "Add Experience entry" })
    .click();
  await page.keyboard.insertText("Synthetic NDA Role");
  const one = entry(page, "Synthetic NDA Role");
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
  // The new entry is in English only (story 18.2).
  const confirm = review.getByRole("button", { name: CONFIRM_FALLBACK });
  await expect(confirm).toHaveAttribute("aria-disabled", "true");
  await confirm.click({ force: true });
  // Story 16.1: the whole Profile needs it, and nothing was sent.
  await expect(
    review.getByRole("group", { name: "NDA-safe Publishing Checklist" }),
  ).toContainText("Confirm all 8 items – 8 left");
  await expect(review.getByRole("checkbox").first()).toBeFocused();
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

test("an image in an Experience summary: kept by Save, shown on the Profile page view, published (stories 15.1 and 15.2)", async ({
  page,
}) => {
  await openEditor(page);
  await section(page, "Experience")
    .getByRole("button", { name: "Add Experience entry" })
    .click();
  await page.keyboard.insertText("Synthetic Image Role");
  const one = entry(page, "Synthetic Image Role");
  await chooseMonth(page, "Start date", 2021, 4, one);
  await one
    .getByRole("group", { name: "Employer disclosure" })
    .getByLabel("Named")
    .check();
  await one.getByLabel("Employer name").fill("Synthetic Works");
  await one.getByLabel("Summary EN", { exact: true }).click();
  await page.keyboard.type("Synthetic summary.");
  await one.getByRole("button", { name: "Image", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add an image" });
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose a file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "Experience.png",
    mimeType: "image/png",
    buffer: pngFile(640, 320, 200),
  });
  await dialog.getByLabel(/^Alt text/).fill("Synthetic team");
  await dialog.getByRole("button", { name: "Add image" }).click();
  await save(page);

  await page.goto("/profile/preview/?locale=en&view=profile");
  const shown = previewView(page).getByRole("img", { name: "Synthetic team" });
  await shown.scrollIntoViewIfNeeded();
  await expect
    .poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  await openEditor(page);
  await actions(page)
    .getByRole("button", { name: /^Publish( changes)?$/ })
    .click();
  const review = page.getByRole("dialog", { name: /^Publish changes: / });
  await review.getByRole("button", { name: CONFIRM_FALLBACK }).click();
  await expect(review).toBeHidden();
  await expect(stateBlock(page)).not.toContainText("Pending Changes");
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
    view
      .getByRole("banner")
      .getByRole("link", { name: SEEDED.locales.en.name })
      .locator("[lang='en']", { hasText: SEEDED.locales.en.name }),
  ).toBeVisible();
});

// ---------------------------------------------- refinement 2026-12-20

const IDS = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
] as const;

/** Synthetic sections, saved as Pending Changes (nothing published). */
async function seedSections(
  request: APIRequestContext,
  extra: {
    readonly experience?: readonly object[];
    readonly skills?: readonly object[];
    readonly education?: readonly object[];
  } = {},
): Promise<void> {
  const ym = (year: number, month: number) => ({ year, month });
  const experience = [
    {
      id: IDS[0],
      roleTitle: { en: "Synthetic Staff Engineer", uk: "Синтетичний інженер" },
      period: { start: ym(2023, 3) },
      employerDisclosure: "named",
      employerName: "Synthetic Works",
      summary: { en: doc("Synthetic one.") },
    },
    {
      id: IDS[1],
      roleTitle: { en: "Synthetic Frontend Lead" },
      period: { start: ym(2020, 1), end: ym(2023, 2) },
      employerDisclosure: "anonymized",
      employerName: "Hidden Synthetic Bank",
      employerDescriptor: { en: "A synthetic fintech company" },
      summary: { en: doc("Synthetic two.") },
    },
    {
      id: IDS[2],
      roleTitle: { en: "Synthetic Engineer" },
      period: { start: ym(2017, 6), end: ym(2019, 12) },
      employerDisclosure: "named",
      employerName: "Synthetic Labs",
      summary: { en: doc("Synthetic three.") },
    },
    ...(extra.experience ?? []),
  ];
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: {
      body: {
        ...SEEDED_BODY,
        experience,
        skills: [
          {
            name: { en: "Synthetic Languages" },
            skills: [{ en: "TypeScript", uk: "TypeScript" }, { en: "SQL" }],
          },
          { name: { en: "Synthetic Practices" }, skills: [{ en: "Testing" }] },
          ...(extra.skills ?? []),
        ],
        education: [
          {
            institution: { en: "Synthetic University" },
            qualification: { en: "MSc Synthetic Science" },
            period: { start: ym(2014, 9), end: ym(2016, 6) },
          },
          {
            institution: { en: "Synthetic College" },
            qualification: { en: "BSc Synthetic Engineering" },
          },
          ...(extra.education ?? []),
        ],
      },
      // The third entry is NDA-sensitive: Save accepts it, Publish would not.
      governance: {
        experience: Object.fromEntries(
          experience.map((each) => [
            (each as { id: string }).id,
            { ndaSensitive: (each as { id: string }).id === IDS[2] },
          ]),
        ),
      },
    },
  });
  expect(saved.ok()).toBe(true);
}

/**
 * Drags with the mouse from `handle` to `target`: its lower part, or (`top`)
 * just inside its top edge.
 */
async function dragTo(
  page: Page,
  handle: Locator,
  target: Locator,
  at: "lower" | "top" = "lower",
) {
  await handle.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step += 1) {
    const end = at === "top" ? to.y + 24 : to.y + to.height * 0.75;
    await page.mouse.move(x, y + ((end - y) * step) / 10);
  }
  await page.mouse.up();
  // dnd kit swallows the click a drop would cause, for 50ms.
  await page.waitForTimeout(100);
}

const HANDLE = '[title="Drag to reorder"]';

test("cards: collapsed on load with summaries; one open per section, independently; collapsing keeps values and the Locale shown; a new entry opens", async ({
  page,
  request,
}) => {
  await seedSections(request);
  await openEditor(page);
  const experience = cards(page, "Experience");
  const education = cards(page, "Education");
  await expect
    .poll(() => openStates(experience))
    .toEqual(["false", "false", "false"]);
  await expect(experience.locator('p[id$="-summary"]')).toHaveText([
    "Synthetic Works · Mar 2023 – Ongoing",
    "A synthetic fintech company · Jan 2020 – Feb 2023",
    "Synthetic Labs · Jun 2017 – Dec 2019",
  ]);
  await expect(cards(page, "Skills").locator('p[id$="-summary"]')).toHaveText([
    "2 skills",
    "1 skill",
  ]);
  await expect(education.locator('p[id$="-summary"]')).toHaveText([
    "MSc Synthetic Science · Sept 2014 – Jun 2016",
    "BSc Synthetic Engineering · No dates",
  ]);
  // Collapsed fields are not shown.
  await expect(experience.first().getByLabel("Role title EN")).toBeHidden();
  await expectNoBlockingViolations(page);

  // One open card per section; sections are independent.
  await expand(experience.nth(1));
  await expand(education.nth(0));
  await expect
    .poll(() => openStates(experience))
    .toEqual(["false", "true", "false"]);
  await expand(experience.nth(0));
  await expect
    .poll(() => openStates(experience))
    .toEqual(["true", "false", "false"]);
  await expect(toggle(education.nth(0))).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  // The open card's toggle closes it: every card can be closed.
  await toggle(experience.nth(0)).click();
  await expect
    .poll(() => openStates(experience))
    .toEqual(["false", "false", "false"]);

  // Unsaved values, rich text and the Locale shown survive collapsing.
  const first = experience.nth(0);
  await expand(first);
  await first.getByLabel("Role title EN").fill("Synthetic Staff Engineer II");
  await first
    .getByRole("group", { name: "Summary language" })
    .getByRole("button", { name: /^УКР/ })
    .click();
  await first.getByLabel("Summary УКР", { exact: true }).click();
  await page.keyboard.type("Синтетичний підсумок.");
  await toggle(first).click();
  await expect(toggle(first)).toHaveText("Synthetic Staff Engineer II");
  await expand(first);
  await expect(first.getByLabel("Role title EN")).toHaveValue(
    "Synthetic Staff Engineer II",
  );
  await expect(first.getByLabel("Summary УКР", { exact: true })).toHaveText(
    "Синтетичний підсумок.",
  );
  await expect(
    first
      .getByRole("group", { name: "Summary language" })
      .getByRole("button", { name: /^УКР/ }),
  ).toHaveAttribute("aria-pressed", "true");

  // A new entry opens, closing the open one, with its role title focused.
  await section(page, "Experience")
    .getByRole("button", { name: "Add Experience entry" })
    .click();
  await expect(page.locator(":focus")).toHaveAccessibleName("Role title EN");
  await expect
    .poll(() => openStates(experience))
    .toEqual(["false", "false", "false", "true"]);
  await expect(toggle(experience.nth(3))).toHaveText("Untitled role");
});

test("drag and drop: only from the handle, by mouse and by touch; a skill moves within its group; values, the NDA flag and the open card move with the entry", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  await seedSections(request);
  await openEditor(page);
  const experience = cards(page, "Experience");
  const titles = () => toggle(experience).allTextContents();
  await expand(experience.nth(0));
  await experience.nth(0).getByLabel("Role title EN").fill("Synthetic Moved");

  // Pressing anywhere but the handle drags nothing.
  const title = toggle(experience.nth(1));
  const box = (await title.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 200, { steps: 8 });
  await page.mouse.up();
  expect(await titles()).toEqual([
    "Synthetic Moved",
    "Synthetic Frontend Lead",
    "Synthetic Engineer",
  ]);

  // The second card above the open, edited first one, which moves down
  // and stays open with its edit.
  await dragTo(
    page,
    experience.nth(1).locator(HANDLE),
    experience.nth(0),
    "top",
  );
  expect(await titles()).toEqual([
    "Synthetic Frontend Lead",
    "Synthetic Moved",
    "Synthetic Engineer",
  ]);
  await expect(toggle(experience.nth(1))).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(experience.nth(1).getByLabel("Role title EN")).toHaveValue(
    "Synthetic Moved",
  );
  // The flagged entry to the start: its flag goes with it.
  await toggle(experience.nth(1)).click();
  await dragTo(
    page,
    experience.nth(2).locator(HANDLE),
    experience.nth(0),
    "top",
  );
  expect(await titles()).toEqual([
    "Synthetic Engineer",
    "Synthetic Frontend Lead",
    "Synthetic Moved",
  ]);

  // A skill within its group; the groups keep their order.
  const skills = cards(page, "Skills");
  await expand(skills.nth(0));
  const rows = skills.nth(0).getByRole("listitem");
  await dragTo(page, rows.nth(1).locator(HANDLE), rows.nth(0));
  await expect(skills.nth(0).getByLabel("Skill 1, English")).toHaveValue("SQL");
  await expect(skills.nth(0).getByLabel("Skill 2, English")).toHaveValue(
    "TypeScript",
  );
  await expect(toggle(skills)).toHaveText([
    "Synthetic Languages",
    "Synthetic Practices",
  ]);

  // Touch: a drag from the handle (Chromium's touch events).
  const cdp = await page.context().newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd",
    x: number,
    y: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  const education = cards(page, "Education");
  await education.nth(1).locator(HANDLE).scrollIntoViewIfNeeded();
  const from = (await education.nth(1).locator(HANDLE).boundingBox())!;
  const to = (await education.nth(0).boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await touch("touchStart", x, y);
  for (let step = 1; step <= 10; step += 1) {
    await touch("touchMove", x, y + ((to.y + to.height / 4 - y) * step) / 10);
  }
  await touch("touchEnd", x, to.y);
  await page.waitForTimeout(100);
  await expect(toggle(education)).toHaveText([
    "Synthetic College",
    "Synthetic University",
  ]);

  await save(page);
  const after = await stored(request);
  expect(after.body.experience!.map((each) => each.id)).toEqual([
    IDS[2],
    IDS[1],
    IDS[0],
  ]);
  expect(after.governance.experience).toEqual({
    [IDS[2]]: { ndaSensitive: true },
    [IDS[1]]: { ndaSensitive: false },
    [IDS[0]]: { ndaSensitive: false },
  });
  expect(after.body.skills![0]!.skills.map((each) => each.en)).toEqual([
    "SQL",
    "TypeScript",
  ]);
  expect(after.body.education!.map((each) => each.institution?.en)).toEqual([
    "Synthetic College",
    "Synthetic University",
  ]); // No CSP violation or console error from the drag preview.
  await watch.expectClean();
});

test("validation: errors follow the edits after a Publish attempt; collapsed cards show their counts; a summary link opens the card; reorder and remove keep the counts right", async ({
  page,
  request,
}) => {
  const UNTITLED = "44444444-4444-4444-8444-444444444444";
  await seedSections(request, {
    experience: [{ id: UNTITLED, period: { start: { year: 2015, month: 1 } } }],
    education: [{ institution: { en: "Synthetic Night School" } }],
  });
  await openEditor(page);
  await actions(page)
    .getByRole("button", { name: /^Publish( changes)?$/ })
    .click();
  const summary = page.getByRole("group", { name: /before publishing/ });
  await expect(summary).toBeFocused();
  await expect(summary.getByRole("heading")).toHaveText(
    "Fix 4 fields before publishing",
  );
  // The fourth card: a card added below is untitled too.
  const untitled = cards(page, "Experience").nth(3);
  const school = entry(page, "Synthetic Night School");
  // Collapsed, each card says how many of its fields need fixing.
  await expect(toggle(untitled)).toHaveAttribute("aria-expanded", "false");
  await expect(untitled.getByText("3 fields to fix")).toBeVisible();
  await expect(school.getByText("1 field to fix")).toBeVisible();
  await expect(toggle(untitled)).toHaveAccessibleDescription(/3 fields to fix/);
  await expect(
    entry(page, "Synthetic Engineer").getByText(/to fix/),
  ).toHaveCount(0);
  // A card added after the attempt shows nothing yet.
  await section(page, "Experience")
    .getByRole("button", { name: "Add Experience entry" })
    .click();
  const added = cards(page, "Experience").nth(4);
  await expect(added.getByText(/to fix/)).toHaveCount(0);
  await expect(added.getByLabel("Role title EN")).not.toHaveAttribute(
    "aria-invalid",
  );

  // A summary link opens its card (closing the open one) and focuses it.
  await summary
    .getByRole("link", { name: /^Experience 4: Role title, English/ })
    .click();
  await expect(toggle(untitled)).toHaveAttribute("aria-expanded", "true");
  await expect(toggle(added)).toHaveAttribute("aria-expanded", "false");
  const roleTitle = untitled.getByLabel("Role title EN");
  await expect(roleTitle).toBeFocused();
  await expect(roleTitle).toHaveAttribute("aria-invalid", "true");

  // Fixed: gone from the field, the summary and the card's count at once.
  await page.keyboard.insertText("Synthetic Fixed Role");
  const fixed = entry(page, "Synthetic Fixed Role");
  await expect(roleTitle).not.toHaveAttribute("aria-invalid");
  await expect(fixed.getByText("Required in English to publish.")).toHaveCount(
    1,
  );
  await expect(summary.getByRole("heading")).toHaveText(
    "Fix 3 fields before publishing",
  );
  await expect(fixed.getByText("2 fields to fix")).toBeVisible();

  // Reordered, the errors stay on their entry; removed, they go with it.
  await move(fixed, page, "Move to start");
  await expect(
    cards(page, "Experience").nth(0).getByText("2 fields to fix"),
  ).toBeVisible();
  await school.getByRole("button", { name: /^Remove Education/ }).click();
  await expect(summary.getByRole("heading")).toHaveText(
    "Fix 2 fields before publishing",
  );

  // An edit's new error appears at once (refinement 2026-12-21): Named
  // fixes the disclosure and makes the employer name required.
  await fixed
    .getByRole("group", { name: "Employer disclosure" })
    .getByLabel("Named")
    .check();
  const employer = fixed.getByLabel("Employer name");
  await expect(employer).toHaveAttribute("aria-invalid", "true");
  await expect(
    fixed.getByText(
      "Enter the employer's name to publish, or choose Anonymized.",
    ),
  ).toBeVisible();
  await expect(
    summary.getByRole("link", { name: /Employer name: Enter the employer/ }),
  ).toBeVisible();
  await expect(summary.getByRole("heading")).toHaveText(
    "Fix 2 fields before publishing",
  );
  await expect(fixed.getByText("2 fields to fix")).toBeVisible();
  // The untouched new card is still not checked.
  await expect(added.getByText(/to fix/)).toHaveCount(0);
  await employer.fill("Synthetic Employer");
  await expect(employer).not.toHaveAttribute("aria-invalid");
  await expect(fixed.getByText("1 field to fix")).toBeVisible();

  // The rest fixed: the summary and every error state disappear.
  await fixed.getByLabel("Summary EN", { exact: true }).click();
  await page.keyboard.type("Synthetic summary.");
  await expect(summary).toHaveCount(0);
  await expect(page.getByText(/fields? to fix/)).toHaveCount(0);
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
});

test("validation: a Save error in a collapsed card's hidden Locale opens the card and that Locale; it clears as soon as the value is valid", async ({
  page,
  request,
}) => {
  await seedSections(request);
  await openEditor(page);
  const card = entry(page, "Synthetic Frontend Lead");
  await expand(card);
  await card
    .getByRole("group", { name: "Role title language" })
    .getByRole("button", { name: /^УКР/ })
    .click();
  await card.getByLabel("Role title УКР").fill("Р".repeat(121));
  // Collapsed, showing English: Save finds the one error and goes to it.
  await card
    .getByRole("group", { name: "Role title language" })
    .getByRole("button", { name: /^EN/ })
    .click();
  await toggle(card).click();
  await actions(page).getByRole("button", { name: "Save" }).click();
  const input = card.getByLabel("Role title УКР");
  await expect(toggle(card)).toHaveAttribute("aria-expanded", "true");
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(card.getByText("1 field to fix")).toBeVisible();
  // Still too long: still shown; then valid: cleared, before any Save.
  await input.fill("Р".repeat(125));
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await input.fill("Синтетичний лід");
  await expect(input).not.toHaveAttribute("aria-invalid");
  await expect(card.getByText(/to fix/)).toHaveCount(0);
  await expect(actions(page).getByText("Unsaved changes")).toBeVisible();
});

test("a skill row keeps its labels, inputs and actions aligned whatever feedback sits under a name", async ({
  page,
  request,
}) => {
  await seedSections(request, {
    skills: [
      {
        name: { en: "Synthetic Alignment" },
        skills: [
          { en: "Neither", uk: "Жодного" },
          { en: "Missing" },
          { en: "Both", uk: "Обидва" },
          { en: "Both" },
        ],
      },
    ],
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openEditor(page);
  const group = entry(page, "Synthetic Alignment");
  await expand(group);
  // Row 3: an error under English; row 4: an error and "Ukrainian missing".
  await group.getByLabel("Skill 3, English").fill("E".repeat(61));
  await group.getByLabel("Skill 4, English").fill("F".repeat(61));
  await actions(page).getByRole("button", { name: "Save" }).click();
  await expect(group.getByText("2 fields to fix")).toBeVisible();

  const rows = await group.getByRole("listitem").evaluateAll((items) =>
    items.map((item) => {
      const top = (el: Element) => el.getBoundingClientRect().top;
      const middle = (el: Element) => {
        const box = el.getBoundingClientRect();
        return box.top + box.height / 2;
      };
      const labels = [...item.querySelectorAll("label")];
      const inputs = [...item.querySelectorAll("input")];
      const handle = item.querySelector('[title="Drag to reorder"]')!;
      const buttons = [...item.querySelectorAll("button")];
      const lastInput = inputs[1]!.closest("div")!.getBoundingClientRect();
      return {
        labels: labels.map(top),
        inputs: inputs.map(top),
        inputMiddle: middle(inputs[0]!),
        controls: [handle, ...buttons].map(middle),
        feedback: item.querySelectorAll("p").length,
        spaceBelowInputs:
          item.getBoundingClientRect().bottom -
          Math.max(lastInput.bottom, inputs[0]!.getBoundingClientRect().bottom),
      };
    }),
  );
  expect(rows.map((row) => row.feedback)).toEqual([0, 1, 1, 2]);
  for (const row of rows) {
    expect(Math.abs(row.labels[0]! - row.labels[1]!)).toBeLessThan(1);
    expect(Math.abs(row.inputs[0]! - row.inputs[1]!)).toBeLessThan(1);
    for (const control of row.controls) {
      expect(Math.abs(control - row.inputMiddle)).toBeLessThan(1.5);
    }
  }
  // No space is kept for feedback that is not there.
  expect(rows[0]!.spaceBelowInputs).toBeLessThan(1);

  // Mobile: the names stack, the handle and actions below them.
  await page.setViewportSize({ width: 390, height: 844 });
  // Both read in one evaluate: the page may scroll after the resize, and two
  // separate reads would compare positions from before and after it.
  const { english, ukrainian } = await group.evaluate((element) => {
    const box = (name: string) => {
      const input = [...element.querySelectorAll("input")].find((candidate) =>
        [...(candidate.labels ?? [])].some(
          (label) => label.textContent === name,
        ),
      );
      const { x, y, height } = input!.getBoundingClientRect();
      return { x, y, height };
    };
    return {
      english: box("Skill 1, English"),
      ukrainian: box("Skill 1, Ukrainian"),
    };
  });
  expect(ukrainian.y).toBeGreaterThan(english.y + english.height);
  expect(Math.abs(ukrainian.x - english.x)).toBeLessThan(1);
});

// ---------------------------------------------- refinement 2026-12-21

test("the action bar at 320, 360, 390 and desktop: one-line labels, two rows on a phone, Show message above", async ({
  page,
  request,
}) => {
  await seedSections(request);
  await openEditor(page);
  const widths = [320, 360, 390, 1280];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await expectActionBarLayout(page);
  }
  await field(page, "Name EN").fill("Synthetic Owner Name");
  await field(page, "Email").fill("not an address");
  await actions(page).getByRole("button", { name: "Save" }).click();
  await expect(
    actions(page).getByRole("button", { name: "Show message" }),
  ).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await expectActionBarLayout(page);
    // The form above stays reachable: the bar is within its budget.
    await expect
      .poll(async () => (await actions(page).boundingBox())?.height ?? 999)
      .toBeLessThanOrEqual(800 * 0.25);
  }
});

test("card headers on narrow screens: actions on their own row, right-aligned, 10px under a long title and wrapped summary with the error count; desktop on one row", async ({
  page,
  request,
}) => {
  const LONG = "55555555-5555-4555-8555-555555555555";
  await seedSections(request, {
    experience: [
      {
        id: LONG,
        roleTitle: {
          en: "Synthetic Principal Staff Engineer for Accessible Platform Architecture",
        },
        employerDisclosure: "anonymized",
        employerDescriptor: {
          en: "A synthetic multinational financial technology company",
        },
      },
    ],
  });
  await openEditor(page);
  await actions(page)
    .getByRole("button", { name: /^Publish( changes)?$/ })
    .click();
  await expect(
    page.getByRole("group", { name: /before publishing/ }),
  ).toBeVisible();
  const long = cards(page, "Experience").nth(3);
  await expect(long.getByText(/fields? to fix/)).toBeVisible();

  const measure = (card: Locator) =>
    card.evaluate((li) => {
      const toggle = li.querySelector("h3 button")!.getBoundingClientRect();
      const summary = li
        .querySelector('p[id$="-summary"]')!
        .getBoundingClientRect();
      const remove = [...li.querySelectorAll("button")]
        .find((button) => button.textContent === "Remove")!
        .getBoundingClientRect();
      const reorder = [...li.querySelectorAll("button")]
        .find((button) => button.textContent === "Reorder")!
        .getBoundingClientRect();
      const padding = parseFloat(
        getComputedStyle(li.querySelector('[class*="head"]')!).paddingRight,
      );
      return {
        summaryLines: Math.round(summary.height / 20),
        // To the controls row (the error count may wrap above the buttons).
        gap:
          li.querySelector('[class*="controls"]')!.getBoundingClientRect().top -
          summary.bottom,
        rightGap:
          li.querySelector('[class*="head"]')!.getBoundingClientRect().right -
          padding -
          remove.right,
        sameRow: Math.abs(reorder.top - toggle.top) < 1,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const card of [long, cards(page, "Experience").nth(0)]) {
      for (const open of [false, true]) {
        if (open) await expand(card);
        else if ((await toggle(card).getAttribute("aria-expanded")) === "true")
          await toggle(card).click();
        const layout = await measure(card);
        expect(layout.overflow, `${width}`).toBe(false);
        expect(layout.sameRow).toBe(false);
        expect(
          Math.abs(layout.rightGap),
          `${width}: right-aligned`,
        ).toBeLessThan(1);
        expect(layout.gap).toBeGreaterThanOrEqual(9.5);
        expect(layout.gap).toBeLessThan(11);
      }
    }
    expect((await measure(long)).summaryLines).toBeGreaterThan(1);
  }
  // Desktop keeps one row: the actions beside the title.
  await page.setViewportSize({ width: 1280, height: 800 });
  expect((await measure(cards(page, "Experience").nth(0))).sameRow).toBe(true);
  expect((await measure(long)).sameRow).toBe(true);
});

// ------------------------------------------------------------ story 14.3

const featured = (page: Page) =>
  page.getByRole("region", { name: "Featured projects", exact: true });
const featuredRows = (page: Page) => featured(page).getByRole("listitem");
const addProject = (page: Page) =>
  featured(page).getByRole("button", { name: "Add project" });

const FEATURED_TITLES = SITE_EXPORT.featured.map(
  (slug) =>
    SITE_EXPORT.projects.find((project) => project.slug === slug)!.locales.en
      .title,
);

/** The rows' titles, in order. */
const chosen = (page: Page) =>
  featuredRows(page).getByRole("group").locator("p:first-child");

async function storedFeatured(request: APIRequestContext) {
  const item = (await (await request.get(PROFILE_API)).json()) as {
    body: { featuredProjects?: string[] };
  };
  return item.body.featuredProjects;
}

async function saveFeatured(
  request: APIRequestContext,
  featuredProjects: readonly string[],
) {
  const saved = await request.put(PROFILE_API, {
    headers: { "if-match": await profileEtag(request) },
    data: { body: { ...SEEDED_BODY, featuredProjects }, governance: {} },
  });
  expect(saved.ok()).toBe(true);
}

test("Featured projects: added from the menu, moved by keyboard and by drag, removed, saved, previewed and published", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const [first, second, third] = await liveFeaturedIds(request);
  const [caseStudy, bilingual, tracer] = FEATURED_TITLES as [
    string,
    string,
    string,
  ];
  await openEditor(page);
  await expect(featured(page)).toContainText("No featured projects.");

  // By keyboard: the menu offers the published Projects not chosen yet, and
  // focus comes back to [Add project].
  for (const title of [tracer, caseStudy, bilingual]) {
    await addProject(page).focus();
    await page.keyboard.press("Enter");
    const item = featured(page).getByRole("menuitem", {
      name: title,
      exact: true,
    });
    await item.focus();
    await page.keyboard.press("Enter");
    await expect(featured(page).getByRole("menu")).toHaveCount(0);
    await expect(addProject(page)).toBeFocused();
  }
  await expect(chosen(page)).toHaveText([tracer, caseStudy, bilingual]);
  await expect(featuredRows(page).first()).toContainText("Published");

  // Full: visibly unavailable, with its reason, and it opens nothing.
  await expect(addProject(page)).toHaveAttribute("aria-disabled", "true");
  await expect(addProject(page)).toHaveAccessibleDescription(
    "The Homepage features at most 3 projects. Remove one to add another.",
  );
  await addProject(page).click({ force: true });
  await expect(featured(page).getByRole("menu")).toHaveCount(0);

  // The reorder menu, by keyboard: focus stays on the moved row's button,
  // whose name gives its new place.
  const move = async (title: string, item: string, place: number) => {
    await featured(page)
      .getByRole("button", { name: new RegExp(`^${title}, .*Reorder$`) })
      .focus();
    await page.keyboard.press("Enter");
    await featured(page).getByRole("menuitem", { name: item }).focus();
    await page.keyboard.press("Enter");
    await expect(
      featured(page).getByRole("button", {
        name: `${title}, ${place} of 3. Reorder`,
        exact: true,
      }),
    ).toBeFocused();
  };
  await move(tracer, "Move later", 2);
  await move(tracer, "Move to end", 3);
  await move(tracer, "Move earlier", 2);
  await move(tracer, "Move to start", 1);
  await expect(chosen(page)).toHaveText([tracer, caseStudy, bilingual]);

  // By dragging the handle: the first row under the last.
  await dragTo(
    page,
    featuredRows(page).nth(0).locator(HANDLE),
    featuredRows(page).nth(2),
  );
  await expect(chosen(page)).toHaveText([caseStudy, bilingual, tracer]);
  await expectNoBlockingViolations(page);

  await save(page);
  expect(await storedFeatured(request)).toEqual([first, second, third]);
  await page.reload();
  await expect(chosen(page)).toHaveText([caseStudy, bilingual, tracer]);

  // Preview: the platforms in that order, each leading to its live page.
  await actions(page).getByRole("link", { name: "Preview" }).click();
  const platforms = previewView(page)
    .getByRole("main")
    .getByRole("region", { name: "Featured work" });
  // Each title links to its live page, in a new tab as the action does.
  const titles = platforms.getByRole("heading", { level: 3 }).getByRole("link");
  await expect(titles).toHaveText(
    [caseStudy, bilingual, tracer].map((title) => `${title} ${UI.en.newTab}`),
  );
  for (const [index, slug] of SITE_EXPORT.featured.entries()) {
    await expect(titles.nth(index)).toHaveAttribute(
      "href",
      `${PUBLIC_SITE_URL}/en/work/${slug}/`,
    );
    await expect(titles.nth(index)).toHaveAttribute("target", "_blank");
  }
  const cta = platforms.getByRole("link", { name: /^Read case study/ });
  await expect(cta).toHaveAttribute(
    "href",
    `${PUBLIC_SITE_URL}/en/work/fixture-case-study/`,
  );
  await expect(cta).toHaveAttribute("target", "_blank");
  await previewBar(page).getByRole("link", { name: "Back to editor" }).click();

  // A removal focuses the neighbour, the last one [Add project].
  const remove = (title: string) =>
    featured(page).getByRole("button", {
      name: `Remove ${title}`,
      exact: true,
    });
  await remove(bilingual).click();
  await expect(
    featured(page).getByRole("group", { name: tracer, exact: true }),
  ).toBeFocused();
  await expect(chosen(page)).toHaveText([caseStudy, tracer]);

  await actions(page)
    .getByRole("button", { name: /^Publish( changes)?$/ })
    .click();
  await page
    .getByRole("dialog", { name: "Save before publishing?" })
    .getByRole("button", { name: "Save and review publish" })
    .click();
  const review = page.getByRole("dialog", { name: /^Publish changes: / });
  await review.getByRole("button", { name: "Publish changes" }).click();
  await expect(review).toBeHidden();
  await expect(stateBlock(page)).not.toContainText("Pending Changes");
  expect(await storedFeatured(request)).toEqual([first, third]);

  await remove(caseStudy).click();
  await remove(tracer).click();
  await expect(addProject(page)).toBeFocused();
  await save(page);
  // None is an absent key, never an empty list.
  expect(await storedFeatured(request)).toBeUndefined();
  await watch.expectClean();
});

test("a featured project that is not published: the row says so, Preview is refused with its reason, Publish names the row and changes nothing", async ({
  page,
  request,
}) => {
  const [live] = await liveFeaturedIds(request);
  const created = await request.post(`${CMS_EDITOR_URL}/__test/api/projects`, {
    data: {
      body: { title: { en: "Synthetic Unfinished Project" } },
      governance: {},
    },
  });
  const { id: draft } = (await created.json()) as { id: string };
  await saveFeatured(request, [live!, draft]);

  await openEditor(page);
  const row = featuredRows(page).nth(1);
  await expect(row).toContainText("Synthetic Unfinished Project");
  await expect(row).toContainText("Draft");
  await expect(row).toContainText("Publish this project or remove it.");
  // The warning; below, the refused Publish's error.
  await expectNoBlockingViolations(page);

  await actions(page).getByRole("link", { name: "Preview" }).click();
  await expect(previewBar(page)).toContainText(FAILED_STATUS);
  await expect(
    page.getByRole("heading", { name: /a featured project is not published/ }),
  ).toBeFocused();
  await previewBar(page).getByRole("link", { name: "Back to editor" }).click();

  await actions(page).getByRole("button", { name: "Publish changes" }).click();
  await page
    .getByRole("dialog", { name: /^Publish changes: / })
    .getByRole("button", { name: "Publish changes" })
    .click();
  const summary = page.getByRole("group", {
    name: "Fix 1 field before publishing",
  });
  await expect(summary).toBeFocused();
  await summary
    .getByRole("link", {
      name: "Featured project 2: Publish this project or remove it.",
    })
    .click();
  await expect(
    row.getByRole("group", { name: "Synthetic Unfinished Project" }),
  ).toBeFocused();
  await expect(stateBlock(page)).toContainText("Pending Changes");
  await expectNoBlockingViolations(page);

  // The error goes with its row.
  await row.getByRole("button", { name: /^Remove / }).click();
  await expect(summary).toBeHidden();
  await expect(chosen(page)).toHaveText([FEATURED_TITLES[0]!]);
});

test("the Project list fails: Save still works, the selection is kept, and Try again brings the titles back", async ({
  page,
  request,
}) => {
  const ids = (await liveFeaturedIds(request)).slice(0, 2);
  await saveFeatured(request, ids);
  await page.route("**/api/projects", (route) => route.abort());
  await openEditor(page);
  await expect(featured(page).getByRole("alert")).toHaveText(
    "Could not load projects. Your selection is kept.",
  );
  await expect(chosen(page)).toHaveText([
    "Featured project 1",
    "Featured project 2",
  ]);
  await expect(addProject(page)).toHaveAttribute("aria-disabled", "true");
  await expectNoBlockingViolations(page);
  await field(page, "Name EN").fill("Synthetic Kept Selection");
  await save(page);
  expect(await storedFeatured(request)).toEqual(ids);

  // By keyboard: [Try again] leaves with the failure, so focus goes to
  // [Add project] and stays there, after a second failure and a success.
  const retry = featured(page).getByRole("button", { name: "Try again" });
  const failedAgain = page.waitForEvent("requestfailed", (each) =>
    each.url().endsWith("/api/projects"),
  );
  await retry.focus();
  await page.keyboard.press("Enter");
  await failedAgain;
  await expect(featured(page).getByRole("alert")).toBeVisible();
  await expect(addProject(page)).toBeFocused();

  await page.unroute("**/api/projects");
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(chosen(page)).toHaveText(FEATURED_TITLES.slice(0, 2));
  await expect(featured(page).getByRole("alert")).toHaveCount(0);
  await expect(addProject(page)).toBeFocused();

  // At the narrow floor nothing is lost (a text input scrolls its own text).
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    (await reflowProblems(page)).filter((each) => !each.startsWith("input")),
  ).toEqual([]);
});

test("the translation status: a link opens a collapsed card at its Ukrainian input, by keyboard and by touch; a whole Profile without Ukrainian is named in full at 360px", async ({
  page,
  request,
  browser,
}, testInfo) => {
  const copy = fixtureWorkingCopy();
  const [group] = copy.body.skills;
  const [named, hidden] = copy.body.experience;
  const english = <T extends { en: unknown }>({ en }: T) => ({ en });
  const put = async (body: unknown) => {
    const saved = await request.put(PROFILE_API, {
      headers: { "if-match": await profileEtag(request) },
      data: { ...copy, body },
    });
    expect(saved.ok()).toBe(true);
  };
  await put({
    ...copy.body,
    experience: [
      { ...named!, summary: english(named!.summary) },
      // An English title that names the Anonymized employer.
      { ...hidden!, roleTitle: { en: `At ${ANONYMIZED_SOURCE}` } },
      ...copy.body.experience.slice(2),
    ],
    skills: [
      {
        ...group!,
        skills: [...group!.skills.slice(0, 1), { en: "Synthetic skill" }],
      },
      ...copy.body.skills.slice(1),
    ],
  });
  const names = [
    `Experience 1 (${named!.roleTitle.en}): Summary`,
    "Experience 2: Role title",
    `Skills group 1 (${group!.name.en}): Skill 2`,
  ];

  await openEditor(page);
  await expect(translationStatus(page)).toHaveText(
    "Ukrainian translation · Pending Changes: 3 fields missing",
  );
  const links = await openGaps(page);
  await expect(links).toHaveText(names);
  await expectNoBlockingViolations(page);
  const summaryUk = entry(page, named!.roleTitle.en).getByLabel("Summary УКР", {
    exact: true,
  });
  await expect(summaryUk).toBeHidden();
  await links.first().focus();
  await page.keyboard.press("Enter");
  await expectFocusedInTheClear(summaryUk);

  const context = await browser.newContext({
    storageState: EDITOR_STATE,
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    isMobile: true,
    baseURL: CMS_EDITOR_URL,
  });
  const phone = await context.newPage();
  await useOwnClient(phone, testInfo.workerIndex);
  await openEditor(phone);
  const phoneLinks = await openGaps(phone);
  expect(await reflowProblems(phone)).toEqual([]);
  await phoneLinks.last().tap();
  await expectFocusedInTheClear(field(phone, "Skill 2, Ukrainian"));

  // No Ukrainian anywhere: every value is named, and the dialog scrolls.
  const long = Array.from({ length: 24 }, (_, at) => ({
    en: `Synthetic skill ${at + 1}`,
  }));
  const body = {
    ...copy.body,
    skills: [
      ...copy.body.skills,
      { name: { en: "Synthetic group" }, skills: long },
    ],
  };
  const expected =
    4 +
    body.experience.length * 2 +
    body.experience.filter((item) => item.employerDisclosure === "anonymized")
      .length +
    body.skills.reduce((sum, each) => sum + 1 + each.skills.length, 0) +
    body.education.length * 2;
  await put({
    ...body,
    name: english(body.name),
    professionalTitle: english(body.professionalTitle),
    introduction: english(body.introduction),
    primaryExpertise: english(body.primaryExpertise),
    experience: body.experience.map((item) => ({
      ...item,
      roleTitle: english(item.roleTitle),
      summary: english(item.summary),
      ...("employerDescriptor" in item && item.employerDescriptor
        ? { employerDescriptor: english(item.employerDescriptor) }
        : {}),
    })),
    skills: body.skills.map((each) => ({
      name: english(each.name),
      skills: each.skills.map(english),
    })),
    education: body.education.map((each) => ({
      ...each,
      institution: english(each.institution),
      qualification: english(each.qualification),
    })),
  });
  await openEditor(phone);
  const all = await openGaps(phone);
  await expect(all).toHaveCount(expected);
  expect(await reflowProblems(phone)).toEqual([]);
  await actions(phone).getByRole("button", { name: "Publish changes" }).click();
  const review = phone.getByRole("dialog", { name: /^Publish changes: / });
  await expect(review).toContainText(
    `This version has no Ukrainian in ${expected} fields. The Ukrainian Homepage and Profile addresses will show the English content with a notice.`,
  );
  await expect(review.getByRole("listitem")).toHaveText(
    await all.allTextContents(),
  );
  await expect(review).not.toContainText(ANONYMIZED_SOURCE);
  const confirm = review.getByRole("button", { name: CONFIRM_FALLBACK });
  await expect(confirm).not.toBeInViewport();
  await confirm.scrollIntoViewIfNeeded();
  await expect(confirm).toBeInViewport();
  expect(await reflowProblems(phone)).toEqual([]);
  await expectNoBlockingViolations(phone);
  await review.getByRole("button", { name: "Cancel" }).last().tap();
  await expect(review).toBeHidden();
  await context.close();
});
