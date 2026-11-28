// Page-agnostic smoke checks shared by every app's page specs. Page-specific
// expectations belong in the app's own spec file, never here.
import { expect, type Page } from "@playwright/test";
import { captureCsp } from "./csp";

export async function expectHealthyPage(
  page: Page,
  path: string,
): Promise<void> {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const response = await page.goto(path, { waitUntil: "load" });

  expect(response?.status(), `HTTP status of ${path}`).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", /\S/);
  expect((await page.title()).trim(), "document title").not.toBe("");
  await expect(page.getByRole("main")).toHaveCount(1);
  expect(pageErrors, "uncaught page errors").toEqual([]);
}

/** Resolves once React has hydrated the page's `main`. */
export async function hydrated(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const main = document.querySelector("main");
    return (
      main !== null &&
      Object.keys(main).some((key) => key.startsWith("__reactFiber$"))
    );
  });
}

// The browser's own network log of a document's intended 404 status
// (Chromium and WebKit; Firefox logs nothing). SP-F3 Owner decision D2.
const OWN_404_LOG =
  /^Failed to load resource: the server responded with a status of 404 \(Not Found\)$/;

/**
 * A not-found URL on a static site (story 6.6, R15): status 404, the not-found
 * body in the expected document language, no page error, no CSP violation
 * under the emulated CSP, and the requested URL kept after hydration. The
 * only console message ignored is the browser's log of this document's own
 * 404 status (SP-F3 D2); every other console error fails.
 */
export async function expectHealthyNotFound(
  page: Page,
  path: string,
  lang: string,
): Promise<void> {
  const csp = await captureCsp(page);
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const at = message.location().url;
    // Only the main document's request: its path is the requested one.
    const own =
      OWN_404_LOG.test(message.text()) &&
      at !== "" &&
      new URL(at).pathname === new URL(path, at).pathname;
    if (!own) consoleErrors.push(`${message.text()} @ ${at}`);
  });

  const response = await page.goto(path, { waitUntil: "load" });
  expect(response?.status(), `HTTP status of ${path}`).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect((await page.title()).trim(), "document title").not.toBe("");

  await hydrated(page);
  const requested = new URL(path, page.url());
  expect(new URL(page.url()).pathname, "URL after hydration").toBe(
    requested.pathname,
  );
  expect(await csp.delivered(), "emulated meta CSP").toBe(true);
  expect(await csp.violations(), "CSP violations").toEqual([]);
  expect(pageErrors, "uncaught page errors").toEqual([]);
  expect(consoleErrors, "console errors besides the own 404 log").toEqual([]);
}
