// Page-agnostic smoke checks shared by every app's page specs. Page-specific
// expectations belong in the app's own spec file, never here.
import { expect, type Page } from "@playwright/test";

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
