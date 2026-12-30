// Images in the rich-text editors (story 15.1; AD-16, AD-18, EXPERIENCE.md
// Media field): upload, choose, settings, removal, Preview and the refused
// Publish, on the real API with its bucket in memory. Serial, and the only
// file that uploads: the server takes one upload at a time. Interception only
// stands in for what the test server cannot do: a slow or failing upload.
// Story 20.3: deleting an unused image, by keyboard, "In use" for this editor's
// own unsaved text, and another tab that still holds a deleted one.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  CONFIRM_FALLBACK,
  EDITOR_STATE,
  readProject,
  seedProject,
  useOwnClient,
  watchPage,
  type ProjectContent,
} from "@e2e/support/cms";
import { field, showLocale } from "@e2e/support/editor";
import { pngFile } from "@e2e/support/images";
import { previewUrl, previewView } from "@e2e/support/preview";
import { reflowProblems } from "@e2e/support/reflow";
import { holdUploads, sendProgress } from "@e2e/support/uploads";

test.describe.configure({ mode: "serial" });
test.use({ storageState: EDITOR_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const text = (value: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: value }] }],
});

let count = 0;
/** A publish-ready Project with a case study and an ADR. */
function content(what: string): ProjectContent {
  count += 1;
  const both = { en: text("Synthetic."), uk: text("Синтетичний.") };
  return {
    body: {
      title: { en: `Synthetic images ${what} ${Date.now()} ${count}` },
      summary: both,
      role: both,
      keyOutcomes: both,
      problem: both,
      constraints: both,
      architecture: both,
      adrs: [
        {
          id: "aaaaaaaa-0000-4000-8000-000000000001",
          title: { en: "Synthetic record" },
          date: "2026-12-21",
          context: both,
          decision: both,
          alternatives: both,
          consequences: both,
        },
      ],
    },
    governance: { evidenceLabel: "personal", ndaSensitive: false },
  };
}

const PHOTO = {
  name: "Synthetic photo.png",
  mimeType: "image/png",
  buffer: pngFile(900, 600, 40),
};

const dialog = (page: Page) =>
  page.getByRole("dialog", { name: /^(Add an image|Edit image)$/ });
const tool = (page: Page, name: string) =>
  page
    .getByRole("toolbar", { name: `${name} formatting` })
    .getByRole("button", { name: "Image", exact: true });
const images = (editor: Locator) => editor.locator("figure");
/** The one image of an editor, by what a screen reader calls it. */
const expectImage = (editor: Locator, name: string) =>
  expect(images(editor)).toHaveAccessibleName(name);
/** The image itself, whose own box the frame, outline and handles share. */
const picture = (editor: Locator) => images(editor).locator("img");
const handle = (editor: Locator, side: "left" | "right") =>
  images(editor).locator(`[data-side="${side}"]`);

async function openEditor(page: Page, id: string) {
  await page.goto(`/projects/edit/?id=${id}`);
  await expect(field(page, "Summary EN")).toBeVisible();
}

/** Opens the dialog from a field's toolbar and picks a file. */
async function pickFile(page: Page, name: string, file = PHOTO) {
  await field(page, name).click();
  await tool(page, name).click();
  const chooser = page.waitForEvent("filechooser");
  await dialog(page).getByRole("button", { name: "Choose a file" }).click();
  await (await chooser).setFiles(file);
}

/** Chooses the uploaded photo in the dialog. */
const choosePhoto = (page: Page) =>
  dialog(page)
    .getByRole("button", { name: /^Synthetic photo\.png/ })
    .first()
    .click();

async function save(page: Page) {
  await page
    .getByRole("region", { name: "Editor actions" })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText(/^Saved \d\d:\d\d$/)).toBeVisible();
}

const altOf = (page: Page) => dialog(page).getByLabel(/^Alt text/);
const widthOf = (page: Page) =>
  dialog(page).getByRole("slider", { name: "Width" });
const alignOf = (page: Page, name: string) =>
  dialog(page)
    .getByRole("group", { name: "Alignment" })
    .getByRole("button", { name });

/**
 * How an image stands in its column, as drawn: its share of the column in
 * whole percent, and its side. `column` is the block that holds it.
 */
const drawn = (img: Locator, column: Locator) =>
  Promise.all([
    img.evaluate((el) => {
      const { left, right, width, height } = el.getBoundingClientRect();
      const { naturalWidth, naturalHeight } = el as HTMLImageElement;
      return {
        left,
        right,
        width,
        ratio: width / height,
        own: naturalWidth / naturalHeight,
      };
    }),
    column.evaluate((el) => {
      const { left, right } = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        left:
          left +
          parseFloat(style.paddingLeft) +
          parseFloat(style.borderLeftWidth),
        right:
          right -
          parseFloat(style.paddingRight) -
          parseFloat(style.borderRightWidth),
      };
    }),
  ]).then(([image, box]) => {
    // Its aspect ratio is its own, whatever its width.
    expect(image.ratio).toBeCloseTo(image.own, 1);
    const before = image.left - box.left;
    const after = box.right - image.right;
    return {
      width: Math.round((image.width / (box.right - box.left)) * 100),
      side:
        Math.abs(before - after) < 2
          ? before < 2
            ? "whole"
            : "center"
          : before < after
            ? "left"
            : "right",
    };
  });
const placement = (editor: Locator) => drawn(picture(editor), editor);

/** Drags a handle by `dx` pixels; `during` runs before the release. */
async function dragHandle(
  page: Page,
  target: Locator,
  dx: number,
  during?: () => Promise<void>,
) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + 3, { steps: 3 });
  await page.mouse.move(x + dx, y + 5, { steps: 3 });
  await during?.();
  await page.mouse.up();
}

/** By touch: no outline, no handle and no button on the image. */
async function expectBare(page: Page, editor: Locator) {
  await expect(page.locator("html")).toHaveAttribute("data-input", "touch");
  await expect(picture(editor).locator("xpath=..")).toHaveCSS(
    "outline-style",
    "none",
  );
  for (const each of await images(editor).locator("[data-side]").all()) {
    await expect(each).toBeHidden();
  }
  await expect(images(editor).getByRole("toolbar")).toBeHidden();
}

/** One image, added to an empty-ended field, its dialog closed. */
async function addPhoto(page: Page, name: string, alt: string) {
  await field(page, name).click();
  await tool(page, name).click();
  await choosePhoto(page);
  await altOf(page).fill(alt);
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await expect(dialog(page)).toBeHidden();
  await expectImage(field(page, name), `Image: ${alt}`);
}

interface ImageNode {
  readonly type: "image";
  readonly attrs: {
    readonly assetId: string;
    readonly alt: string;
    readonly decorative: boolean;
    readonly illustrative: boolean;
    readonly width?: number;
    readonly align?: string;
  };
}

/** The images of one stored value. */
function storedImages(value: unknown): ImageNode["attrs"][] {
  const { content: blocks } = value as { content: { type: string }[] };
  return blocks
    .filter((block): block is ImageNode => block.type === "image")
    .map(({ attrs }) => attrs);
}

test("upload, describe, save, reload: the image and its settings are unchanged; Ukrainian reuses the asset with its own", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const project = await seedProject(request, content("round trip"));
  let uploads = 0;
  page.on("request", (each) => {
    if (each.method() === "POST" && each.url().endsWith("/api/media")) {
      uploads += 1;
    }
  });
  await openEditor(page, project.id);
  await pickFile(page, "Summary EN");
  // The settings follow the upload, announced, with focus on what was chosen.
  await expect(dialog(page).getByRole("status")).toHaveText(
    "Synthetic photo.png is uploaded.",
  );
  await expect(
    dialog(page).getByText("Synthetic photo.png, 900 × 600 pixels"),
  ).toBeFocused();
  await expectNoBlockingViolations(page);
  await altOf(page).fill("A synthetic gradient");
  await dialog(page).getByLabel("Illustrative").check();
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await expect(dialog(page)).toBeHidden();
  const summary = field(page, "Summary EN");
  await expect(summary).toBeFocused();
  await expectImage(summary, "Image: A synthetic gradient");
  // The private variant really loads.
  await expect
    .poll(() =>
      images(summary)
        .locator("img")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expectNoBlockingViolations(page);

  await showLocale(page, "Summary", "УКР");
  await field(page, "Summary УКР").click();
  await tool(page, "Summary УКР").click();
  await expect(
    dialog(page).getByRole("heading", { name: "Choose an uploaded image" }),
  ).toBeVisible();
  await expectNoBlockingViolations(page);
  await choosePhoto(page);
  await expect(altOf(page)).toHaveAttribute("lang", "uk");
  await altOf(page).fill("Синтетичний градієнт");
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await save(page);
  expect(uploads).toBe(1);

  const stored = await readProject(request, project.id);
  const map = stored.body.summary as Record<"en" | "uk", unknown>;
  const [en, uk] = [storedImages(map.en), storedImages(map.uk)];
  expect(en).toEqual([
    {
      assetId: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
      alt: "A synthetic gradient",
      decorative: false,
      illustrative: true,
    },
  ]);
  expect(uk).toEqual([
    { ...en[0], alt: "Синтетичний градієнт", illustrative: false },
  ]);

  await page.reload();
  await expectImage(field(page, "Summary EN"), "Image: A synthetic gradient");
  await showLocale(page, "Summary", "УКР");
  await expectImage(field(page, "Summary УКР"), "Image: Синтетичний градієнт");
  // Reading it back changed nothing: there is nothing to save.
  await expect(
    page
      .getByRole("region", { name: "Editor actions" })
      .getByRole("button", { name: "Save", exact: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await watch.expectClean();
});

test("every kind of rich-text field keeps an image", async ({
  page,
  request,
}) => {
  const project = await seedProject(request, content("every field"));
  await openEditor(page, project.id);
  const add = async (name: string) => {
    await field(page, name).click();
    await tool(page, name).click();
    await choosePhoto(page);
    await altOf(page).fill(`In ${name}`);
    await dialog(page).getByRole("button", { name: "Add image" }).click();
    await expectImage(field(page, name), `Image: In ${name}`);
  };
  for (const name of [
    "Summary",
    "Role",
    "Key outcomes",
    "Problem",
    "Constraints",
    "Architecture",
  ]) {
    await add(`${name} EN`);
  }
  await page.getByRole("button", { name: /^Synthetic record/ }).click();
  for (const name of [
    "Context",
    "Decision",
    "Alternatives considered",
    "Consequences",
  ]) {
    await add(`${name} EN`);
  }
  await save(page);
  const { body } = await readProject(request, project.id);
  const [adr] = body.adrs as Record<string, { en: unknown }>[];
  const values = [
    ...[
      "summary",
      "role",
      "keyOutcomes",
      "problem",
      "constraints",
      "architecture",
    ].map((key) => (body[key] as { en: unknown }).en),
    ...["context", "decision", "alternatives", "consequences"].map(
      (key) => adr![key]!.en,
    ),
  ];
  for (const value of values) expect(storedImages(value)).toHaveLength(1);
});

test("by keyboard alone: insert, edit and remove, with focus back in the text", async ({
  page,
  request,
}) => {
  const project = await seedProject(request, content("keyboard"));
  await openEditor(page, project.id);
  const editor = field(page, "Role EN");
  await editor.focus();
  await page.keyboard.press("End");
  /** From the text to the toolbar's Image button. */
  const openByKeyboard = async () => {
    // Tiptap returns the focus to the text in an animation frame. A key sent
    // before that frame would leave the text and be pulled back, which no
    // person is fast enough for: let the frames already asked for run first.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await page.keyboard.press("Shift+Tab");
    const button = tool(page, "Role EN");
    for (let press = 0; press < 20; press += 1) {
      if (await button.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press("ArrowRight");
    }
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
  };
  await openByKeyboard();
  await expect(
    dialog(page).getByRole("heading", { name: "Add an image" }),
  ).toBeFocused();
  // Escape changes nothing and returns to the text.
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(editor).toBeFocused();
  await expect(images(editor)).toHaveCount(0);

  await openByKeyboard();
  const photo = dialog(page)
    .getByRole("button", { name: /^Synthetic photo\.png/ })
    .first();
  await expect(photo).toBeVisible();
  for (let press = 0; press < 10; press += 1) {
    if (await photo.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Enter");
  await expect(dialog(page).getByText(/900 × 600 pixels$/)).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  // The purpose: Meaningful, then Decorative and back with the arrows.
  await expect(dialog(page).getByLabel(/^Meaningful/)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(dialog(page).getByLabel(/^Decorative/)).toBeChecked();
  await expect(altOf(page)).toHaveCount(0);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Tab");
  await page.keyboard.type("By keyboard");
  await page.keyboard.press("Tab");
  // The width and the side need no pointer.
  await page.keyboard.press("Tab");
  await expect(widthOf(page)).toBeFocused();
  for (let press = 0; press < 10; press += 1) {
    await page.keyboard.press("ArrowLeft");
  }
  await expect(widthOf(page)).toHaveAttribute("aria-valuetext", "50%");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(alignOf(page, "Center")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(alignOf(page, "Center")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(editor).toBeFocused();
  await expectImage(editor, "Image: By keyboard");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "center" });
  // Typing goes on after the image.
  await page.keyboard.type("After");
  await expect(editor.locator("p").last()).toHaveText("After");

  // The arrow keys select it; Enter, or the same button, then edits it.
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowUp");
  await expect(tool(page, "Role EN")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(
    dialog(page).getByRole("heading", { name: "Edit image" }),
  ).toBeFocused();
  await expect(widthOf(page)).toHaveValue("50");
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  // Shift+Enter starts a paragraph beside it.
  await page.keyboard.press("Shift+Enter");
  await expect(editor.locator("p")).toHaveCount(3);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor.locator("p")).toHaveCount(2);
  await openByKeyboard();
  await expect(
    dialog(page).getByRole("heading", { name: "Edit image" }),
  ).toBeFocused();
  await expect(altOf(page)).toHaveValue("By keyboard");
  await dialog(page).getByRole("button", { name: "Remove image" }).focus();
  await page.keyboard.press("Enter");
  await expect(editor).toBeFocused();
  await expect(images(editor)).toHaveCount(0);
  await expect(editor.locator("p").last()).toHaveText("After");
  // Undo brings it back, settings included.
  await page.keyboard.press("ControlOrMeta+z");
  await expectImage(editor, "Image: By keyboard");
  // Tab leaves the field, by way of the selected image's alignment buttons.
  await editor.focus();
  await page.keyboard.press("Tab");
  await expect(
    images(editor).getByRole("button", { name: "Center" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  expect(
    await editor.evaluate((el) => el.contains(document.activeElement)),
  ).toBe(false);
});

test("an upload's progress, cancel, failure and retry", async ({
  page,
  request,
}) => {
  const project = await seedProject(request, content("failure"));
  await holdUploads(page);
  await openEditor(page, project.id);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let releaseRetry = () => {};
  const retryHeld = new Promise<void>((resolve) => (releaseRetry = resolve));
  let calls = 0;
  await page.route("**/api/media", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    calls += 1;
    if (calls === 1) {
      await held;
      return route.abort().catch(() => undefined);
    }
    if (calls === 2) {
      return route.fulfill({
        status: 502,
        contentType: "application/problem+json",
        body: JSON.stringify({
          title: "Bad Gateway",
          status: 502,
          code: "upstream_unavailable",
        }),
      });
    }
    if (calls === 3) await retryHeld;
    return route.continue();
  });
  const cancelUpload = dialog(page).getByRole("button", {
    name: "Cancel upload",
  });
  const file = {
    ...PHOTO,
    name: "Second photo.png",
    buffer: pngFile(500, 500, 90),
  };
  await pickFile(page, "Summary EN", file);
  await expect(dialog(page).getByRole("status")).toHaveText(
    "Uploading Second photo.png.",
  );
  const bar = dialog(page).getByRole("progressbar", {
    name: /Second photo\.png/,
  });
  await expect(bar).toHaveAttribute("value", "0");
  // Whatever the upload does, the images below it stay where they are.
  const library = dialog(page).getByRole("heading", {
    name: "Choose an uploaded image",
  });
  const place = async () => (await library.boundingBox())!.y;
  const below = await place();
  await sendProgress(page, 0.42);
  await expect(bar).toHaveAttribute("value", "42");
  await expect(dialog(page).getByText("42%")).toBeVisible();
  // Sent: the server works on it, and no number says how far it is.
  await sendProgress(page, 1);
  await expect(
    dialog(page).getByText("Processing Second photo.png…"),
  ).toBeVisible();
  await expect(bar).toHaveAttribute("aria-valuetext", "Uploaded, processing");
  await expect(dialog(page).getByText(/\d%/)).toHaveCount(0);
  expect(await place()).toBe(below);
  // The button that started it is gone: the focus is on the way out.
  await expect(cancelUpload).toBeFocused();
  await expectNoBlockingViolations(page);
  await cancelUpload.click();
  await expect(dialog(page).getByRole("status")).toHaveText(
    "Upload cancelled.",
  );
  expect(await place()).toBe(below);
  release();

  const chooser = page.waitForEvent("filechooser");
  await dialog(page).getByRole("button", { name: "Choose a file" }).click();
  await (await chooser).setFiles(file);
  const failure = dialog(page).getByText(
    /^Upload failed: .+\. The file was not added\.$/,
  );
  await expect(failure).toBeFocused();
  await expect(
    dialog(page).getByRole("button", { name: "Choose another file" }),
  ).toBeVisible();
  expect(await place()).toBe(below);
  await expectNoBlockingViolations(page);
  await dialog(page).getByRole("button", { name: "Try again" }).click();
  await expect(cancelUpload).toBeFocused();
  releaseRetry();
  await expect(dialog(page).getByText(/^Second photo\.png, 500/)).toBeFocused();
  await dialog(page).getByRole("button", { name: "Cancel" }).last().click();
  await expect(images(field(page, "Summary EN"))).toHaveCount(0);

  // A wrong file, by the API's own check.
  await pickFile(page, "Summary EN", {
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from("GIF89a, renamed to a PNG"),
  });
  await expect(dialog(page).getByText(/not a still JPEG, PNG/)).toBeFocused();
});

test("alt text is checked from a failed attempt on, at every change", async ({
  page,
  request,
}) => {
  const project = await seedProject(request, content("validation"));
  await openEditor(page, project.id);
  await field(page, "Summary EN").click();
  await tool(page, "Summary EN").click();
  await choosePhoto(page);
  const error = (codePoint: string) =>
    dialog(page).getByText(
      `Remove the character ${codePoint}: it cannot be saved.`,
    );
  // Nothing before the first attempt.
  await altOf(page).fill("Bell\u0007");
  await expect(altOf(page)).not.toHaveAttribute("aria-invalid");
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await expect(error("U+0007")).toBeVisible();
  await expect(altOf(page)).toBeFocused();
  await expect(altOf(page)).toHaveAttribute("aria-invalid", "true");
  // Still wrong, then wrong in another way, then right, then wrong again.
  await altOf(page).fill("Bell\u0007 longer");
  await expect(error("U+0007")).toBeVisible();
  await altOf(page).fill("Bell\u0008");
  await expect(error("U+0008")).toBeVisible();
  await expect(error("U+0007")).toHaveCount(0);
  await altOf(page).fill("Bell");
  await expect(altOf(page)).not.toHaveAttribute("aria-invalid");
  await expect(error("U+0008")).toHaveCount(0);
  await altOf(page).fill("Bell\u0007");
  await expect(error("U+0007")).toBeVisible();
  // A decorative image has no alt text to be wrong.
  await dialog(page)
    .getByLabel(/^Decorative/)
    .check();
  await expect(error("U+0007")).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await expectImage(field(page, "Summary EN"), "Decorative image");
});

test("a session that expires during an upload keeps the text and shows the banner", async ({
  page,
  request,
}) => {
  const project = await seedProject(request, content("expiry"));
  await openEditor(page, project.id);
  const editor = field(page, "Summary EN");
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Kept");
  await page.route("**/api/media", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 401,
          contentType: "application/problem+json",
          body: JSON.stringify({
            title: "Unauthorized",
            status: 401,
            code: "unauthenticated",
          }),
        })
      : route.continue(),
  );
  await pickFile(page, "Summary EN");
  await expect(dialog(page)).toBeHidden();
  const banner = page
    .getByRole("alert")
    .filter({ hasText: "Your session has expired." });
  await expect(banner).toBeFocused();
  await expect(editor).toHaveText("Synthetic. Kept");
});

test("Publish asks for alt text, then publishes the image; Preview shows it", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const project = await seedProject(request, content("publish"));
  await openEditor(page, project.id);
  const editor = field(page, "Summary EN");
  await editor.click();
  await tool(page, "Summary EN").click();
  // What publishing an image means, before one is chosen (story 15.2, D2).
  await expect(dialog(page)).toContainText(
    "Location and camera metadata are removed. The image becomes publicly accessible when you publish content that displays it. Removing published content does not guarantee immediate removal of publicly distributed copies.",
  );
  await choosePhoto(page);
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await expectImage(editor, "Alt text missing");
  // The one thing said about it in the text, because it blocks Publish.
  await expect(images(editor)).toHaveText("Alt text missing");
  await save(page);
  const publish = page
    .getByRole("region", { name: "Editor actions" })
    .getByRole("button", { name: "Publish", exact: true });
  await publish.click();
  await expect(
    page.getByText("Add alt text to every image, or mark it as decorative."),
  ).toHaveCount(2);

  // A press on the image opens its settings; the fixed field clears at once.
  await picture(editor).click();
  await altOf(page).fill("A gradient");
  await dialog(page).getByLabel("Illustrative").check();
  await dialog(page).getByRole("button", { name: "Save image" }).click();
  await expect(
    page.getByText("Add alt text to every image, or mark it as decorative."),
  ).toHaveCount(0);
  await save(page);

  await page.goto(previewUrl(project.id));
  const shown = previewView(page).getByRole("img", { name: "A gradient" });
  await shown.scrollIntoViewIfNeeded();
  await expect
    .poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  expect(
    await shown.evaluate((img: HTMLImageElement) => ({
      own: new URL(img.currentSrc).pathname.startsWith("/api/media/"),
      // Never drawn larger than it is.
      fits: img.getBoundingClientRect().width <= 900,
    })),
  ).toEqual({ own: true, fits: true });
  await expect(
    previewView(page).getByRole("figure").getByText("Illustrative"),
  ).toBeVisible();
  await expectNoBlockingViolations(page);
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await reflowProblems(page)).toEqual([]);

  await page.setViewportSize({ width: 1280, height: 900 });
  await openEditor(page, project.id);
  await publish.click();
  const review = page.getByRole("dialog", { name: /^Publish project/ });
  await review.getByRole("button", { name: CONFIRM_FALLBACK }).click();
  await expect(review).toBeHidden();
  expect((await readProject(request, project.id)).contentState).toBe(
    "published",
  );
  await watch.expectClean();
});

/** A one-line input scrolls its own long value, as the seeded title is. */
const problems = async (page: Page) =>
  (await reflowProblems(page)).filter((each) => !each.startsWith("input."));

for (const enlarged of [false, true]) {
  test(`at 320px${enlarged ? " with 200% text" : ""} the dialog and an image fit`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const project = await seedProject(request, content("narrow"));
    await openEditor(page, project.id);
    if (enlarged) {
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
    }
    const fits = async () => {
      expect(await problems(page)).toEqual([]);
      expect(
        await dialog(page).evaluate(
          (element) => element.scrollWidth - element.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
    };
    await field(page, "Summary EN").click();
    await tool(page, "Summary EN").click();
    // The sheet's top Cancel comes first, the title has the focus.
    await expect(
      dialog(page).getByRole("heading", { name: "Add an image" }),
    ).toBeFocused();
    await expect(
      dialog(page)
        .getByRole("button", { name: /^Synthetic photo/ })
        .first(),
    ).toBeVisible();
    await fits();
    await choosePhoto(page);
    await altOf(page).fill("A".repeat(200));
    await fits();
    await dialog(page).getByRole("button", { name: "Add image" }).click();
    await expect(images(field(page, "Summary EN"))).toBeVisible();
    expect(await problems(page)).toEqual([]);
  });
}

test("the frame, its outline and its handles are the image's own box, at every width and side", async ({
  page,
  request,
}) => {
  const project = await seedProject(request, content("geometry"));
  await openEditor(page, project.id);
  const editor = field(page, "Summary EN");
  await addPhoto(page, "Summary EN", "A gradient");
  // Nothing about the asset is in the text, and no control has words.
  await expect(images(editor)).toHaveText("");
  await editor.locator("p").first().click();

  const outline = (locator: Locator) =>
    locator.evaluate((el) => {
      const { outlineStyle, outlineWidth } = getComputedStyle(el);
      return outlineStyle === "none" ? 0 : parseFloat(outlineWidth);
    });
  const frame = picture(editor).locator("xpath=..");
  // At rest: no outline, no handle.
  await page.mouse.move(0, 0);
  expect(await outline(frame)).toBe(0);
  await expect(handle(editor, "right")).toHaveCSS("opacity", "0");
  // Hovered: both, before any press.
  await picture(editor).hover();
  expect(await outline(frame)).toBeGreaterThan(0);
  await expect(handle(editor, "right")).toHaveCSS("opacity", "1");

  /** The frame is the image; each handle's centre is on its edge. */
  const expectGeometry = async (sides: ("left" | "right")[]) => {
    const [img, box] = [
      (await picture(editor).boundingBox())!,
      (await frame.boundingBox())!,
    ];
    for (const key of ["x", "y", "width", "height"] as const) {
      expect(box[key], key).toBeCloseTo(img[key], 0);
    }
    await expect(images(editor).locator("[data-side]")).toHaveCount(
      sides.length,
    );
    for (const side of sides) {
      const at = (await handle(editor, side).boundingBox())!;
      // On the edge, over no more than 4px of the image itself.
      const over =
        side === "left" ? at.x + at.width - img.x : img.x + img.width - at.x;
      expect(over).toBeCloseTo(4, 0);
      expect(at.y + at.height / 2).toBeCloseTo(img.y + img.height / 2, 0);
    }
  };
  for (const [align, width, sides] of [
    ["Left", 60, ["right"]],
    ["Center", 60, ["left", "right"]],
    ["Right", 35, ["left"]],
  ] as const) {
    await picture(editor).click();
    await alignOf(page, align).click();
    await widthOf(page).fill(String(width));
    await dialog(page).getByRole("button", { name: "Save image" }).click();
    await expect(dialog(page)).toBeHidden();
    // Still selected, so it can be resized at once.
    await expect(tool(page, "Summary EN")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.mouse.move(0, 0);
    expect(await outline(frame)).toBeGreaterThan(0);
    await expect
      .poll(() => placement(editor))
      .toEqual({
        width,
        side: align.toLowerCase(),
      });
    await expectGeometry([...sides]);
  }
  await expectNoBlockingViolations(page);
});

test("dragging a handle resizes the image, opens nothing, and is one undo step; Preview draws the same", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const project = await seedProject(request, content("resize"));
  await openEditor(page, project.id);
  let media = 0;
  page.on("request", (each) => {
    if (each.method() === "POST" && each.url().includes("/api/media")) {
      media += 1;
    }
  });
  const editor = field(page, "Summary EN");
  await addPhoto(page, "Summary EN", "A gradient");
  const column = await editor.evaluate(
    (el) => el.clientWidth - 2 * parseFloat(getComputedStyle(el).paddingLeft),
  );
  const start = (await picture(editor).boundingBox())!.width;

  // Left: the right handle follows the pointer.
  await page.mouse.move(0, 0);
  await dragHandle(
    page,
    handle(editor, "right"),
    column * 0.5 - start,
    async () => {
      expect((await placement(editor)).width).toBe(50);
    },
  );
  await expect(dialog(page)).toBeHidden();
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "left" });
  await expect(tool(page, "Summary EN")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // The release counts, even when no move before it was seen.
  const right = (await handle(editor, "right").boundingBox())!;
  const from = { x: right.x + 4, y: right.y + right.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await handle(editor, "right").evaluate(
    (el, clientX) =>
      el.dispatchEvent(
        new PointerEvent("pointerup", { clientX, bubbles: true }),
      ),
    from.x + column * 0.2,
  );
  await page.mouse.up();
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 70, side: "left" });
  await page.keyboard.press("ControlOrMeta+z");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "left" });
  // A drag that ends where it began changes nothing.
  await dragHandle(page, handle(editor, "right"), 0);
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "left" });
  // A press on a handle without a drag does nothing.
  await handle(editor, "right").click();
  await expect(dialog(page)).toBeHidden();
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "left" });

  // Undo and redo, one step for the whole drag.
  await page.keyboard.press("ControlOrMeta+z");
  expect((await picture(editor).boundingBox())!.width).toBeCloseTo(start, 0);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "left" });

  // Centred, it grows on both sides at once; on the right, to the left.
  await picture(editor).click();
  await alignOf(page, "Center").click();
  await dialog(page).getByRole("button", { name: "Save image" }).click();
  await dragHandle(page, handle(editor, "left"), column * 0.1);
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 30, side: "center" });
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "left" });
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "center" });
  await picture(editor).click();
  await alignOf(page, "Right").click();
  await dialog(page).getByRole("button", { name: "Save image" }).click();
  await dragHandle(page, handle(editor, "left"), column * -0.1);
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 60, side: "right" });

  await save(page);
  expect(media).toBe(0);
  const { body } = await readProject(request, project.id);
  expect(storedImages((body.summary as { en: unknown }).en)).toEqual([
    expect.objectContaining({ width: 60, align: "right" }) as unknown,
  ]);
  await page.reload();
  await expect
    .poll(() => placement(field(page, "Summary EN")))
    .toEqual({
      width: 60,
      side: "right",
    });
  await expect(
    page
      .getByRole("region", { name: "Editor actions" })
      .getByRole("button", { name: "Save", exact: true }),
  ).toHaveAttribute("aria-disabled", "true");

  // Preview draws the same share and side, on a desktop and on a phone.
  await page.goto(previewUrl(project.id));
  const shown = previewView(page).getByRole("img", { name: "A gradient" });
  await shown.scrollIntoViewIfNeeded();
  // The flow: the box's parent.
  const flow = shown.locator("xpath=../..");
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() => drawn(shown, flow))
      .toEqual({ width: 60, side: "right" });
    expect(await reflowProblems(page)).toEqual([]);
  }
  await watch.expectClean();
});

test("the buttons in the image's corner align it at once, one undo step each, and open nothing", async ({
  page,
  request,
}) => {
  const project = await seedProject(request, content("corner"));
  await openEditor(page, project.id);
  const editor = field(page, "Summary EN");
  await addPhoto(page, "Summary EN", "A gradient");
  await picture(editor).click();
  await widthOf(page).fill("50");
  await dialog(page).getByRole("button", { name: "Save image" }).click();
  await expect(dialog(page)).toBeHidden();
  const corner = images(editor).getByRole("toolbar", {
    name: "Image alignment",
  });
  const button = (name: string) => corner.getByRole("button", { name });

  // At rest hidden; on hover in the image's top right corner.
  await editor.locator("p").first().click();
  await page.mouse.move(0, 0);
  await expect(corner).toBeHidden();
  await picture(editor).hover();
  await expect(corner).toBeVisible();
  const [img, box] = [
    (await picture(editor).boundingBox())!,
    (await corner.boundingBox())!,
  ];
  expect(img.x + img.width - (box.x + box.width)).toBeCloseTo(8, 0);
  expect(box.y - img.y).toBeCloseTo(8, 0);

  await button("Align right").click();
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "right" });
  await expect(dialog(page)).toBeHidden();
  await expect(editor).toBeFocused();
  await expect(button("Align right")).toHaveAttribute("aria-pressed", "true");
  await expectNoBlockingViolations(page);
  await button("Center").click();
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "center" });
  // Selected, so they stay without a hover, and not while it is resized.
  await page.mouse.move(0, 0);
  await expect(corner).toBeVisible();
  await dragHandle(page, handle(editor, "right"), 40, async () => {
    await expect(corner).toBeHidden();
  });
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "right" });
  await page.keyboard.press("ControlOrMeta+z");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "left" });
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await save(page);
  const { body } = await readProject(request, project.id);
  expect(storedImages((body.summary as { en: unknown }).en)).toEqual([
    expect.objectContaining({ width: 50, align: "right" }) as unknown,
  ]);
  // In the text, the Tab key leaves the field at once.
  await editor.locator("p").first().click();
  await page.keyboard.press("Tab");
  expect(
    await editor.evaluate((el) => el.contains(document.activeElement)),
  ).toBe(false);

  // By keyboard: from the text to the image, Tab to its buttons, the arrow
  // keys between them, and the focus stays for the next press.
  await editor.locator("p").first().click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await expect(button("Align right")).toBeFocused();
  await expect(button("Align right")).not.toHaveCSS("outline-style", "none");
  await page.keyboard.press("ArrowLeft");
  await expect(button("Center")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "center" });
  await expect(button("Center")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  await expect
    .poll(() => placement(editor))
    .toEqual({ width: 50, side: "left" });
  await expect(button("Align left")).toBeFocused();
  await expect(dialog(page)).toBeHidden();
  await expectNoBlockingViolations(page);
  // Escape goes back to the text, the image still selected; Enter opens it.
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  // A second Tab leaves the field; Shift+Tab comes back to it.
  await page.keyboard.press("Tab");
  await expect(button("Align left")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  expect(
    await editor.evaluate((el) => el.contains(document.activeElement)),
  ).toBe(false);

  // No room, no buttons: the dialog has them.
  await picture(editor).click();
  await widthOf(page).fill("15");
  await dialog(page).getByRole("button", { name: "Save image" }).click();
  await expect(dialog(page)).toBeHidden();
  await picture(editor).hover();
  await expect(corner).toBeHidden();
  // Tab then leaves the field at once.
  await page.keyboard.press("Tab");
  expect(
    await editor.evaluate((el) => el.contains(document.activeElement)),
  ).toBe(false);
});

test("only the image opens its dialog: not the space beside it, a drag, or a press that extends the selection", async ({
  page,
  request,
}) => {
  const project = await seedProject(request, content("press"));
  await openEditor(page, project.id);
  const editor = field(page, "Summary EN");
  await addPhoto(page, "Summary EN", "A gradient");
  await picture(editor).click();
  await expect(
    dialog(page).getByRole("heading", { name: "Edit image" }),
  ).toBeVisible();
  await widthOf(page).fill("30");
  await dialog(page).getByRole("button", { name: "Save image" }).click();
  await expect(dialog(page)).toBeHidden();

  const box = (await picture(editor).boundingBox())!;
  // Beside it, in the same block.
  await page.mouse.click(box.x + box.width + 120, box.y + box.height / 2);
  await expect(dialog(page)).toBeHidden();
  // A drag over it.
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect(dialog(page)).toBeHidden();
  await editor.locator("p").first().click();
  await picture(editor).click({ modifiers: ["Shift"] });
  await expect(dialog(page)).toBeHidden();
  // And the image still does; a double click opens it as well.
  await picture(editor).dblclick({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(100);
  await expect(dialog(page)).toBeVisible();
  // Pressed again so soon that the browser counts a double click, too.
  const { x, y } = (await picture(editor).boundingBox())!;
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await page.mouse.move(x + 30, y + 30);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await expect(dialog(page)).toBeVisible();
});

test("an image that starts a field looks selected only once the field is used", async ({
  page,
  request,
}) => {
  const { items } = (await (await page.request.get("/api/media")).json()) as {
    items: { assetId: string }[];
  };
  const base = content("untouched");
  const image = {
    type: "image",
    attrs: {
      assetId: items[0]!.assetId,
      alt: "First",
      decorative: false,
      illustrative: false,
    },
  };
  const project = await seedProject(request, {
    ...base,
    body: {
      ...base.body,
      summary: {
        en: { type: "doc", content: [image, ...text("After").content] },
      },
    },
  });
  await openEditor(page, project.id);
  const editor = field(page, "Summary EN");
  await expect(picture(editor)).toBeVisible();
  const frame = picture(editor).locator("xpath=..");
  await expect(frame).toHaveCSS("outline-style", "none");
  await expect(handle(editor, "right")).toHaveCSS("opacity", "0");
  await picture(editor).click();
  // The smallest width still leaves room for a press on the image.
  await widthOf(page).fill("10");
  await alignOf(page, "Center").click();
  await dialog(page).getByRole("button", { name: "Save image" }).click();
  await expect(frame).toHaveCSS("outline-style", "solid");
  await page.setViewportSize({ width: 320, height: 700 });
  await picture(editor).click();
  await expect(dialog(page)).toBeVisible();
});

test.describe("by touch", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 700 },
  });

  test("a tap opens the dialog, which has every setting; the image shows nothing around it", async ({
    page,
    request,
  }) => {
    const project = await seedProject(request, content("touch"));
    await openEditor(page, project.id);
    const editor = field(page, "Summary EN");
    await tool(page, "Summary EN").tap();
    await dialog(page)
      .getByRole("button", { name: /^Synthetic photo\.png/ })
      .first()
      .tap();
    await altOf(page).fill("Tapped");
    await dialog(page).getByRole("button", { name: "Add image" }).tap();
    await expect(dialog(page)).toBeHidden();
    await picture(editor).tap();
    await expect(
      dialog(page).getByRole("heading", { name: "Edit image" }),
    ).toBeVisible();
    for (const control of [
      widthOf(page),
      ...["Left", "Center", "Right"].map((name) => alignOf(page, name)),
    ]) {
      await control.scrollIntoViewIfNeeded();
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    // The middle of the slider.
    await widthOf(page).tap();
    await expect(widthOf(page)).toHaveValue("55");
    await alignOf(page, "Right").tap();
    await expectNoBlockingViolations(page);
    await dialog(page).getByRole("button", { name: "Save image" }).tap();
    await expect(dialog(page)).toBeHidden();
    await expect
      .poll(() => placement(editor))
      .toEqual({ width: 55, side: "right" });

    // The empty space beside it does nothing either.
    const at = (await picture(editor).boundingBox())!;
    await page.touchscreen.tap(at.x - 40, at.y + at.height / 2);
    await expect(dialog(page)).toBeHidden();
    // Still only an image, with neither the system's selection nor the focus
    // in the text, which would raise the on-screen keyboard.
    await expectBare(page, editor);
    await expect(editor).not.toBeFocused();
    expect(await page.evaluate(() => String(getSelection()))).toBe("");
    // Tapped again at once, and closed without a change.
    await picture(editor).tap();
    await expect(widthOf(page)).toHaveValue("55");
    await dialog(page).getByRole("button", { name: "Cancel" }).last().tap();
    await expect(dialog(page)).toBeHidden();
    await expectBare(page, editor);
    // A finger on the text beside it still puts the caret there.
    await editor.locator("p").first().tap();
    await expect(editor).toBeFocused();
    expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(true);
    await expect(editor.locator("[tabindex]:not(button)")).toHaveCount(0);
    await page.keyboard.insertText("Typed");
    await expect(editor.locator("p").first()).toContainText("Typed");
  });

  test("a scroll or a long press that starts on an image opens nothing and selects nothing", async ({
    page,
    request,
  }) => {
    const project = await seedProject(request, content("scroll"));
    await openEditor(page, project.id);
    const editor = field(page, "Summary EN");
    await tool(page, "Summary EN").tap();
    await dialog(page)
      .getByRole("button", { name: /^Synthetic photo\.png/ })
      .first()
      .tap();
    await altOf(page).fill("Scrolled over");
    await dialog(page).getByRole("button", { name: "Add image" }).tap();
    await expect(dialog(page)).toBeHidden();
    await picture(editor).evaluate((el) =>
      el.scrollIntoView({ block: "center" }),
    );
    const box = (await picture(editor).boundingBox())!;
    const [x, y] = [
      Math.round(box.x + box.width / 2),
      Math.round(box.y + box.height / 2),
    ];
    const client = await page.context().newCDPSession(page);
    const before = await page.evaluate(() => window.scrollY);
    await client.send("Input.synthesizeScrollGesture", {
      x,
      y,
      yDistance: -120,
      speed: 800,
      gestureSourceType: "touch",
    });
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
    await expect(dialog(page)).toBeHidden();

    const now = (await picture(editor).boundingBox())!;
    const point = {
      x: now.x + now.width / 2,
      y: Math.max(now.y + 10, 5) + now.height / 4,
    };
    await client.send("Input.synthesizeTapGesture", {
      ...point,
      duration: 900,
      gestureSourceType: "touch",
    });
    await expect(dialog(page)).toBeHidden();
    expect(await page.evaluate(() => String(getSelection()))).toBe("");
    await expect(picture(editor)).toHaveCSS("user-select", "none");
    await expect(editor.locator("p").first()).not.toHaveCSS(
      "user-select",
      "none",
    );
    await expectBare(page, editor);
  });
});

test.describe("on a device with both touch and a mouse", () => {
  test.use({ hasTouch: true });

  test("a finger puts the image's controls away; the mouse and the keyboard bring them back", async ({
    page,
    request,
  }) => {
    const project = await seedProject(request, content("hybrid"));
    await openEditor(page, project.id);
    const editor = field(page, "Summary EN");
    await addPhoto(page, "Summary EN", "Both");
    const corner = images(editor).getByRole("toolbar");
    const frame = picture(editor).locator("xpath=..");
    // The mouse: hovered, then selected.
    await picture(editor).hover();
    await expect(corner).toBeVisible();
    await picture(editor).click();
    await page.keyboard.press("Escape");
    await expect(corner).toBeVisible();
    await expect(frame).toHaveCSS("outline-style", "solid");

    // A finger, on the image that is still selected and hovered.
    await picture(editor).tap();
    await expect(
      dialog(page).getByRole("heading", { name: "Edit image" }),
    ).toBeVisible();
    await dialog(page).getByRole("button", { name: "Cancel" }).last().tap();
    await expect(dialog(page)).toBeHidden();
    await expectBare(page, editor);

    // The mouse moves: everything is back, and a drag resizes.
    const box = (await picture(editor).boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + 40);
    await page.mouse.move(box.x + 60, box.y + 60);
    await expect(corner).toBeVisible();
    await dragHandle(page, handle(editor, "right"), -300);
    await expect
      .poll(async () => (await placement(editor)).width)
      .toBeLessThan(80);
    await expect(editor).toBeFocused();

    // A finger on the text puts a caret there, and does not select from there
    // across the image, which the drag left selected.
    await editor.locator("p").first().tap();
    await expectBare(page, editor);
    expect(await page.evaluate(() => getSelection()!.isCollapsed)).toBe(true);
    // Then a key: the image it selects shows its state.
    // The caret is in the text: the image is no longer the selection.
    await expect(tool(page, "Summary EN")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await page.keyboard.press("ArrowDown");
    await expect(corner).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(
      corner.getByRole("button", { name: "Align left" }),
    ).toBeFocused();
  });
});

test("cut and paste moves an image; a pasted picture from elsewhere is dropped", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const project = await seedProject(request, content("clipboard"));
  await openEditor(page, project.id);
  const editor = field(page, "Summary EN");
  await editor.click();
  await tool(page, "Summary EN").click();
  await choosePhoto(page);
  await altOf(page).fill("Moved");
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  // Closing the dialog leaves the image selected.
  await picture(editor).click();
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  await page.keyboard.press("ControlOrMeta+x");
  await expect(images(editor)).toHaveCount(0);
  const role = field(page, "Role EN");
  await role.click();
  await page.keyboard.press("ControlOrMeta+v");
  await expectImage(role, "Image: Moved");
  // Pasted, it is selected: another paste there would replace it.
  await role.locator("p").first().click();
  await role.evaluate((element) => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      '<p>Pasted</p><img src="https://example.org/x.png">',
    );
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(role).toContainText("Pasted");
  await expect(images(role)).toHaveCount(1);
  await watch.expectClean();
});

// -------------------------------------------------- deletion (story 20.3)

const deletion = (page: Page) =>
  page.getByRole("dialog", { name: "Delete image" });
const unusedPhoto = (name: string, tone: number) => ({
  name,
  mimeType: "image/png",
  buffer: pngFile(300, 200, tone),
});
/** The library's item of this file: its tile, and the trash or the lock. */
const item = (page: Page, name: string) =>
  dialog(page).getByRole("listitem").filter({ hasText: name });

test("an unused image is deleted from the dialog by keyboard, after a confirmation; uploaded again it is new", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const file = unusedPhoto("Unused photo.png", 91);
  const project = await seedProject(request, content("deletion"));
  await openEditor(page, project.id);
  await pickFile(page, "Summary EN", file);
  await expect(altOf(page)).toBeVisible();
  await dialog(page)
    .getByRole("button", { name: "Choose another image" })
    .click();
  const remove = dialog(page).getByRole("button", {
    name: "Delete Unused photo.png",
  });
  // Its own button after the tile's, which it is not in.
  await item(page, file.name).getByRole("button").first().focus();
  await page.keyboard.press("Tab");
  await expect(remove).toBeFocused();
  // In the card's top right corner, a target for a finger, with a tooltip.
  await expect(dialog(page).getByRole("tooltip")).toBeVisible();
  const [card, corner] = await Promise.all([
    item(page, file.name).boundingBox(),
    remove.boundingBox(),
  ]);
  expect(corner).toMatchObject({ y: card!.y, width: 44, height: 44 });
  expect(corner!.x + corner!.width).toBeCloseTo(card!.x + card!.width, 1);
  await page.keyboard.press("Enter");
  const step = deletion(page);
  const cancel = step.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused();
  await expect(
    step.getByText("Unused photo.png, 300 × 200 pixels"),
  ).toBeVisible();
  await expect(
    step.getByText(/^This image will be removed from your media library\./),
  ).toBeVisible();
  await expectNoBlockingViolations(page);

  // Cancel deletes nothing and gives the focus back.
  await page.keyboard.press("Enter");
  await expect(remove).toBeFocused();
  // Escape closes the whole dialog, and deletes nothing either.
  await page.keyboard.press("Enter");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await tool(page, "Summary EN").click();
  await expect(item(page, file.name)).toHaveCount(1);
  await remove.focus();
  await page.keyboard.press("Enter");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    step.getByRole("button", { name: "Delete image" }),
  ).toBeFocused();
  const [deleted] = await Promise.all([
    page.waitForResponse((each) => each.request().method() === "DELETE"),
    page.keyboard.press("Enter"),
  ]);
  expect(deleted.status()).toBe(204);
  await expect(dialog(page).getByRole("status")).toHaveText(
    "Unused photo.png is deleted.",
  );
  await expect(
    dialog(page).getByRole("heading", { name: "Add an image" }),
  ).toBeFocused();
  await expect(item(page, file.name)).toHaveCount(0);

  const chooser = page.waitForEvent("filechooser");
  await dialog(page).getByRole("button", { name: "Choose a file" }).click();
  await (await chooser).setFiles(file);
  await altOf(page).fill("Uploaded again");
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await save(page);
  await page.reload();
  await expectImage(field(page, "Summary EN"), "Image: Uploaded again");
  await expect
    .poll(() =>
      picture(field(page, "Summary EN")).evaluate(
        (img: HTMLImageElement) => img.naturalWidth,
      ),
    )
    .toBeGreaterThan(0);
  await watch.expectClean();
});

test("an image in the text is in use, saved or not, in either language; the server's refusal is shown too", async ({
  page,
  request,
}) => {
  const file = unusedPhoto("Placed photo.png", 92);
  const project = await seedProject(request, content("in use"));
  await openEditor(page, project.id);
  // Placed in Ukrainian and not saved: only this page knows.
  await showLocale(page, "Role", "УКР");
  await pickFile(page, "Role УКР", file);
  await altOf(page).fill("Розміщено");
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await expect(dialog(page)).toBeHidden();
  await field(page, "Summary EN").click();
  await tool(page, "Summary EN").click();
  await expect(item(page, file.name).getByText("In use")).toBeVisible();
  // The lock is no control: part of the one button, which still chooses.
  const tile = item(page, file.name).getByRole("button");
  await expect(tile).toHaveCount(1);
  await expect(tile).toHaveAccessibleName(/Placed photo\.png .*In use$/);
  await expect(tile.locator("[tabindex]")).toHaveCount(0);
  const cardBox = (await item(page, file.name).boundingBox())!;
  await page.mouse.move(cardBox.x + cardBox.width - 22, cardBox.y + 22);
  await expect(dialog(page).getByRole("tooltip")).toContainText(
    "In use: it cannot be deleted",
  );
  await expectNoBlockingViolations(page);
  await dialog(page).getByRole("button", { name: "Cancel" }).last().click();
  await save(page);

  // Another editor, whose library still says it is unused.
  const other = await seedProject(request, content("in use elsewhere"));
  await openEditor(page, other.id);
  await page.route("**/api/media", async (route) => {
    const response = await route.fetch();
    const list = (await response.json()) as { items: { inUse: boolean }[] };
    await route.fulfill({
      response,
      json: { items: list.items.map((each) => ({ ...each, inUse: false })) },
    });
  });
  await field(page, "Summary EN").click();
  await tool(page, "Summary EN").click();
  await dialog(page)
    .getByRole("button", { name: "Delete Placed photo.png" })
    .click();
  await page.unroute("**/api/media");
  await deletion(page).getByRole("button", { name: "Delete image" }).click();
  await expect(
    deletion(page).getByText(/was not deleted: a saved or published text/),
  ).toBeFocused();
  await expectNoBlockingViolations(page);
  await deletion(page).getByRole("button", { name: "Cancel" }).click();
  await expect(item(page, file.name).getByText("In use")).toBeVisible();
  // Its [Delete] is gone, so the focus is on the title.
  await expect(
    dialog(page).getByRole("heading", { name: "Add an image" }),
  ).toBeFocused();
});

test("while the deletion's request runs nothing closes the dialog; after a failure everything does, and an expired session closes it", async ({
  page,
  request,
}) => {
  const file = unusedPhoto("Slow photo.png", 94);
  const project = await seedProject(request, content("slow deletion"));
  await openEditor(page, project.id);
  await pickFile(page, "Summary EN", file);
  await dialog(page)
    .getByRole("button", { name: "Choose another image" })
    .click();
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let expired = false;
  await page.route("**/api/media/*", async (route) => {
    if (route.request().method() !== "DELETE") return route.continue();
    if (expired) {
      return route.fulfill({
        status: 401,
        contentType: "application/problem+json",
        json: { title: "Unauthorized", status: 401, code: "unauthenticated" },
      });
    }
    await held;
    return route.abort();
  });
  const remove = dialog(page).getByRole("button", {
    name: "Delete Slow photo.png",
  });
  await remove.click();
  const step = deletion(page);
  const cancel = step.getByRole("button", { name: "Cancel" });
  await step.getByRole("button", { name: "Delete image" }).click();
  await expect(step.getByRole("button", { name: "Deleting…" })).toBeVisible();
  await expect(cancel).toHaveAttribute("aria-disabled", "true");
  await cancel.click({ force: true });
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 5);
  await expect(step.getByRole("button", { name: "Deleting…" })).toBeVisible();

  release();
  await expect(step.getByText(/^Could not delete the image/)).toBeFocused();
  await expect(cancel).not.toHaveAttribute("aria-disabled", /./);
  await cancel.click();
  await expect(remove).toBeFocused();

  expired = true;
  await remove.click();
  await step.getByRole("button", { name: "Delete image" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByText(/session has expired/i).first()).toBeVisible();
});

test("deleted while another tab has it in unsaved text: that Save is refused on the field, nothing is lost, and removing the image lets it through", async ({
  page,
  context,
  request,
}) => {
  const file = unusedPhoto("Contested photo.png", 93);
  const project = await seedProject(request, content("two tabs"));
  await openEditor(page, project.id);
  await pickFile(page, "Summary EN", file);
  await altOf(page).fill("Contested");
  await dialog(page).getByRole("button", { name: "Add image" }).click();
  await field(page, "Title EN").fill("Typed and not saved");

  const second = await context.newPage();
  await openEditor(second, (await seedProject(request, content("second"))).id);
  await field(second, "Summary EN").click();
  await tool(second, "Summary EN").click();
  await dialog(second)
    .getByRole("button", { name: "Delete Contested photo.png" })
    .click();
  await deletion(second).getByRole("button", { name: "Delete image" }).click();
  await expect(item(second, file.name)).toHaveCount(0);
  await second.close();

  const actionBar = page.getByRole("region", { name: "Editor actions" });
  await actionBar.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText(
      "An image here is no longer available. Remove it, or choose another.",
    ),
  ).toBeVisible();
  const summary = field(page, "Summary EN");
  await expect(
    images(summary).getByText("This image is not available."),
  ).toBeVisible();
  // Everything entered is there: the text, the image's settings, the title.
  await expect(summary).toContainText("Synthetic.");
  await expectImage(summary, "Image: Contested");
  await expect(field(page, "Title EN")).toHaveValue("Typed and not saved");
  await expectNoBlockingViolations(page);

  await images(summary).getByText("This image is not available.").click();
  await dialog(page).getByRole("button", { name: "Remove image" }).click();
  await save(page);
  const stored = await readProject(request, project.id);
  expect(stored.body.title).toMatchObject({ en: "Typed and not saved" });
  expect(
    storedImages((stored.body.summary as { en: unknown }).en),
  ).toHaveLength(0);
});
