// The editor's states in Light, and Preview's own theme (story 17.1), on the
// editor server with the shared session. Each test seeds its own Project.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { tokens } from "@portfolio/public-ui/tokens";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  EDITOR_STATE,
  seedProject,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import { field } from "@e2e/support/editor";
import { previewBar, previewUrl, previewView } from "@e2e/support/preview";
import { reflowProblems } from "@e2e/support/reflow";
import { paintedColour } from "@e2e/support/states";
import {
  expectTheme,
  GROUND,
  otherTheme,
  rgb,
  sampleGround,
  storedTheme,
  storeTheme,
  type Theme,
} from "@e2e/support/theme";

test.use({ storageState: EDITOR_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

let count = 0;
async function seed(request: Parameters<typeof seedProject>[0]) {
  const title = `Synthetic theme ${Date.now().toString(36)} ${(count += 1)}`;
  const { id } = await seedProject(request, {
    body: {
      title: { en: title, uk: "Синтетична тема" },
      summary: { en: doc("Synthetic summary."), uk: doc("Огляд.") },
      role: { en: doc("Synthetic role."), uk: doc("Роль.") },
      keyOutcomes: { en: doc("Synthetic outcome."), uk: doc("Результат.") },
    },
    governance: { evidenceLabel: "personal" },
  });
  return { id, title };
}

const background = (locator: Locator, pseudo?: string) =>
  paintedColour(locator, "backgroundColor", pseudo);

test("Light: keyboard focus, and hover, press and pressed states that show", async ({
  page,
  request,
}) => {
  const { id, title } = await seed(request);
  await storeTheme(page, "light");
  // Hover without its 120ms ease.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/projects/edit/?id=${id}`);
  await expect(field(page, "Title EN")).toHaveValue(title);
  await expectTheme(page, "light");

  // A field's edge: a hairline at rest, 2px of the ring's colour after a
  // click, without the ring (`ink` on a hairline does not show in Light).
  const EDGE = rgb(tokens.colors["light-focus"]);
  const frame = field(page, "Title EN").locator("..");
  const width = (locator: Locator) =>
    locator.evaluate((el) => getComputedStyle(el, "::after").top);
  expect(await width(frame)).toBe("1px");
  await field(page, "Title EN").click();
  await expect(field(page, "Title EN")).toHaveCSS("outline-style", "none");
  expect(await background(frame, "::before")).toBe(EDGE);
  expect(await width(frame)).toBe("2px");

  // The keyboard adds the ring.
  await field(page, "Title EN").focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(field(page, "Title EN")).toBeFocused();
  await expect(field(page, "Title EN")).toHaveCSS(
    "outline",
    `${rgb(tokens.colors["light-focus"])} solid 3px`,
  );

  // A toolbar tool: at rest, hovered, then pressed (an ink fill).
  await field(page, "Summary EN").click();
  const bold = page.getByRole("button", { name: /^Bold/ }).first();
  const rest = await background(bold);
  await bold.hover();
  const hover = await background(bold);
  expect(hover).not.toBe(rest);
  await bold.click();
  await page.mouse.move(0, 0);
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  expect(await background(bold)).toBe(rgb(tokens.colors["light-ink"]));

  // A select: its edge at rest, hovered, then open.
  const select = page.getByRole("combobox", { name: "Evidence label" });
  const edge = await background(select, "::before");
  await select.hover();
  const hovered = await background(select, "::before");
  expect(hovered).not.toBe(edge);
  expect(await width(select)).toBe("2px");
  await select.click();
  expect(await background(select, "::before")).toBe(EDGE);
  expect(await width(select)).toBe("2px");
});

/** The previewed page's theme and ground, and the bar's, always Dark. */
async function expectPreview(page: Page, theme: Theme, cms: Theme) {
  await expect(previewView(page)).toHaveAttribute("data-theme", theme);
  await expect(previewView(page)).toHaveCSS("background-color", GROUND[theme]);
  await expect(previewBar(page)).toHaveCSS(
    "background-color",
    rgb(tokens.colors["dark-band"]),
  );
  await expectTheme(page, cms);
  await expect(
    previewView(page).getByRole("banner").locator("button[aria-pressed]"),
  ).toHaveAttribute("aria-pressed", String(theme === "dark"));
}

const option = (page: Page, group: "Theme" | "Language", name: string) =>
  previewBar(page)
    .getByRole("group", { name: group })
    .getByRole("button", { name, exact: true });

for (const cms of ["dark", "light"] as const) {
  const theme = cms === "dark" ? "light" : "dark";
  test(`Preview shows the ${theme} page in a ${cms} CMS: chosen in the bar or the page's own header, kept by every Language Switch, never stored`, async ({
    page,
    request,
  }) => {
    const watch = await watchPage(page);
    const { id, title } = await seed(request);
    await storeTheme(page, cms);
    const loads: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/projects/"))
        loads.push(r.url());
    });
    // An address that names no theme is Dark, whatever the CMS's is.
    await page.goto(previewUrl(id));
    const heading = previewView(page).getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(title);
    await expectPreview(page, "dark", cms);

    // The bar's Theme group, by keyboard: in place, focus kept.
    await option(page, "Theme", "Light").focus();
    await page.keyboard.press("Enter");
    await expectPreview(page, "light", cms);
    await expect(page).toHaveURL(/&theme=light$/);
    await expect(option(page, "Theme", "Light")).toBeFocused();
    await expect(option(page, "Theme", "Light")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(option(page, "Theme", "Dark")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    // The bar's Language group.
    await option(page, "Language", "УКР").click();
    await expect(heading).toHaveText("Синтетична тема");
    await expect(option(page, "Language", "УКР")).toBeFocused();
    await expect(previewView(page)).toHaveAttribute("lang", "uk");
    await expect(page).toHaveURL(/&locale=uk&theme=light$/);
    expect(loads, "one load for every view").toHaveLength(1);

    // The previewed header's own two switches.
    const banner = previewView(page).getByRole("banner");
    await banner.getByRole("link", { name: /^EN/ }).click();
    await expect(heading).toHaveText(title);
    await expectPreview(page, "light", cms);
    if (theme === "dark") {
      await banner.getByRole("button", { name: "Dark theme" }).click();
      await expect(page).toHaveURL(/&locale=en$/);
    }
    await expectPreview(page, theme, cms);
    await expectNoBlockingViolations(page);
    expect(await storedTheme(page)).toBe(cms);
    await watch.expectClean();

    // Back in the CMS, its own theme.
    await previewBar(page)
      .getByRole("link", { name: "Back to editor" })
      .click();
    await expect(field(page, "Title EN")).toHaveValue(title);
    await expectTheme(page, cms);
  });
}

for (const cms of ["light", "dark"] as const) {
  test(`every Preview opened from an editor starts in the ${cms} CMS's theme, whatever the last one showed (story 14.2)`, async ({
    page,
    request,
  }) => {
    const other = otherTheme(cms);
    const name = { dark: "Dark", light: "Light" };
    const { id } = await seedProject(request, {
      body: {
        title: { en: "Synthetic start", uk: "Синтетичний початок" },
        summary: { en: doc("Summary."), uk: doc("Огляд.") },
        role: { en: doc("Role."), uk: doc("Роль.") },
        keyOutcomes: { en: doc("Outcome."), uk: doc("Результат.") },
        adrs: [
          {
            id: "cccccccc-0000-4000-8000-000000000001",
            title: { en: "Synthetic record" },
            date: "2026-12-22",
            context: { en: doc("Context.") },
            decision: { en: doc("Decision.") },
            alternatives: { en: doc("Alternatives.") },
            consequences: { en: doc("Consequences.") },
          },
        ],
      },
      governance: { evidenceLabel: "personal" },
    });
    await storeTheme(page, cms);
    await page.goto(`/projects/edit/?id=${id}`);
    const open = page.getByRole("link", { name: "Preview", exact: true });
    await open.click();
    await expectPreview(page, cms, cms);

    // Another theme for this Preview, kept through the Locale and an ADR.
    await option(page, "Theme", name[other]).click();
    await option(page, "Language", "УКР").click();
    await previewView(page)
      .getByRole("link", { name: /^ADR-001 Synthetic record/ })
      .click();
    const heading = previewView(page).getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Synthetic record");
    await expectPreview(page, other, cms);
    // On the ADR too, the bar changes the view and not the page.
    await option(page, "Language", "EN").click();
    await expect(heading).toHaveText("Synthetic record");
    await expect(page).toHaveURL(
      other === "light" ? /&locale=en&adr=1&theme=light$/ : /&locale=en&adr=1$/,
    );
    await previewView(page)
      .getByRole("navigation", { name: "Decision records" })
      .getByRole("link", { name: /^Back to project/ })
      .click();
    await expect(heading).toHaveText("Synthetic start");
    await expectPreview(page, other, cms);

    // Back in the editor: the CMS's theme again, by [Save and preview] too.
    const back = previewBar(page).getByRole("link", { name: "Back to editor" });
    await back.click();
    await expectTheme(page, cms);
    await open.click();
    await expectPreview(page, cms, cms);
    await option(page, "Theme", name[other]).click();
    await back.click();
    await field(page, "Title EN").fill("Synthetic start, edited");
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await page.getByRole("button", { name: "Save and preview" }).click();
    await expect(heading).toHaveText("Synthetic start, edited");
    await expectPreview(page, cms, cms);
    expect(await storedTheme(page)).toBe(cms);
  });
}

test("[Save and preview] opens in the CMS's theme of that moment, not of the press (story 14.2)", async ({
  page,
  request,
}) => {
  const { id } = await seed(request);
  await storeTheme(page, "dark");
  await page.goto(`/projects/edit/?id=${id}`);
  await field(page, "Title EN").fill("Synthetic held save");
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/projects/*", async (route) => {
    if (route.request().method() === "PUT") await held;
    await route.continue();
  });
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await page.getByRole("button", { name: "Save and preview" }).click();
  await page.getByRole("button", { name: "Dark theme", exact: true }).click();
  await expectTheme(page, "light");
  release();
  await expect(previewView(page).getByRole("heading", { level: 1 })).toHaveText(
    "Synthetic held save",
  );
  await expectPreview(page, "light", "light");
});

test("in both themes a secondary button on a raised plate shows the plate, not the page ground (story 14.2)", async ({
  page,
  request,
}) => {
  const { id } = await seed(request);
  await page.goto(`/projects/edit/?id=${id}`);
  await field(page, "Title EN").fill("Synthetic unsaved");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Save before previewing?" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  for (const theme of ["dark", "light"] as const) {
    await page.evaluate(
      (value) => document.documentElement.setAttribute("data-theme", value),
      theme,
    );
    expect(await background(cancel, "::after")).toBe(await background(dialog));
  }
});

test("first paint of a Preview in the other theme: only the CMS's ground on the document, through loading, to the shown page", async ({
  page,
  request,
}) => {
  const { id } = await seed(request);
  const grounds = await sampleGround(page);
  for (const cms of ["light", "dark"] as const) {
    const previewed = otherTheme(cms);
    // Held, so the loading state is painted too.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/projects/*/preview", async (route) => {
      await held;
      await route.continue();
    });
    await page.emulateMedia({ colorScheme: cms });
    await page.goto(previewUrl(id, { theme: previewed }));
    await expect(page.locator("[data-page-loading]")).toHaveAttribute(
      "data-page-loading",
      "revealed",
    );
    expect(await grounds(), `${cms} CMS, loading`).toEqual([GROUND[cms]]);
    release();
    await expect(previewView(page)).toHaveCSS(
      "background-color",
      GROUND[previewed],
    );
    expect(await grounds(), `${cms} CMS, shown`).toEqual([GROUND[cms]]);
    await page.unroute("**/api/projects/*/preview");
  }
});

test("an unknown theme previews Dark", async ({ page, request }) => {
  const { id } = await seed(request);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`${previewUrl(id)}&theme=blue`);
  await expectPreview(page, "dark", "light");
});

test("on a phone the options sit under [View options], in the flow; Escape closes them", async ({
  page,
  request,
}) => {
  const { id, title } = await seed(request);
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 640 });
    await page.goto(previewUrl(id));
    await expect(
      previewView(page).getByRole("heading", { level: 1 }),
    ).toHaveText(title);
    const trigger = previewBar(page).getByRole("button", {
      name: "View options",
    });
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(option(page, "Theme", "Light")).toHaveCount(0);
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    for (const [group, name] of [
      ["Theme", "Dark"],
      ["Theme", "Light"],
      ["Language", "EN"],
      ["Language", "УКР"],
    ] as const) {
      const box = (await option(page, group, name).boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    const bar = (await previewBar(page).boundingBox())!;
    const header = (await previewView(page).getByRole("banner").boundingBox())!;
    expect(header.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(await reflowProblems(page)).toEqual([]);
    await option(page, "Theme", "Light").click();
    await expectPreview(page, "light", "dark");
    await expect(option(page, "Theme", "Light")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
  }
});
