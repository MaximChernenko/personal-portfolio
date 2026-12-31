// The Project editor's controls (story 8.3 UX upgrade) on the real API, on
// the editor server with the shared session. Each test seeds its own
// Project, so they run in parallel. What only a browser can show: the
// rich-text editor's keyboard, toolbar, link and paste handling against the
// stored contract; the per-field EN / УКР switch; chips (keyboard menu and
// pointer drag); the select and the month picker; Back to projects; and
// the compact action bar (sticky budget, Show message, focus not obscured).
// Interception is limited to aborting a request; nothing fakes a response.
import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
} from "@playwright/test";
import { PROJECT_LIMITS } from "@portfolio/contracts";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  EDITOR_STATE,
  pageAlert,
  readProject,
  seedProject,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import {
  addTechnologies,
  chipNames,
  chooseMonth,
  datePicker,
  expectActionBarLayout,
  expectBlocks,
  field,
  showLocale,
  typeRichText,
} from "@e2e/support/editor";
import { reflowProblems } from "@e2e/support/reflow";
import { paintedColour } from "@e2e/support/states";

test.use({ storageState: EDITOR_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const SAVED = /^Saved \d\d:\d\d$/;

let titles = 0;
const uniqueTitle = (what: string) =>
  `Synthetic ${what} ${Date.now().toString(36)}-${(titles += 1)}`;

const actions = (page: Page) =>
  page.getByRole("region", { name: "Editor actions" });
const saveButton = (page: Page) =>
  actions(page).getByRole("button", { name: /^(Save|Saving…)$/ });
const status = (page: Page) => actions(page).getByRole("status");

async function openEditor(page: Page, id: string) {
  await page.goto(`/projects/edit/?id=${id}`);
  await expect(field(page, "Title EN")).toBeVisible();
}

async function seedAndOpen(
  page: Page,
  request: Parameters<typeof seedProject>[0],
  what: string,
  body: Record<string, unknown> = {},
  governance: Record<string, unknown> = {},
) {
  const seeded = await seedProject(request, {
    body: { title: { en: uniqueTitle(what) }, ...body },
    governance,
  });
  await openEditor(page, seeded.id);
  return seeded;
}

/** Every request the page sends to `/api/`, as it is sent. */
function recordApi(page: Page): Request[] {
  const sent: Request[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) sent.push(request);
  });
  return sent;
}

const toolbar = (page: Page, name: string) =>
  page.getByRole("toolbar", { name: `${name} formatting` });

const t = (text: string, ...marks: unknown[]) =>
  marks.length === 0 ? { type: "text", text } : { type: "text", text, marks };

test.describe("rich text", () => {
  test("toolbar and shortcuts store the formatting exactly, and it loads back", async ({
    page,
    request,
  }) => {
    const watch = await watchPage(page);
    const { id } = await seedAndOpen(page, request, "rich text");
    const summary = field(page, "Summary EN");
    await summary.click();
    await page.keyboard.press("ControlOrMeta+Alt+2");
    await page.keyboard.type("Context");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Plain ");
    await page.keyboard.press("ControlOrMeta+b");
    await page.keyboard.type("bold");
    await page.keyboard.press("ControlOrMeta+b");
    await page.keyboard.type(" and ");
    const tools = toolbar(page, "Summary EN");
    await tools.getByRole("button", { name: "Italic" }).click();
    await expect(tools.getByRole("button", { name: "Italic" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.keyboard.type("italic");
    await tools.getByRole("button", { name: "Italic" }).click();
    await page.keyboard.type(" with ");
    await page.keyboard.press("ControlOrMeta+e");
    await page.keyboard.type("code()");
    await page.keyboard.press("ControlOrMeta+e");
    await page.keyboard.press("Enter");
    // Markdown-style shortcut for a list; Enter twice leaves it.
    await page.keyboard.type("- One");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Two");
    await page.keyboard.press("ControlOrMeta+]");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("After");
    await page.keyboard.press("Enter");
    await tools.getByRole("button", { name: "Code block" }).click();
    await page.keyboard.type("a();");
    await page.keyboard.press("Enter");
    await page.keyboard.type("b();");

    // A link through the popover (Mod+K): a disallowed address is refused.
    const role = field(page, "Role EN");
    await role.click();
    await page.keyboard.type("See ");
    await page.keyboard.press("ControlOrMeta+k");
    const popover = page.getByRole("dialog", { name: "Link" });
    await expect(popover).toBeVisible();
    await expect(popover.getByLabel("Link address")).toBeFocused();
    await popover.getByLabel("Link address").fill("javascript:alert(1)");
    await popover.getByLabel("Link address").press("Enter");
    await expect(
      popover.getByText(
        "Links must start with https:// or mailto: and contain no spaces.",
      ),
    ).toBeVisible();
    await expectNoBlockingViolations(page);
    await popover.getByLabel("Link address").fill("https://example.com/a");
    await popover.getByLabel("Link address").press("Enter");
    await expect(popover).toBeHidden();
    await expect(role).toBeFocused();

    await expect(status(page)).toHaveText("Unsaved changes");
    await saveButton(page).click();
    await expect(status(page)).toHaveText(SAVED);
    const stored = await readProject(request, id);
    expect(stored.body.summary).toEqual({
      en: {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [t("Context")] },
          {
            type: "paragraph",
            content: [
              t("Plain "),
              t("bold", { type: "bold" }),
              t(" and "),
              t("italic", { type: "italic" }),
              t(" with "),
              t("code()", { type: "code" }),
            ],
          },
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [t("One")] },
                  {
                    type: "bulletList",
                    content: [
                      {
                        type: "listItem",
                        content: [{ type: "paragraph", content: [t("Two")] }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
          { type: "paragraph", content: [t("After")] },
          { type: "codeBlock", content: [t("a();\nb();")] },
        ],
      },
    });
    expect(stored.body.role).toEqual({
      en: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              t("See "),
              t("https://example.com/a", {
                type: "link",
                attrs: { href: "https://example.com/a" },
              }),
            ],
          },
        ],
      },
    });

    // Loads back as the same structure, clean.
    await page.reload();
    await expect(summary.locator("h2")).toHaveText("Context");
    await expect(summary.locator("strong")).toHaveText("bold");
    await expect(summary.locator("em")).toHaveText("italic");
    await expect(summary.locator("ul ul li")).toHaveText("Two");
    await expect(summary.locator("pre code")).toHaveText("a();\nb();");
    await expect(role.getByRole("link")).toHaveAttribute(
      "href",
      "https://example.com/a",
    );
    await expect(status(page)).toHaveText("");
    await watch.expectClean();
  });

  test("the editors paint with the form: no later toolbar, no layout shift on load", async ({
    page,
    request,
  }) => {
    const seeded = await seedProject(request, {
      body: {
        title: { en: uniqueTitle("no shift") },
        summary: {
          en: {
            type: "doc",
            content: [{ type: "paragraph", content: [t("Text")] }],
          },
        },
      },
      governance: {},
    });
    await page.addInitScript(() => {
      const record = window as unknown as {
        __toolbarsAtForm?: number;
        __shift: number;
      };
      record.__shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        })[]) {
          if (!entry.hadRecentInput) record.__shift += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
      // The number of toolbars in the DOM update that first shows the form.
      new MutationObserver((_changes, observer) => {
        if (document.getElementById("project-title-en") !== null) {
          record.__toolbarsAtForm =
            document.querySelectorAll('[role="toolbar"]').length;
          observer.disconnect();
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await openEditor(page, seeded.id);
    await expect(toolbar(page, "Key outcomes EN")).toBeVisible();
    const measured = await page.evaluate(() => {
      const record = window as unknown as {
        __toolbarsAtForm?: number;
        __shift: number;
      };
      return { toolbars: record.__toolbarsAtForm, shift: record.__shift };
    });
    // Six rich-text fields (three of the case study, story 14.2), two
    // locales each; a collapsed card mounts none.
    expect(measured).toEqual({ toolbars: 12, shift: 0 });
  });

  test("Tab leaves the field; the toolbar is one stop with named, pressed buttons", async ({
    page,
    request,
  }) => {
    await seedAndOpen(page, request, "tab");
    // The toolbar is there before any interaction.
    await expect(toolbar(page, "Summary EN")).toBeVisible();
    await expect(toolbar(page, "Key outcomes EN")).toBeVisible();
    const summary = field(page, "Summary EN");
    await summary.click();
    await page.keyboard.type("Text");
    await page.keyboard.press("Tab");
    // Out of Summary: the next field's language switch, not an indent.
    await expect(
      page
        .getByRole("group", { name: "Role language" })
        .getByRole("button", { name: "EN" }),
    ).toBeFocused();
    await expectBlocks(summary, ["Text"]);
    await page.keyboard.press("Shift+Tab");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    const tools = toolbar(page, "Summary EN");
    await expect(tools.getByRole("button").first()).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(
      tools.getByRole("button", { name: "H3 heading" }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(
      page
        .getByRole("group", { name: "Summary language" })
        .getByRole("button", { name: "УКР" }),
    ).toBeFocused();
    // The editable area carries the field's name, description and state.
    await expect(summary).toHaveAttribute("aria-multiline", "true");
    await expect(summary).toHaveAccessibleDescription(/Required/);
    await expect(summary).toHaveAttribute("aria-required", "true");
  });

  test("clearing a multi-line code block keeps the text in one paragraph the contract accepts", async ({
    page,
    request,
  }) => {
    const { id } = await seedAndOpen(page, request, "clear code", {
      summary: {
        en: {
          type: "doc",
          content: [{ type: "codeBlock", content: [t("a();\nb();")] }],
        },
      },
    });
    const summary = field(page, "Summary EN");
    await summary.locator("pre").click();
    const tools = toolbar(page, "Summary EN");
    // Lists are unavailable inside a code block.
    await expect(
      tools.getByRole("button", { name: "Bulleted list" }),
    ).toHaveAttribute("aria-disabled", "true");
    await tools.getByRole("button", { name: "Clear formatting" }).click();
    await saveButton(page).click();
    await expect(status(page)).toHaveText(SAVED);
    expect((await readProject(request, id)).body.summary).toEqual({
      en: {
        type: "doc",
        content: [{ type: "paragraph", content: [t("a(); b();")] }],
      },
    });
    // Two list levels are the limit: Indent is unavailable at the second.
    await summary.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("- One");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Two");
    await page.keyboard.press("ControlOrMeta+]");
    await expect(
      tools.getByRole("button", { name: "Indent list item" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  test("every toolbar action has a tooltip on hover and keyboard focus, with its shortcut", async ({
    page,
    request,
  }) => {
    const watch = await watchPage(page);
    await seedAndOpen(page, request, "tooltips");
    const tools = toolbar(page, "Summary EN");
    // The open one: the previous tooltip may still be closing, inert.
    const tooltip = page.locator('[role="tooltip"][data-open="true"]');
    // Hover.
    await tools.getByRole("button", { name: "Bold" }).hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveText(/^Bold(⌘|Ctrl\+)B$/);
    // The name is the button's; the description adds the shortcut only.
    await expect(
      tools.getByRole("button", { name: "Bold" }),
    ).toHaveAccessibleDescription(/^(⌘|Ctrl\+)B$/);
    await tools.getByRole("button", { name: "Clear formatting" }).hover();
    await expect(tooltip).toContainText(
      "Removes bold, italic, code and links, and turns headings, lists and code blocks back into paragraphs.",
    );
    await expectNoBlockingViolations(page);
    // Keyboard focus, then Escape dismisses it.
    await page.mouse.move(0, 0);
    await field(page, "Summary EN").click();
    await page.keyboard.press("Shift+Tab");
    await expect(
      tools.getByRole("button", { name: "H2 heading" }),
    ).toBeFocused();
    await expect(tooltip).toHaveText(/^H2 heading(⌘|Ctrl\+)(⌥|Alt\+)2$/);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(tools.getByRole("button", { name: "Link" })).toBeFocused();
    await expect(tooltip).toHaveText(/^Link(⌘|Ctrl\+)K$/);
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await expect(tools.getByRole("button", { name: "Link" })).toBeFocused();
    await watch.expectClean();
  });

  test("a Save over the API's size limit is refused before sending, with the content kept", async ({
    page,
    request,
  }) => {
    const watch = await watchPage(page);
    const { id, etag } = await seedAndOpen(page, request, "too large");
    const sent: Request[] = [];
    page.on("request", (each) => {
      if (
        each.method() !== "GET" &&
        new URL(each.url()).pathname.startsWith("/api/projects")
      ) {
        sent.push(each);
      }
    });
    const editor = field(page, "Summary EN");
    await editor.click();
    // A valid doc over 1 MiB: 600 links of ~2,000 characters each.
    await editor.evaluate((element) => {
      const links = Array.from(
        { length: 600 },
        (_, index) =>
          `<a href="https://example.com/${index}/${"a".repeat(1990)}">x</a>`,
      ).join("");
      const data = new DataTransfer();
      data.setData("text/html", `<p>${links}</p>`);
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await expect(editor.getByRole("link")).toHaveCount(600);
    await saveButton(page).click();
    const alert = pageAlert(page);
    await expect(alert).toContainText(
      /^Not saved: this project is too large to save at once \(1,\d{3} KB; the limit is 1,024 KB\)\. Shorten the longest texts or remove some links or formatting, then Save again\. Your changes are still here\.$/,
    );
    await expect(alert).toBeFocused();
    expect(sent).toEqual([]);
    await expect(status(page)).toHaveText("Unsaved changes");
    await expect(editor.getByRole("link")).toHaveCount(600);
    // No axe scan here: 600 links of ~2 KB make it too slow for CI, and the
    // alert is the same banner the conflict and failure tests scan.

    // Shortened, the same If-Match saves.
    await typeRichText(page, editor, "Short again");
    const put = page.waitForRequest((each) => each.method() === "PUT");
    await saveButton(page).click();
    expect((await put).headers()["if-match"]).toBe(etag);
    await expect(status(page)).toHaveText(SAVED);
    await expect(alert).toHaveCount(0);
    expect((await readProject(request, id)).body.summary).toEqual({
      en: {
        type: "doc",
        content: [{ type: "paragraph", content: [t("Short again")] }],
      },
    });
    await watch.expectClean();
  });

  test("pasted HTML keeps only what the contract allows and runs nothing", async ({
    page,
    request,
  }) => {
    const watch = await watchPage(page);
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    const { id } = await seedAndOpen(page, request, "paste");
    const editor = field(page, "Key outcomes EN");
    await editor.click();
    await editor.evaluate((element) => {
      const data = new DataTransfer();
      data.setData(
        "text/html",
        '<h1>Big</h1><p><u>under</u> <s>struck</s> <a href="javascript:alert(1)">bad</a> ' +
          '<a href="https://ok.example/">ok</a> \ufeffbom\u202e</p>' +
          "<blockquote>quoted</blockquote><table><tr><td>c1</td><td>c2</td></tr></table>" +
          '<script>alert(2)</script><img src="x" onerror="alert(3)">' +
          '<p style="color:red" class="x">styled</p>',
      );
      data.setData("text/plain", "fallback");
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await saveButton(page).click();
    // The server accepted it: the doc is inside the contract.
    await expect(status(page)).toHaveText(SAVED);
    const stored = JSON.stringify(
      (await readProject(request, id)).body.keyOutcomes,
    );
    for (const absent of [
      "javascript",
      "underline",
      "strike",
      "blockquote",
      "table",
      "script",
      "onerror",
      "color:red",
      "\ufeff",
      "\u202e",
    ]) {
      expect(stored).not.toContain(absent);
    }
    for (const kept of [
      "Big",
      "under",
      "bad",
      "https://ok.example/",
      "quoted",
      "c1",
      "styled",
    ]) {
      expect(stored).toContain(kept);
    }
    expect(dialogs).toEqual([]);
    await watch.expectClean();
  });
});

test("the EN / УКР switch keeps each locale's text and history, sends nothing, and Save sends both", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedAndOpen(page, request, "locales");
  const sent = recordApi(page);
  const en = field(page, "Summary EN");
  const uk = field(page, "Summary УКР");
  await expect(uk).toBeHidden();
  await expect(uk).toHaveAttribute("lang", "uk");
  await expect(en).not.toHaveAttribute("lang");
  const missing = page
    .getByRole("group", { name: "Summary", exact: true })
    .getByText("Ukrainian missing");
  await expect(missing).toBeVisible();

  await en.click();
  await page.keyboard.type("English text");
  await showLocale(page, "Summary", "УКР");
  await expect(en).toBeHidden();
  await uk.click();
  await page.keyboard.type("Український текст");
  await expect(missing).toBeHidden();
  // The requirement follows the shown locale.
  await expect(uk).toHaveAccessibleDescription(/^Optional/);
  await showLocale(page, "Summary", "EN");
  await expectBlocks(en, ["English text"]);
  await expect(en).toHaveAccessibleDescription(/^Required/);
  // Each editor keeps its own history: undo in EN leaves УКР alone.
  await en.click();
  await page.keyboard.press("ControlOrMeta+z");
  await expectBlocks(en, [""]);
  await showLocale(page, "Summary", "УКР");
  await expectBlocks(uk, ["Український текст"]);
  await expect(status(page)).toHaveText("Unsaved changes");
  expect(sent).toEqual([]);

  await showLocale(page, "Summary", "EN");
  await en.click();
  await page.keyboard.type("Both");
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
  expect((await readProject(request, id)).body.summary).toEqual({
    en: { type: "doc", content: [{ type: "paragraph", content: [t("Both")] }] },
    uk: {
      type: "doc",
      content: [{ type: "paragraph", content: [t("Український текст")] }],
    },
  });
  await watch.expectClean();
});

test("technologies: Enter adds without saving, duplicates are refused, remove, reorder by menu and by drag; the order is saved", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedAndOpen(page, request, "chips", {
    technologies: ["TypeScript", "React", "PostgreSQL"],
  });
  const sent = recordApi(page);
  await addTechnologies(page, "Node.js");
  expect(sent).toEqual([]);
  await expect(status(page)).toHaveText("Unsaved changes");
  await expect(field(page, "Add a technology")).toBeFocused();
  await addTechnologies(page, "react");
  await expect(
    page.getByText(
      '"React" is already listed. Names are compared ignoring case.',
    ),
  ).toBeVisible();
  expect(await chipNames(page)).toEqual([
    "TypeScript",
    "React",
    "PostgreSQL",
    "Node.js",
  ]);

  // Keyboard: the chip's menu moves it; focus stays on the moved chip.
  const react = page.getByRole("button", { name: /^React, 2 of 4/ });
  await react.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expectNoBlockingViolations(page);
  await menu.getByRole("menuitem", { name: "Move to end" }).press("Enter");
  await expect(
    page.getByRole("button", { name: /^React, 4 of 4/ }),
  ).toBeFocused();
  // The menu, inside its chip, has faded away.
  await expect(menu).toHaveCount(0);
  expect(await chipNames(page)).toEqual([
    "TypeScript",
    "PostgreSQL",
    "Node.js",
    "React",
  ]);

  // Pointer: drag PostgreSQL before TypeScript.
  const from = await page
    .getByRole("listitem")
    .filter({ hasText: "PostgreSQL" })
    .boundingBox();
  const to = await page
    .getByRole("listitem")
    .filter({ hasText: "TypeScript" })
    .boundingBox();
  if (from === null || to === null) throw new Error("chips not laid out");
  await page.mouse.move(from.x + 8, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(to.x + 4, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(() => chipNames(page))
    .toEqual(["PostgreSQL", "TypeScript", "Node.js", "React"]);
  // dnd kit swallows clicks for 50 ms after a drop (so the drop itself
  // never clicks); a person never clicks again that fast.
  await page.waitForTimeout(100);

  // Remove: focus moves to the next chip.
  await page.getByRole("button", { name: "Remove Node.js" }).click();
  await expect(
    page.getByRole("button", { name: /^React, 3 of 3/ }),
  ).toBeFocused();

  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
  expect((await readProject(request, id)).body.technologies).toEqual([
    "PostgreSQL",
    "TypeScript",
    "React",
  ]);
  await page.reload();
  await expect
    .poll(() => chipNames(page))
    .toEqual(["PostgreSQL", "TypeScript", "React"]);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await reflowProblems(page)).toEqual([]);
  await watch.expectClean();
});

test("the Evidence label select: keyboard, typeahead, Escape, and the Commercial lock", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  // Tall enough that the open list needs no scroll: axe's target-size then
  // checks the list, not targets half under the sticky strip.
  await page.setViewportSize({ width: 1280, height: 2400 });
  const { id } = await seedAndOpen(page, request, "select");
  const select = page.getByRole("combobox", { name: "Evidence label" });
  await expect(select).toHaveText("Not chosen yet");
  await select.focus();
  await page.keyboard.press("ArrowDown");
  const listbox = page.getByRole("listbox");
  await expect(listbox).toBeVisible();
  await expectNoBlockingViolations(page);
  await page.keyboard.press("Escape");
  await expect(listbox).toBeHidden();
  await expect(select).toBeFocused();
  await expect(select).toHaveText("Not chosen yet");
  await expect(status(page)).toHaveText("");

  await page.keyboard.press("Enter");
  await expect(listbox).toBeVisible();
  await page.keyboard.type("co");
  await page.keyboard.press("Enter");
  await expect(listbox).toBeHidden();
  await expect(select).toHaveText("Commercial");
  await expect(select).toBeFocused();
  await expect(
    page.getByText(
      "Always NDA-sensitive — set by the Commercial Evidence Label",
    ),
  ).toBeVisible();
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
  expect((await readProject(request, id)).governance).toEqual({
    evidenceLabel: "commercial",
    ndaSensitive: true,
  });

  // Near the viewport's edge the list stays inside it.
  await page.setViewportSize({ width: 320, height: 640 });
  await select.click();
  const box = await listbox.boundingBox();
  expect(box !== null && box.x >= 0 && box.x + box.width <= 320).toBe(true);
  expect(await reflowProblems(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await watch.expectClean();
});

test("the period picker: keyboard, the year grid, Escape and Clear; Ongoing keeps the end until Save drops it", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedAndOpen(page, request, "period", {
    period: { start: { year: 2019, month: 3 }, end: { year: 2021, month: 6 } },
  });
  const start = datePicker(page, "Start date");
  const end = datePicker(page, "End date");
  await expect(start).toHaveText("March 2019");
  await expect(end).toHaveText("June 2021");

  // Keyboard: the chosen month has focus; arrows move; Enter chooses.
  await start.focus();
  await page.keyboard.press("Enter");
  const popover = page.getByRole("dialog", { name: "Start date" });
  await expect(
    popover.getByRole("button", { name: "March 2019" }),
  ).toBeFocused();
  await expect(
    popover.getByRole("button", { name: "March 2019" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expectNoBlockingViolations(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await expect(
    popover.getByRole("button", { name: "July 2019" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(popover).toBeHidden();
  await expect(start).toBeFocused();
  await expect(start).toHaveText("July 2019");

  // Escape closes without a change.
  await end.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "End date" })).toBeHidden();
  await expect(end).toBeFocused();
  await expect(end).toHaveText("June 2021");

  // The year grid reaches a distant year in a few presses.
  await chooseMonth(page, "End date", 2031, 1);
  await expect(end).toHaveText("January 2031");

  // Ongoing keeps the entered end (said in words) until Save drops it.
  await page.getByLabel("Ongoing").check();
  await expect(end).toHaveCount(0);
  await expect(page.getByText("Ongoing: no end date.")).toBeVisible();
  await expect(
    page.getByText(
      "January 2031 is kept here but not saved while Ongoing is on.",
    ),
  ).toBeVisible();
  await page.getByLabel("Ongoing").uncheck();
  await expect(end).toHaveText("January 2031");
  await page.getByLabel("Ongoing").check();
  await saveButton(page).click();
  await expect(status(page)).toHaveText(SAVED);
  expect((await readProject(request, id)).body.period).toEqual({
    start: { year: 2019, month: 7 },
  });

  // Clear empties the start; Ongoing without a start cannot be saved.
  await start.click();
  await page
    .getByRole("dialog", { name: "Start date" })
    .getByRole("button", { name: "Clear date" })
    .click();
  await expect(start).toHaveText("Choose month and year");
  await saveButton(page).click();
  await expect(start).toBeFocused();
  await expect(start).toHaveAccessibleDescription(
    /Choose the start month and year\./,
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await start.click();
  expect(await reflowProblems(page)).toEqual([]);
  await watch.expectClean();
});

test("a field's label focuses its control from its text, not from the empty space beside it", async ({
  page,
  request,
}) => {
  await seedAndOpen(page, request, "label");
  await page.getByRole("button", { name: "Add evidence" }).click();
  const link = page.getByRole("textbox", { name: "Link", exact: true });
  const label = page.locator("label", { hasText: /^Link$/ });
  await label.scrollIntoViewIfNeeded();
  const [text, input] = await Promise.all([
    label.boundingBox(),
    link.boundingBox(),
  ]);
  if (text === null || input === null) throw new Error("No Link field");
  await page.mouse.click(input.x + input.width / 2, text.y + text.height / 2);
  await expect(link).not.toBeFocused();
  await label.click();
  await expect(link).toBeFocused();
});

test("Back to projects: direct when clean, guarded while unsaved, on mobile too", async ({
  page,
  request,
}) => {
  const watch = await watchPage(page);
  const { id } = await seedAndOpen(page, request, "back link");
  await page.setViewportSize({ width: 360, height: 740 });
  const back = page.getByRole("link", { name: "Back to projects" });
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects");

  await openEditor(page, id);
  const url = page.url();
  await field(page, "Title EN").fill("Synthetic unsaved title");
  const dialog = page.getByRole("dialog", { name: "Leave without saving?" });
  await page.getByRole("link", { name: "Back to projects" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Stay on page" }).click();
  await expect(dialog).toBeHidden();
  expect(page.url()).toBe(url);
  await expect(field(page, "Title EN")).toHaveValue("Synthetic unsaved title");
  await expect(status(page)).toHaveText("Unsaved changes");

  await page.getByRole("link", { name: "Back to projects" }).focus();
  await page.keyboard.press("Enter");
  await dialog.getByRole("button", { name: "Leave and lose changes" }).click();
  await expect(page).toHaveURL(/\/projects\/$/);
  await watch.expectClean();
});

test.describe("the compact action bar", () => {
  test("mobile: sticky at the bottom within the budget, Show message brings a failure into view, focus is never under it", async ({
    page,
    request,
  }) => {
    const watch = await watchPage(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await seedAndOpen(page, request, "mobile bar");
    const bar = actions(page);
    const box = await bar.boundingBox();
    expect(box).not.toBeNull();
    // At the viewport's bottom while the form continues below.
    expect(Math.round(box!.y + box!.height)).toBe(740);
    expect(box!.height).toBeLessThanOrEqual(740 * 0.25);

    // Keyboard focus is scrolled clear of the bar.
    await field(page, "Title EN").focus();
    for (let step = 0; step < 40; step += 1) {
      const focusedId = await page.evaluate(() => document.activeElement?.id);
      if (focusedId === "project-technologies") break;
      await page.keyboard.press("Tab");
    }
    await expect(field(page, "Add a technology")).toBeFocused();
    const focused = await field(page, "Add a technology").boundingBox();
    const barNow = await bar.boundingBox();
    expect(focused!.y + focused!.height).toBeLessThanOrEqual(barNow!.y);

    // A failed Save from the bottom: Show message focuses the alert.
    await page.route("**/api/projects/*", (route) =>
      route.request().method() === "PUT" ? route.abort() : route.continue(),
    );
    await field(page, "Title EN").fill("Synthetic changed");
    await saveButton(page).click();
    await expect(pageAlert(page)).toContainText(
      "Could not save. Your changes are still here.",
    );
    await expect(status(page)).toHaveText("Unsaved changes");
    await bar.getByRole("button", { name: "Show message" }).click();
    await expect(pageAlert(page)).toBeFocused();
    await expect(pageAlert(page)).toBeInViewport();
    await expectNoBlockingViolations(page);
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await reflowProblems(page)).toEqual([]);
    await watch.expectClean();
  });

  test("narrow and desktop: standard buttons with one-line labels, right-aligned, a phone's two rows with the status beside Save", async ({
    page,
    request,
  }) => {
    await seedAndOpen(page, request, "responsive bar");
    for (const width of [320, 360, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expectActionBarLayout(page);
    }
    await field(page, "Title EN").fill("Synthetic responsive change");
    await expect(status(page)).toHaveText("Unsaved changes");
    for (const width of [320, 360, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expectActionBarLayout(page);
    }
    // Narrow, two rows (refinement 2026-12-22): the status beside Save, then
    // Preview and Publish.
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(async () => {
      const [statusBox, previewBox, saveBox] = await Promise.all([
        status(page).boundingBox(),
        actions(page).getByText("Preview", { exact: true }).boundingBox(),
        saveButton(page).boundingBox(),
      ]);
      expect(previewBox!.y).toBeGreaterThanOrEqual(
        saveBox!.y + saveBox!.height,
      );
      const middle = statusBox!.y + statusBox!.height / 2;
      expect(middle).toBeGreaterThan(saveBox!.y);
      expect(middle).toBeLessThan(saveBox!.y + saveBox!.height);
      expect(statusBox!.x + statusBox!.width).toBeLessThanOrEqual(saveBox!.x);
    }).toPass({ timeout: 5_000 });

    // Across 640px the order changes around the focused button, which keeps
    // focus. (From 720px the bar moves to the page's top and is made anew.)
    for (const button of [
      saveButton(page),
      actions(page).getByRole("button", { name: "Preview" }),
    ]) {
      await button.focus();
      for (const width of [667, 390]) {
        await page.setViewportSize({ width, height: 600 });
        await expectActionBarLayout(page);
        await expect(button, `${width}`).toBeFocused();
      }
    }
  });

  test("touch: not sticky while a text field has focus (the on-screen keyboard)", async ({
    browser,
    request,
  }, testInfo) => {
    const context = await browser.newContext({
      storageState: EDITOR_STATE,
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await useOwnClient(page, testInfo.workerIndex);
    await seedAndOpen(page, request, "touch bar");
    const position = () =>
      actions(page).evaluate((element) => getComputedStyle(element).position);
    expect(await position()).toBe("sticky");
    await field(page, "Title EN").focus();
    expect(await position()).toBe("static");
    await field(page, "Title EN").blur();
    expect(await position()).toBe("sticky");
    await context.close();
  });

  test("desktop: a slim strip that stays at the top while scrolling", async ({
    page,
    request,
  }) => {
    await seedAndOpen(page, request, "desktop bar");
    const bar = actions(page);
    expect(
      await bar.evaluate((element) => getComputedStyle(element).position),
    ).toBe("sticky");
    await page.getByLabel("NDA-sensitive content").scrollIntoViewIfNeeded();
    const box = await bar.boundingBox();
    expect(Math.round(box!.y)).toBe(0);
    expect(box!.height).toBeLessThanOrEqual(80);
    await expect(saveButton(page)).toBeInViewport();
  });
});

// ------------------------------------------- maintenance pass (2026-12-16)

test.describe("maintenance pass", () => {
  test("technologies: comma-separated entries add in order; refused ones stay, explained; [Add] needs an entry", async ({
    page,
    request,
  }) => {
    const sent = recordApi(page);
    await seedAndOpen(page, request, "bulk", { technologies: ["React"] });
    const before = sent.length;
    const input = field(page, "Add a technology");
    const add = page.getByRole("button", { name: "Add", exact: true });
    await expect(add).toBeDisabled();
    await input.fill(" ,  , ");
    await expect(add).toBeDisabled();

    const long = "x".repeat(PROJECT_LIMITS.technologyMaxLength + 1);
    await input.fill(`TypeScript, react, Next.js,, TypeScript , ${long}`);
    await expect(add).toBeEnabled();
    await add.click();
    // New ones after the existing chip, in input order; nothing saved.
    await expect
      .poll(() => chipNames(page))
      .toEqual(["React", "TypeScript", "Next.js"]);
    await expect(input).toHaveValue(`react, TypeScript, ${long}`);
    await expect(input).toHaveAccessibleDescription(
      /Already listed \(names are compared ignoring case\): react, TypeScript\. Longer than \d+ characters: x+\./,
    );
    await expect(status(page)).toHaveText("Unsaved changes");
    expect(sent.slice(before).filter((r) => r.method() !== "GET")).toEqual([]);

    // Enter adds too and never submits the form; a single name still works.
    await input.fill("Fastify");
    await input.press("Enter");
    await expect
      .poll(() => chipNames(page))
      .toEqual(["React", "TypeScript", "Next.js", "Fastify"]);
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(add).toBeDisabled();
    expect(sent.slice(before).filter((r) => r.method() !== "GET")).toEqual([]);
  });

  test("Save is unavailable with nothing to save, and again once reverted or saved", async ({
    page,
    request,
  }) => {
    const sent = recordApi(page);
    const seeded = await seedAndOpen(page, request, "save state");
    const title = field(page, "Title EN");
    const original = await title.inputValue();
    await expect(saveButton(page)).toHaveAttribute("aria-disabled", "true");
    await saveButton(page).click({ force: true });
    await saveButton(page).press("Enter");
    expect(sent.filter((r) => r.method() === "PUT")).toEqual([]);

    await title.fill(`${original} changed`);
    await expect(saveButton(page)).not.toHaveAttribute("aria-disabled");
    await title.fill(original);
    await expect(saveButton(page)).toHaveAttribute("aria-disabled", "true");

    await title.fill(`${original} saved`);
    await saveButton(page).click();
    await expect(status(page)).toHaveText(SAVED);
    await expect(saveButton(page)).toHaveAttribute("aria-disabled", "true");
    // Save keeps keyboard focus when it turns unavailable.
    await expect(saveButton(page)).toBeFocused();
    expect((await readProject(request, seeded.id)).body.title).toEqual({
      en: `${original} saved`,
    });

    // A pristine new Project: nothing to save either.
    await page.goto("/projects/edit/");
    await expect(field(page, "Title EN")).toBeVisible();
    await expect(saveButton(page)).toHaveAttribute("aria-disabled", "true");
  });

  test("loading a Project: no indicator when fast; delayed and centred when slow; no placeholder heading", async ({
    page,
    request,
  }) => {
    const seeded = await seedProject(request, {
      body: { title: { en: uniqueTitle("loading") } },
      governance: {},
    });
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(`**/api/projects/${seeded.id}`, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(`/projects/edit/?id=${seeded.id}`);
    const loader = page.locator("[data-page-loading]");
    await expect(loader).toHaveAttribute("data-page-loading", "pending");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);
    await expect(loader).toHaveAttribute("data-page-loading", "revealed");
    await expect(loader.getByRole("status")).toHaveText("Loading project…");
    // Centred in the main area.
    const box = (await loader.boundingBox())!;
    const main = (await page.getByRole("main").boundingBox())!;
    expect(
      Math.abs(box.x + box.width / 2 - (main.x + main.width / 2)),
    ).toBeLessThan(40);
    release();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(loader).toHaveCount(0);
    await page.unroute(`**/api/projects/${seeded.id}`);

    // Fast: never revealed.
    await page.addInitScript(() => {
      const flag = window as unknown as { __revealed?: boolean };
      flag.__revealed = false;
      new MutationObserver(() => {
        if (document.querySelector('[data-page-loading="revealed"]')) {
          flag.__revealed = true;
        }
      }).observe(document, {
        subtree: true,
        childList: true,
        attributes: true,
      });
    });
    await openEditor(page, seeded.id);
    expect(
      await page.evaluate(
        () => (window as unknown as { __revealed: boolean }).__revealed,
      ),
    ).toBe(false);
  });

  test("toolbars start neutral and follow the selection once the editor is used", async ({
    page,
    request,
  }) => {
    await seedAndOpen(page, request, "toolbar", {
      summary: {
        en: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [t("Heading", { type: "bold" })],
            },
          ],
        },
      },
    });
    const tools = toolbar(page, "Summary EN");
    for (const name of ["Bold", "H2 heading"]) {
      await expect(
        tools.getByRole("button", { name, exact: true }),
      ).toHaveAttribute("aria-pressed", "false");
    }
    await field(page, "Summary EN").click();
    await page.keyboard.press("ControlOrMeta+Home");
    for (const name of ["Bold", "H2 heading"]) {
      await expect(
        tools.getByRole("button", { name, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("code: an IDE paste and Code block over lines each make one block, stored as typed", async ({
    page,
    request,
  }) => {
    const { id } = await seedAndOpen(page, request, "code paste");
    const lines = "function a() {\n  return 1;\n\n  // done\n}";
    // An IDE's clipboard: one `white-space: pre` block, a block per line.
    const html =
      '<div style="font-family: Menlo; white-space: pre;"><div><span>function</span><span> a() {</span></div>' +
      "<div><span>  return 1;</span></div><br><div><span>  // done</span></div><div><span>}</span></div></div>";
    const summary = field(page, "Summary EN");
    await summary.click();
    await summary.evaluate(
      (element, [text, markup]) => {
        const data = new DataTransfer();
        data.setData("text/plain", text!);
        data.setData("text/html", markup!);
        element.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: data,
            bubbles: true,
            cancelable: true,
          }),
        );
      },
      [lines, html],
    );
    await expect(summary.locator("pre")).toHaveCount(1);
    const code = summary.locator("pre");
    await expect(code).toHaveCSS("font-size", "13px");
    await expect(code).toHaveCSS("font-weight", "400");

    // Three typed paragraphs, then Code block over all of them: one block.
    const role = field(page, "Role EN");
    await typeRichText(page, role, "one", "  two", "three");
    await page.keyboard.press("ControlOrMeta+a");
    await toolbar(page, "Role EN")
      .getByRole("button", { name: "Code block", exact: true })
      .click();
    await expect(role.locator("pre")).toHaveCount(1);

    await saveButton(page).click();
    await expect(status(page)).toHaveText(SAVED);
    const body = (await readProject(request, id)).body;
    expect(body.summary).toEqual({
      en: {
        type: "doc",
        content: [{ type: "codeBlock", content: [t(lines)] }],
      },
    });
    expect(body.role).toEqual({
      en: {
        type: "doc",
        content: [{ type: "codeBlock", content: [t("one\n  two\nthree")] }],
      },
    });
  });

  // Refinement 2026-12-19: a browser that copies a rendered IDE selection
  // writes `white-space: pre` onto every line it serializes, with no
  // wrapper (the clipboard Chromium and WebKit produced, styles shortened),
  // so each line arrived as its own code block. A run of such lines is one
  // code block, blank lines, a tab and nesting kept; a real <pre>, or any
  // content between, still separates blocks. Saved, reloaded and previewed
  // as one container per block.
  test("code: a browser-copied IDE selection is one code block through save, reload and Preview", async ({
    page,
    request,
  }) => {
    // Publishable apart from the summary, so Preview renders it.
    const text = (value: string) => ({
      en: {
        type: "doc",
        content: [{ type: "paragraph", content: [t(value)] }],
      },
    });
    const { id } = await seedAndOpen(
      page,
      request,
      "copied code",
      {
        role: text("Synthetic role."),
        keyOutcomes: text("Synthetic outcome."),
      },
      { evidenceLabel: "personal" },
    );
    const code = "function a() {\n  if (x) {\n\n\n\treturn 1;\n  }\n}";
    const line = (text: string) =>
      `<div style="color: rgb(0, 0, 0); white-space: pre;"><span>${text}</span></div>`;
    const blank = '<br style="color: rgb(0, 0, 0); white-space: pre;">';
    const html =
      "<meta charset='utf-8'><!--StartFragment-->" +
      [line("function a() {"), line("  if (x) {"), blank, blank]
        .concat([line("\treturn 1;"), line("  }"), line("}")])
        .join("\n") +
      "<p>Then:</p><pre>second();</pre><p>And:</p>" +
      line("third();") +
      "<!--EndFragment-->";
    const summary = field(page, "Summary EN");
    await summary.click();
    await summary.evaluate(
      (element, [text, markup]) => {
        const data = new DataTransfer();
        data.setData("text/plain", text!);
        data.setData("text/html", markup!);
        element.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: data,
            bubbles: true,
            cancelable: true,
          }),
        );
      },
      [code, html],
    );
    const blocks = [code, "second();", "third();"];
    await expect(summary.locator("pre")).toHaveText(blocks);

    await saveButton(page).click();
    await expect(status(page)).toHaveText(SAVED);
    expect((await readProject(request, id)).body.summary).toEqual({
      en: {
        type: "doc",
        content: [
          { type: "codeBlock", content: [t(code)] },
          { type: "paragraph", content: [t("Then:")] },
          { type: "codeBlock", content: [t("second();")] },
          { type: "paragraph", content: [t("And:")] },
          { type: "codeBlock", content: [t("third();")] },
        ],
      },
    });

    await page.reload();
    await expect(field(page, "Summary EN").locator("pre")).toHaveText(blocks);

    await page.goto(`/projects/preview/?id=${id}&locale=en`);
    const rendered = page
      .locator("[data-preview-view]")
      .getByRole("region", { name: "Summary" })
      .locator("pre");
    await expect(rendered).toHaveText(blocks);
    // The text exactly as stored: the blank lines and the tab included.
    expect(await rendered.first().evaluate((el) => el.textContent)).toBe(code);
  });

  // Refinement 2026-12-19: every engine matches :focus-visible on a text
  // field however it got focus, so a click or tap drew the keyboard ring.
  // A press now shows the frame's `ink` edge (the open Select's); typing
  // keeps it; keyboard focus adds the ring; an invalid field keeps its
  // `error` edge and the ring.
  test("text fields: a press shows the ink edge, the keyboard the ring, an invalid field its error", async ({
    page,
    request,
    browser,
  }, testInfo) => {
    const INK = "rgb(235, 236, 232)";
    const ERROR = "rgb(255, 85, 69)";
    await seedAndOpen(page, request, "field states");
    const state = (locator: ReturnType<typeof field>) =>
      locator.evaluate((el) => {
        let frame = el.parentElement;
        while (
          frame &&
          getComputedStyle(frame, "::before").content === "none"
        ) {
          frame = frame.parentElement;
        }
        return {
          outline: getComputedStyle(el).outlineStyle,
          edge: getComputedStyle(frame!, "::before").backgroundColor,
        };
      });

    const title = field(page, "Title EN");
    await title.click();
    expect(await state(title)).toEqual({ outline: "none", edge: INK });
    await page.keyboard.type("x");
    expect(await state(title)).toEqual({ outline: "none", edge: INK });
    // Away and back with the keyboard.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(title).toBeFocused();
    expect(await state(title)).toEqual({ outline: "solid", edge: INK });
    const summary = field(page, "Summary EN");
    await summary.click();
    expect(await state(summary)).toEqual({ outline: "none", edge: INK });

    await title.fill("x".repeat(201));
    await saveButton(page).click();
    await expect(title).toHaveAttribute("aria-invalid", "true");
    await expect(title).toBeFocused();
    expect(await state(title)).toEqual({ outline: "solid", edge: ERROR });

    // A tap, as on a phone.
    const context = await browser.newContext({
      storageState: EDITOR_STATE,
      baseURL: testInfo.project.use.baseURL,
      hasTouch: true,
    });
    const touch = await context.newPage();
    await useOwnClient(touch, testInfo.workerIndex);
    const { id } = await seedProject(request, {
      body: { title: { en: uniqueTitle("field tap") } },
      governance: {},
    });
    await openEditor(touch, id);
    const tapped = field(touch, "Title EN");
    await tapped.tap();
    await expect(tapped).toBeFocused();
    expect(await state(tapped)).toEqual({ outline: "none", edge: INK });
    await context.close();
  });

  test("the Ongoing checkbox toggles on its box and label only", async ({
    page,
    request,
  }) => {
    await seedAndOpen(page, request, "checkbox");
    const box = page.getByLabel("Ongoing");
    const label = page.locator("label").filter({ has: box });
    await label.scrollIntoViewIfNeeded();
    const row = (await label.boundingBox())!;
    const parent = (await label.locator("..").boundingBox())!;
    expect(row.width).toBeLessThan(parent.width / 2);
    await page.mouse.click(row.x + row.width + 40, row.y + row.height / 2);
    await expect(box).not.toBeChecked();
    // On the label's text (the native input covers the row by design).
    const text = (await label
      .getByText("Ongoing", { exact: true })
      .boundingBox())!;
    await page.mouse.click(text.x + text.width / 2, text.y + text.height / 2);
    await expect(box).toBeChecked();
  });

  test("hover styling needs a hovering pointer; the chip's remove hover keeps its chamfer", async ({
    page,
    request,
    browser,
  }) => {
    const seeded = await seedAndOpen(page, request, "hover", {
      technologies: ["React"],
    });
    const remove = page.getByRole("button", { name: "Remove React" });
    const colour = (button: Locator) => paintedColour(button, "color");
    await remove.hover();
    await expect.poll(() => colour(remove)).toBe("rgb(255, 85, 69)");
    const tint = await remove.evaluate(
      (element) => getComputedStyle(element, "::before").clipPath,
    );
    expect(tint).toContain("polygon");
    await page.mouse.move(0, 0);
    await expect.poll(() => colour(remove)).not.toBe("rgb(255, 85, 69)");

    // A touch screen: no hover style, so nothing stays after a tap.
    const touch = await browser.newContext({
      storageState: EDITOR_STATE,
      hasTouch: true,
      isMobile: true,
      viewport: { width: 820, height: 1180 },
    });
    const tablet = await touch.newPage();
    await useOwnClient(tablet, 7);
    await openEditor(tablet, seeded.id);
    const name = tablet.getByRole("button", { name: /^React, 1 of 1/ });
    await name.hover();
    await expect(name).toHaveCSS("--hover", "0");
    const removeTouch = tablet.getByRole("button", { name: "Remove React" });
    await removeTouch.hover();
    expect(await colour(removeTouch)).not.toBe("rgb(255, 85, 69)");
    await touch.close();
  });

  test("tooltips draw their cut edges", async ({ page, request }) => {
    await seedAndOpen(page, request, "tooltip");
    await toolbar(page, "Summary EN")
      .getByRole("button", { name: "Bold", exact: true })
      .hover();
    const tip = page.getByRole("tooltip");
    await expect(tip).toBeVisible();
    const image = await tip.evaluate(
      (element) => getComputedStyle(element).backgroundImage,
    );
    expect(image.match(/linear-gradient/g)).toHaveLength(2);
  });

  test("programmatic focus shows the ring for keyboard use only", async ({
    page,
    request,
  }) => {
    await seedAndOpen(page, request, "focus");
    const nav = page.getByRole("navigation", { name: "CMS" });
    const projects = nav.getByRole("link", { name: "Projects" });
    const dialog = page.getByRole("dialog");
    const stay = dialog.getByRole("button", { name: "Stay on page" });

    // Pointer: the dialog's safe action has focus, without the ring.
    await typeRichText(page, field(page, "Summary EN"), "Changed");
    await projects.click();
    await expect(stay).toBeFocused();
    await expect(stay).toHaveCSS("outline-style", "none");
    await stay.click();

    // Keyboard: the ring shows.
    await projects.focus();
    await page.keyboard.press("Enter");
    await expect(stay).toBeFocused();
    await expect(stay).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    // After leaving by keyboard, the Projects heading has focus and the ring.
    const heading = page.getByRole("heading", { level: 1, name: "Projects" });
    await expect(heading).toBeFocused();
    await expect(heading).toHaveCSS("outline-style", "solid");

    // By pointer, the editor's heading takes focus without it.
    await page.getByRole("link", { name: /^Synthetic focus/ }).click();
    const editorHeading = page.getByRole("heading", { level: 1 });
    await expect(editorHeading).toBeFocused();
    await expect(editorHeading).toHaveCSS("outline-style", "none");
  });
});
