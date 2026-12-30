// The signed-in shell and the Project list (story 8.1), on the seeded
// server with the shared session (auth.setup.ts): the four Content States,
// the state explainer (with the publication statuses, story 9.12, and the removal ones, 12.1), `/` → `/projects/`, a reload, the stacked rows below
// 720px, axe and no CSP violation.
import { expect, type Locator, test } from "@playwright/test";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import {
  OWNER_STATE,
  expectCentredLoadError,
  pageAlert,
  SEEDED_ROWS,
  useOwnClient,
  watchPage,
} from "@e2e/support/cms";
import { reflowProblems } from "@e2e/support/reflow";

test.use({ storageState: OWNER_STATE });

test.beforeEach(async ({ page }, testInfo) => {
  await useOwnClient(page, testInfo.workerIndex);
});

const EXPLANATIONS = [
  ["Draft", "Never published. Only you can see it."],
  [
    "Published",
    "Your saved version is the published version. The status beside it says whether the public site shows it yet.",
  ],
  [
    "Published with Pending Changes",
    "Published, but your saved edits are not published yet.",
  ],
  [
    "Unpublished",
    "Withdrawn in the CMS. Cached copies can stay public for up to about two weeks. Kept so you can publish again.",
  ],
  // The publication statuses (story 9.12).
  ["Live", "The public site shows the published version."],
  [
    "Deploying",
    "Your published revision is saved. The public site still shows the previous version until the deployment finishes.",
  ],
  [
    "Not yet deployed",
    "Your published revision is saved, but no site deployment has started. The public site still shows the previous version.",
  ],
  [
    "Deployment failed",
    "The site deployment failed. The public site still shows the previous version and your published revision is kept.",
  ],
  ["Status unavailable", "The CMS cannot check the public site right now."],
  // The removal statuses (story 12.1).
  [
    "Removal requested — still publicly reachable",
    "Nothing has confirmed yet that its pages are gone. The status says what is missing. The check runs only while the Projects list or an editor is open in the foreground.",
  ],
  [
    "Removal check passed",
    "Every checked public address returned not-found, asked from one place. Elsewhere, cached copies can stay public for up to about two weeks.",
  ],
  [
    "Removal failed — act now",
    "Its pages may still be publicly reachable. Follow the emergency takedown procedure now.",
  ],
] as const;

test("lists each seeded Project with its Content State", async ({ page }) => {
  const watch = await watchPage(page);
  await page.goto("/projects/");
  await expect(page).toHaveTitle("Portfolio CMS");
  const nav = page.getByRole("navigation", { name: "CMS" });
  await expect(nav.getByRole("link", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects");

  const rows = page.getByRole("row");
  await expect(rows).toHaveCount(SEEDED_ROWS.length + 1);
  for (const { title, state } of SEEDED_ROWS) {
    const row = page.getByRole("row", { name: new RegExp(`^${title}`) });
    await expect(row.getByText(state, { exact: true })).toBeVisible();
  }
  const published = page.getByRole("row", {
    name: /^Sample published project/,
  });
  await expect(published).toContainText("Not edited since publishing");
  await expect(page.locator("tbody time")).toHaveCount(3);
  // Story 18.2: what each row's own content lacks in Ukrainian.
  const all = "Title, Summary, Role, Key outcomes";
  const cell = (title: string) =>
    page
      .getByRole("row", { name: new RegExp(`^${title}`) })
      .getByRole("cell")
      .nth(1);
  await expect(cell("Sample published project")).toContainText(
    `4 missing ${all}`,
  );
  await expect(cell("Sample project with pending changes")).toContainText(
    `Pending Changes: 4 missing ${all}`,
  );

  const toggle = page.getByRole("button", { name: "What the states mean" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const terms = page.locator("dl dt");
  const details = page.locator("dl dd");
  await expect(terms).toHaveText(EXPLANATIONS.map(([label]) => label));
  await expect(details).toHaveText(EXPLANATIONS.map(([, text]) => text));
  await expectNoBlockingViolations(page);
  await watch.expectClean();
});

test("`/` moves to `/projects/` by client navigation, and a reload stays signed in", async ({
  page,
}) => {
  const watch = await watchPage(page);
  const documents: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "document") documents.push(request.url());
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects");
  expect(documents, "one document: a client navigation").toHaveLength(1);
  await expect(page.getByRole("table")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("table")).toBeVisible();
  await watch.expectClean();
});

test("stacks each row as labelled pairs in a narrow list, reflowing at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/projects/");
  const row = page.getByRole("row", { name: /^Sample published project/ });
  await expect(row).toBeVisible();
  // The table semantics survive the stacked layout.
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("columnheader")).toHaveText([
    "Title",
    "State",
    "Ukrainian",
    "Last saved",
  ]);
  await expect(row.getByText("State", { exact: true })).toBeVisible();
  await expect(row.getByText("Last saved", { exact: true })).toBeVisible();
  await expect(row.getByText("Ukrainian", { exact: true })).toBeVisible();
  for (const width of [360, 900, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    expect(await reflowProblems(page), `${width}px`).toEqual([]);
    await expect(page.getByRole("columnheader")).toHaveCount(4);
  }

  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("button", { name: "What the states mean" }).click();
  expect(await reflowProblems(page)).toEqual([]);
});

test("the skip link is first and moves to the main content", async ({
  page,
}) => {
  await page.goto("/projects/");
  await expect(page.getByRole("table")).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("a list that cannot load says so, and Try again recovers", async ({
  page,
}) => {
  const watch = await watchPage(page);
  // A network failure: aborted, the only kind of interception here.
  await page.route("**/api/projects", (route) => route.abort());
  await page.goto("/projects/");
  await expect(pageAlert(page)).toHaveText("Could not load projects.");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  // Centred below the heading, which stays with the shell and its nav.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects");
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await expectCentredLoadError(page, 2);
    expect(await reflowProblems(page), `${width}px`).toEqual([]);
  }
  await expectNoBlockingViolations(page);

  await page.unroute("**/api/projects");
  await retry.click();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(pageAlert(page)).toHaveCount(0);
  await watch.expectClean();
});

test("New project shares the heading's row from bp-medium, right-aligned and centred, and stacks below", async ({
  page,
}) => {
  const watch = await watchPage(page);
  await page.goto("/projects/");
  const heading = page.getByRole("heading", { level: 1, name: "Projects" });
  const button = page.getByRole("link", { name: "New project" });
  await expect(button).toBeVisible();
  const box = async (part: typeof heading) => {
    const found = await part.boundingBox();
    expect(found).not.toBeNull();
    return found!;
  };
  // The content container: the heading's row spans it.
  const contentRight = () =>
    heading.evaluate(
      (element) => element.parentElement!.getBoundingClientRect().right,
    );

  for (const width of [1280, 720]) {
    await page.setViewportSize({ width, height: 800 });
    const [h, b] = [await box(heading), await box(button)];
    const middle = (r: { y: number; height: number }) => r.y + r.height / 2;
    expect(
      Math.abs(middle(h) - middle(b)),
      `${width}px: centred`,
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(b.x + b.width - (await contentRight())),
      `${width}px: right edge`,
    ).toBeLessThanOrEqual(1);
    expect(b.x, `${width}px: same row`).toBeGreaterThan(h.x);
  }
  for (const width of [719, 360]) {
    await page.setViewportSize({ width, height: 800 });
    const [h, b] = [await box(heading), await box(button)];
    expect(b.y, `${width}px: stacked`).toBeGreaterThanOrEqual(h.y + h.height);
    expect(Math.abs(b.x - h.x), `${width}px: left-aligned`).toBeLessThanOrEqual(
      1,
    );
    expect(await reflowProblems(page), `${width}px`).toEqual([]);
  }
  await watch.expectClean();
});

for (const width of [1440, 360]) {
  test(`at ${width}px a row opens its editor from anywhere in it, with one tab stop (story 20.3)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const place of [0.02, 0.5, 0.98]) {
      await page.goto("/projects/");
      const row = page.locator("tbody tr").first();
      await expect(row.getByRole("link")).toHaveCount(1);
      const href = (await row.getByRole("link").getAttribute("href"))!;
      const box = (await row.boundingBox())!;
      await page.mouse.click(
        box.x + box.width * place,
        box.y + box.height * 0.8,
      );
      await expect(page).toHaveURL(href);
    }
    await page.goto("/projects/");
    const link = page.locator("tbody tr").first().getByRole("link");
    await page.getByRole("button", { name: "What the states mean" }).focus();
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    // The focus rails are the row's own separators, exactly as wide.
    const [rails, row] = await Promise.all([
      link.evaluate((element) => {
        const style = getComputedStyle(element, "::after");
        return {
          above: `${style.borderTopStyle} ${style.borderTopWidth}`,
          below: `${style.borderBottomStyle} ${style.borderBottomWidth}`,
          width: Math.round(parseFloat(style.width)),
        };
      }),
      page.locator("tbody tr").first().boundingBox(),
    ]);
    expect(rails).toEqual({
      above: "solid 2px",
      below: "solid 2px",
      width: Math.round(row!.width),
    });
    await expect(link).toHaveCSS("text-decoration-line", "none");
    // The content keeps the row's inset, under its heading in the table.
    const start = (await link.boundingBox())!.x - row!.x;
    expect(start).toBeCloseTo(16, 0);
    if (width === 1440) {
      const headings = page.locator("thead th");
      const cells = page.locator("tbody tr").first().locator("th, td");
      const textStart = (cell: Locator) =>
        cell.evaluate(
          (element) =>
            element.getBoundingClientRect().left +
            parseFloat(getComputedStyle(element).paddingLeft),
        );
      for (let column = 0; column < 4; column += 1) {
        expect(await textStart(headings.nth(column))).toBeCloseTo(
          await textStart(cells.nth(column)),
          1,
        );
      }
    }
    await page.keyboard.press("Tab");
    await expect(
      page.locator("tbody tr").nth(1).getByRole("link"),
    ).toBeFocused();
  });
}
