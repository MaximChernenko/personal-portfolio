// Localized not-found pages (story 6.6, R15, AD-12, SP-F3 D1 and D2) against
// the export under the static host's option-B CSP emulation and its
// nearest-locale 404 rule (LOCAL only: whether the real host serves the
// nearest 404.html for this build is verified in 4.4, 9.17 and 9.13).
// Chromium runs every URL and the export checks; Firefox and WebKit run one
// URL per not-found body, with axe on each (story 6.9).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { expectNoBlockingViolations } from "@e2e/support/axe";
import { expectHealthyNotFound } from "@e2e/support/page-health";
import {
  CROSS_ENGINE,
  NOT_FOUND,
  REPRESENTATIVE_NOT_FOUND,
  UI,
  isRepresentative,
  onEngines,
} from "./pages";

const OUT = path.resolve(__dirname, "../../apps/site/out");

function files(dir = ""): string[] {
  return readdirSync(path.join(OUT, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const rel = path.posix.join(dir, entry.name);
      return entry.isDirectory() ? files(rel) : [rel];
    },
  );
}

for (const { path: url, locale } of NOT_FOUND) {
  const ui = UI[locale];

  test.describe(`not found ${url}`, () => {
    test(
      `answers 404 with the ${locale} body, kept after hydration`,
      onEngines(isRepresentative(url, REPRESENTATIVE_NOT_FOUND)),
      async ({ page }) => {
        // Status, lang, no CSP violation, no console error besides the own
        // 404 log (D2), URL unchanged after hydration.
        await expectHealthyNotFound(page, url, locale);
        await expect(page).toHaveTitle(ui.notFound.title);
        const main = page.getByRole("main");
        await expect(main.getByRole("heading", { level: 1 })).toHaveText(
          ui.notFound.heading,
        );
        await expect(main.getByText(ui.notFound.line)).toBeVisible();
        // The Homepage, then the Work index (story 13.2).
        await expect(main.getByRole("link")).toHaveText([
          ui.notFound.homeLink,
          ui.notFound.workLink,
        ]);
        await expect(
          main.getByRole("link", { name: ui.notFound.homeLink }),
        ).toHaveAttribute("href", routePath({ kind: "home", locale }));
        await expect(
          main.getByRole("link", { name: ui.notFound.workLink }),
        ).toHaveAttribute("href", routePath({ kind: "work_index", locale }));
        await expect(
          page.getByRole("banner").getByRole("link", { name: ui.name }),
        ).toBeVisible();
      },
    );
  });
}

// Axe on each distinct not-found body.
for (const { path: url } of REPRESENTATIVE_NOT_FOUND) {
  test(
    `not found ${url} has no serious or critical axe violations`,
    CROSS_ENGINE,
    async ({ page }) => {
      const response = await page.goto(url);
      expect(response?.status()).toBe(404);
      await expectNoBlockingViolations(page);
    },
  );
}

test.describe("the built export", () => {
  test("has a not-found body per Locale and the root one", () => {
    for (const [file, lang] of [
      ["404.html", "en"],
      ["en/404.html", "en"],
      ["uk/404.html", "uk"],
    ]) {
      const html = readFileSync(path.join(OUT, file), "utf8");
      expect(html, file).toMatch(
        new RegExp(`^<!DOCTYPE html><html lang="${lang}"[ >]`),
      );
      expect(html, file).toContain(UI[lang as "en" | "uk"].notFound.heading);
    }
    for (const dir of ["404", "en/404", "uk/404", "_not-found"]) {
      expect(existsSync(path.join(OUT, dir)), `${dir}/`).toBe(false);
    }
  });

  test("never answers the /<locale>/404/ routes with 200", async ({
    request,
  }) => {
    for (const url of ["/404/", "/en/404/", "/uk/404/", "/_not-found/"]) {
      const response = await request.get(url, { maxRedirects: 0 });
      expect(response.status(), url).toBe(404);
    }
  });

  test("holds no inline style, no CSP and no 'unsafe-inline' (SP-F3 D1)", () => {
    const all = files();
    const problems: string[] = [];
    for (const file of all) {
      const text = readFileSync(path.join(OUT, file), "latin1");
      if (text.includes("unsafe-inline"))
        problems.push(`${file}: unsafe-inline`);
      if (!file.endsWith(".html")) continue;
      // Markup only: Next's flight data inside <script> is not markup.
      const markup = text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
      if (/<style[\s>]/i.test(markup)) problems.push(`${file}: <style>`);
      if (/\sstyle=/i.test(markup)) problems.push(`${file}: style attribute`);
      if (/http-equiv="Content-Security-Policy"/i.test(text)) {
        problems.push(`${file}: a meta CSP (option B is a candidate only)`);
      }
    }
    expect(all.filter((file) => file.endsWith(".html")).length).toBeGreaterThan(
      9,
    );
    expect(problems).toEqual([]);
  });
});
