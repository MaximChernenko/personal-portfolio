// SP-7, the permanent L1 locale-routing suite (story 6.6, R3, AD-19, Owner
// Decision 10). Every browser row runs on site-chromium, site-firefox and
// site-webkit (tagged CROSS_ENGINE); the two browser-free rows (the crawler
// request and the built files) run once, on Chromium (story 6.9). Against
// the export under the static host's option-B CSP emulation (LOCAL only:
// never host verification). It covers the I/O matrix rows of the plan:
// - `/` with no or an `en` preference is English in place, `/en/` canonical;
// - a stored `uk` replaces `/` with `/uk/` while `/` has no <body>, keeping
//   query and fragment; Back skips `/` and nothing loops;
// - explicit locale URLs, the browser language, invalid and unavailable
//   storage never redirect; with JavaScript off `/` is the crawler's English
//   page.
// Story 6.7 adds the Language Switch rows: a plain activation (click or
// keyboard Enter) stores the target Locale, which `/` then follows; switching
// back stores `en`; a modified click, unavailable storage and disabled
// JavaScript store nothing, and the switch still navigates.
// Paint evidence (Owner Decision 7): the SP-F3 `pagehide` Paint Timing probe
// with its positive control. "No paint entry for `/`" means no reported
// first paint or first contentful paint on Chromium, and no reported first
// contentful paint on Firefox and WebKit, which expose no `first-paint`
// entry. The probe reads only the entries dispatched by `pagehide`: a paint
// queued but not yet reported when `/` unloads would be missed. That is
// supported, not excluded, by `/` never having a <body> and by the positive
// control (SP-F3 evidence, "Remaining uncertainty"). It is not a visual
// no-flash claim.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { captureCsp } from "@e2e/support/csp";
import { hydrated } from "@e2e/support/page-health";
import { tabKey } from "@e2e/support/keyboard";
import {
  COMPLETE_PROJECT,
  CROSS_ENGINE,
  LANGUAGE_SWITCH,
  UI,
  storedLocale,
  switchListening,
} from "./pages";

/** The canonical address of `/`: absolute, on the fixture build's origin. */
const CANONICAL = "https://site.example.test/en/";
const OUT = path.resolve(__dirname, "../../apps/site/out");
const WORK = `/en/work/${COMPLETE_PROJECT.slug}/`;
const WORK_UK = `/uk/work/${COMPLETE_PROJECT.slug}/`;
const PAGEHIDE_KEY = "__localeRoutingPagehide";

type Storage = Record<string, string>;

function storageState(origin: string, items: Storage) {
  return {
    cookies: [],
    origins: [
      {
        origin,
        localStorage: Object.entries(items).map(([name, value]) => ({
          name,
          value,
        })),
      },
    ],
  };
}

/** A context whose `localStorage` already holds `items`, as on a return visit. */
function withStored(items: Storage) {
  test.use({
    storageState: async ({ baseURL }, use) => {
      await use(storageState(new URL(baseURL!).origin, items));
    },
  });
}

interface PagehideRecord {
  url: string;
  bodyExisted: boolean;
  paint: { name: string; startTime: number }[];
  violations: string[];
}

// Installed in every document before its own scripts: at `pagehide`, the
// document's paint entries and CSP violations are kept in sessionStorage for
// the next document to read (SP-F3 probe).
function paintProbe(key: string) {
  addEventListener("pagehide", () => {
    try {
      const list = JSON.parse(sessionStorage.getItem(key) || "[]");
      list.push({
        url: location.pathname + location.search + location.hash,
        bodyExisted: document.body !== null,
        paint: performance
          .getEntriesByType("paint")
          .map((entry) => ({ name: entry.name, startTime: entry.startTime })),
        violations:
          (window as { __cspViolations?: string[] }).__cspViolations ?? [],
      });
      sessionStorage.setItem(key, JSON.stringify(list));
    } catch {
      // A missing record fails the test that looks for it.
    }
  });
}

async function pagehideRecord(
  page: Page,
  url: string,
): Promise<PagehideRecord | undefined> {
  const records: PagehideRecord[] = await page.evaluate(
    (key) => JSON.parse(sessionStorage.getItem(key) || "[]"),
    PAGEHIDE_KEY,
  );
  return records.find((record) => record.url === url);
}

function pathWithQuery(page: Page): string {
  const url = new URL(page.url());
  return url.pathname + url.search + url.hash;
}

function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

/** `/` as English in place: no redirect, `lang="en"`, `/en/` canonical. */
async function expectEnglishInPlace(page: Page, url: string): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { level: 1, name: UI.en.name }),
  ).toBeVisible();
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
    "href",
    CANONICAL,
  );
  expect(pathWithQuery(page), "no redirect").toBe(url);
}

test.describe("no stored preference", CROSS_ENGINE, () => {
  test("/ is English in place with the /en/ canonical", async ({ page }) => {
    const csp = await captureCsp(page);
    const pageErrors = errorsOf(page);
    await page.goto("/", { waitUntil: "load" });
    await hydrated(page);
    await expectEnglishInPlace(page, "/");
    expect(await csp.delivered(), "emulated meta CSP").toBe(true);
    expect(await csp.violations(), "CSP violations").toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test.describe("browser language uk-UA", () => {
    test.use({ locale: "uk-UA" });

    test("/ stays English: the browser language is never an input", async ({
      page,
    }) => {
      await page.goto("/", { waitUntil: "load" });
      expect(await page.evaluate(() => navigator.language)).toBe("uk-UA");
      await hydrated(page);
      await expectEnglishInPlace(page, "/");
    });
  });

  test("paint-probe positive control: the probe records a paint of /", async ({
    page,
  }) => {
    await page.addInitScript(paintProbe, PAGEHIDE_KEY);
    await page.goto("/", { waitUntil: "load" });
    await page.waitForFunction(
      () => performance.getEntriesByName("first-contentful-paint").length > 0,
    );
    await page.goto("/en/", { waitUntil: "load" });
    const record = await pagehideRecord(page, "/");
    expect(record, "pagehide record of /").toBeDefined();
    expect(record!.bodyExisted).toBe(true);
    expect(
      record!.paint.find((entry) => entry.name === "first-contentful-paint")
        ?.startTime,
      "first-contentful-paint in the record",
    ).toBeGreaterThan(0);
  });
});

test.describe("stored en", CROSS_ENGINE, () => {
  withStored({ locale: "en" });

  test("/ is English in place", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await hydrated(page);
    await expectEnglishInPlace(page, "/");
  });
});

test.describe("stored uk", CROSS_ENGINE, () => {
  withStored({ locale: "uk" });

  test("/?q=1#f is replaced by /uk/?q=1#f with no paint entry for /", async ({
    page,
  }) => {
    const csp = await captureCsp(page);
    const pageErrors = errorsOf(page);
    await page.addInitScript(paintProbe, PAGEHIDE_KEY);
    await page.goto("/?q=1#f", { waitUntil: "load" });
    await page.waitForURL((url) => url.pathname === "/uk/");
    await hydrated(page);
    expect(pathWithQuery(page)).toBe("/uk/?q=1#f");
    await expect(page.locator("html")).toHaveAttribute("lang", "uk");
    await expect(
      page.getByRole("heading", { level: 1, name: UI.uk.name }),
    ).toBeVisible();

    const record = await pagehideRecord(page, "/?q=1#f");
    expect(record, "pagehide record of /").toBeDefined();
    expect(record!.bodyExisted, "/ never had a body").toBe(false);
    expect(record!.paint, "paint entries of /").toEqual([]);
    expect(record!.violations, "CSP violations on /").toEqual([]);
    expect(await csp.violations(), "CSP violations on /uk/").toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("/index.html is locale-less too", async ({ page }) => {
    await page.goto("/index.html", { waitUntil: "load" });
    await page.waitForURL((url) => url.pathname === "/uk/");
    expect(pathWithQuery(page)).toBe("/uk/");
  });

  test("Back skips / and Forward returns, with no loop", async ({ page }) => {
    const at = (expected: string) => (url: URL) =>
      url.pathname + url.search + url.hash === expected;
    await page.goto(WORK, { waitUntil: "load" });
    await hydrated(page);
    await page.goto("/?q=1#f", { waitUntil: "load" });
    await page.waitForURL(at("/uk/?q=1#f"));
    await hydrated(page);

    // Back leaves /uk/ for the page before /: the replaced / has no entry.
    await page.goBack();
    await page.waitForURL(at(WORK));
    await hydrated(page);
    await page.goForward();
    await page.waitForURL(at("/uk/?q=1#f"));
    await hydrated(page);
    await page.goBack();
    await page.waitForURL(at(WORK));
    await hydrated(page);
    // Nothing on the explicit URL sends the visitor anywhere.
    await page.waitForTimeout(300);
    expect(pathWithQuery(page), "no loop").toBe(WORK);
  });

  for (const url of ["/en/", WORK]) {
    test(`the explicit URL ${url} wins: English, no redirect`, async ({
      page,
    }) => {
      await page.goto(url, { waitUntil: "load" });
      await hydrated(page);
      expect(pathWithQuery(page)).toBe(url);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    });
  }

  test.describe("with JavaScript disabled (PRD-H8)", () => {
    test.use({
      javaScriptEnabled: false,
      // Playwright's Firefox cannot seed localStorage into a context with
      // JavaScript disabled (context creation hangs), so Firefox runs this
      // row without the stored value. With no script running, the stored
      // value cannot change the result on any engine.
      storageState: async ({ baseURL, browserName }, use) => {
        await use(
          browserName === "firefox"
            ? undefined
            : storageState(new URL(baseURL!).origin, { locale: "uk" }),
        );
      },
    });

    test("/ is English with the /en/ canonical", async ({ page }) => {
      await page.goto("/", { waitUntil: "load" });
      await expectEnglishInPlace(page, "/");
    });
  });

  test("unavailable storage: no redirect and no page error", async ({
    page,
  }) => {
    // `uk` is stored, but the getter throws, as in a blocked context.
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("The operation is insecure.", "SecurityError");
        },
      });
    });
    const pageErrors = errorsOf(page);
    await page.goto("/", { waitUntil: "load" });
    await hydrated(page);
    await expectEnglishInPlace(page, "/");
    expect(pageErrors).toEqual([]);
  });
});

test.describe("stored invalid value", CROSS_ENGINE, () => {
  withStored({ locale: "fr" });

  test("/ is English in place, with no page error", async ({ page }) => {
    const pageErrors = errorsOf(page);
    await page.goto("/", { waitUntil: "load" });
    await hydrated(page);
    await expectEnglishInPlace(page, "/");
    expect(pageErrors).toEqual([]);
  });
});

test(
  "a preference stored in an earlier session redirects /",
  CROSS_ENGINE,
  async ({ browser, baseURL }) => {
    // Session 1 stores the choice (as 6.7's Language Switch will); session 2
    // starts a new context from the saved state.
    const first = await browser.newContext({ baseURL });
    const firstPage = await first.newPage();
    await firstPage.goto("/en/");
    await firstPage.evaluate(() => localStorage.setItem("locale", "uk"));
    const saved = await first.storageState();
    await first.close();

    const second = await browser.newContext({ baseURL, storageState: saved });
    const page = await second.newPage();
    await page.goto("/", { waitUntil: "load" });
    await page.waitForURL((url) => url.pathname === "/uk/");
    await expect(page.locator("html")).toHaveAttribute("lang", "uk");
    await second.close();
  },
);

test("the crawler gets / as English with the /en/ canonical", async ({
  request,
}) => {
  const response = await request.get("/", {
    headers: { "accept-language": "uk-UA,uk;q=0.9" },
  });
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toMatch(/^<!DOCTYPE html><html lang="en"[ >]/);
  expect(html).toContain(`<link rel="canonical" href="${CANONICAL}"/>`);
  expect(html).toContain(UI.en.name);
});

test("only the locale-less index.html carries the locale script, before <body>", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(path.join(OUT, dir), {
      withFileTypes: true,
    })) {
      const rel = path.posix.join(dir, entry.name);
      if (entry.isDirectory() && rel !== "_next") walk(rel);
      else if (entry.name.endsWith(".html")) files.push(rel);
    }
  };
  walk("");
  const marker = "localStorage.getItem('locale')";
  const holders = files.filter((file) =>
    readFileSync(path.join(OUT, file), "utf8").includes(marker),
  );
  expect(holders).toEqual(["index.html"]);

  const html = readFileSync(path.join(OUT, "index.html"), "utf8");
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attributes]) => !/\bsrc=/.test(attributes))
    .map((match) => ({ text: match[2], at: match.index }));
  // The locale script is the document's first inline script: a classic
  // <script> in <head>. (Next's flight data repeats its text as a prop.)
  expect(inline[0].text.startsWith("(function(){try{var s=null;")).toBe(true);
  expect(inline[0].text).toContain(marker);
  expect(inline[0].at).toBeLessThan(html.indexOf("</head>"));
  expect(html.slice(inline[0].at, inline[0].at + 8)).toBe("<script>");
});

// Story 6.7: the Language Switch writes the preference the `/` script reads.
test.describe("the Language Switch", CROSS_ENGINE, () => {
  test("remembered: УКР stores uk and / then opens /uk/", async ({ page }) => {
    const csp = await captureCsp(page);
    const pageErrors = errorsOf(page);
    await page.goto(WORK, { waitUntil: "load" });
    await switchListening(page);
    expect(await storedLocale(page)).toBeNull();
    await page.locator(LANGUAGE_SWITCH).click();
    await page.waitForURL((url) => url.pathname === WORK_UK);
    expect(await storedLocale(page)).toBe("uk");

    await page.goto("/", { waitUntil: "load" });
    await page.waitForURL((url) => url.pathname === "/uk/");
    await expect(page.locator("html")).toHaveAttribute("lang", "uk");
    expect(await csp.violations(), "CSP violations").toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test.describe("switch back", () => {
    withStored({ locale: "uk" });

    test("EN stores en and / then stays English", async ({ page }) => {
      await page.goto(WORK_UK, { waitUntil: "load" });
      await switchListening(page);
      await page.locator(LANGUAGE_SWITCH).click();
      await page.waitForURL((url) => url.pathname === WORK);
      expect(await storedLocale(page)).toBe("en");

      await page.goto("/", { waitUntil: "load" });
      await hydrated(page);
      await expectEnglishInPlace(page, "/");
    });
  });

  test("keyboard Enter stores the choice like a click", async ({
    page,
    browserName,
  }) => {
    await page.goto("/en/", { waitUntil: "load" });
    await switchListening(page);
    const link = page.locator(LANGUAGE_SWITCH);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press(tabKey(browserName));
      if (await link.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await page.waitForURL((url) => url.pathname === "/uk/");
    expect(await storedLocale(page)).toBe("uk");
  });

  test("a modified click or another button stores nothing", async ({
    page,
  }) => {
    await page.goto("/en/", { waitUntil: "load" });
    await switchListening(page);
    const results = await page.evaluate((selector) => {
      const link = document.querySelector(selector)!;
      // Cancel each navigation after the island's listener has run.
      const cancel = (event: Event) => event.preventDefault();
      window.addEventListener("click", cancel);
      const outcome = (init: MouseEventInit) => {
        localStorage.removeItem("locale");
        link.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true, ...init }),
        );
        return localStorage.getItem("locale");
      };
      const rows = {
        ctrl: outcome({ ctrlKey: true }),
        meta: outcome({ metaKey: true }),
        shift: outcome({ shiftKey: true }),
        alt: outcome({ altKey: true }),
        middle: outcome({ button: 1 }),
        // Positive control: the same dispatch without a modifier stores.
        plain: outcome({}),
      };
      window.removeEventListener("click", cancel);
      return rows;
    }, LANGUAGE_SWITCH);
    expect(results).toEqual({
      ctrl: null,
      meta: null,
      shift: null,
      alt: null,
      middle: null,
      plain: "uk",
    });
  });

  test("unavailable storage: navigates, stores nothing, no page error", async ({
    page,
  }) => {
    // Every write throws, as in a blocked or full storage; writes are counted.
    await page.addInitScript(() => {
      const counted = window as { __localeWrites?: number };
      counted.__localeWrites = 0;
      Storage.prototype.setItem = function () {
        counted.__localeWrites! += 1;
        throw new DOMException(
          "The quota has been exceeded.",
          "QuotaExceededError",
        );
      };
    });
    const pageErrors = errorsOf(page);
    await page.goto(WORK, { waitUntil: "load" });
    await hydrated(page);
    // The island tries (and fails) to write on a probe click.
    await page.waitForFunction((selector) => {
      const cancel = (event: Event) => event.preventDefault();
      window.addEventListener("click", cancel);
      document
        .querySelector(selector)!
        .dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        );
      window.removeEventListener("click", cancel);
      return ((window as { __localeWrites?: number }).__localeWrites ?? 0) > 0;
    }, LANGUAGE_SWITCH);
    await page.locator(LANGUAGE_SWITCH).click();
    await page.waitForURL((url) => url.pathname === WORK_UK);
    expect(await storedLocale(page)).toBeNull();
    expect(pageErrors).toEqual([]);
  });

  test.describe("with JavaScript disabled (PRD-H8)", () => {
    test.use({ javaScriptEnabled: false });

    test("the switch navigates and stores nothing", async ({
      page,
      context,
    }) => {
      await page.goto(WORK, { waitUntil: "load" });
      await page.locator(LANGUAGE_SWITCH).click();
      await page.waitForURL((url) => url.pathname === WORK_UK);
      await expect(page.locator("html")).toHaveAttribute("lang", "uk");
      const { origins } = await context.storageState();
      expect(origins.flatMap((o) => o.localStorage)).toEqual([]);
    });
  });
});
