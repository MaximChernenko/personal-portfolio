// Tracer Project page built from the fixture export (story 6.1: R2, R14).
// Runs on site-chromium, site-firefox and site-webkit against the built site;
// the shell, axe, fonts and motion checks run on it through PAGES.
import { readdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { type RichText, routePath } from "@portfolio/contracts";
import { PROJECT, SITE_EXPORT } from "./pages";

const PAGE = PROJECT.locales.en;
const PATH = routePath(PAGE.route);
const WORK_OUT = path.resolve(__dirname, "../../apps/site/out/en/work");

function paragraphs(doc: RichText): string[] {
  return doc.content.flatMap((p) => (p.content ? [p.content[0].text] : []));
}

const SECTIONS = [
  ["Summary", PAGE.summary],
  ["Role", PAGE.role],
  ["Key outcomes", PAGE.keyOutcomes],
] as const;

test.describe("with JavaScript disabled (criterion 4)", () => {
  test.use({ javaScriptEnabled: false });

  test("shows the title, summary, role and key outcomes", async ({ page }) => {
    await page.goto(PATH);
    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", { level: 1, name: PAGE.title }),
    ).toBeVisible();
    for (const [heading, body] of SECTIONS) {
      const section = main.getByRole("region", { name: heading });
      await expect(
        section.getByRole("heading", { level: 2, name: heading }),
      ).toBeVisible();
      // Empty paragraphs are not rendered: one <p> per text paragraph.
      await expect(section.locator("p")).toHaveText(paragraphs(body));
    }
  });

  test("does not render the Evidence Label, technologies or period", async ({
    page,
  }) => {
    await page.goto(PATH);
    const text = await page.locator("body").innerText();
    expect(PROJECT.technologies.length).toBeGreaterThan(0);
    for (const technology of PROJECT.technologies) {
      expect(text).not.toContain(technology);
    }
    expect(PROJECT.period).toBeDefined();
    expect(text).not.toContain(String(PROJECT.period!.start.year));
    expect(text).not.toMatch(new RegExp(`\\b${PROJECT.evidenceLabel}\\b`, "i"));
  });
});

test("loads without fetch, XHR or cross-origin requests (criterion 1)", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const requests: { url: string; type: string }[] = [];
  page.on("request", (request) =>
    requests.push({ url: request.url(), type: request.resourceType() }),
  );
  await page.goto(PATH, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(PAGE.title);

  expect(
    requests.filter((r) => r.type === "fetch" || r.type === "xhr"),
    "fetch and XHR requests",
  ).toEqual([]);
  expect(
    requests.filter(
      (r) => /^https?:/.test(r.url) && new URL(r.url).origin !== origin,
    ),
    "cross-origin requests",
  ).toEqual([]);
});

test("only the fixture's slugs have pages (criterion 3)", async ({
  request,
}) => {
  const response = await request.get("/en/work/not-in-fixture/");
  expect(response.status()).toBe(404);

  const built = readdirSync(WORK_OUT, { withFileTypes: true })
    .map((entry) => entry.name)
    .sort();
  expect(built).toEqual(SITE_EXPORT.projects.map((p) => p.slug).sort());
});
