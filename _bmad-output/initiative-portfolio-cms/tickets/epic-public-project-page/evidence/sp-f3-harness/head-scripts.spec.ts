// SP-F3 matrix (LOCAL evidence only): the theme and locale head scripts in the
// real apps/site export (head-scripts.patch), under the no-CSP control and
// option B, on every Playwright engine. Each row is appended to
// results/<engine>/<variant>.jsonl before it is asserted, so failures are
// recorded, never hidden; report.mjs merges the rows into results.json.
//
// A check is true (met), false (failed) or null (inconclusive). A row passes
// only when every check is true: a missing, unsupported or zero FCP entry is
// null, never a pass. "Ran while <body> was null" is recorded beside FCP as
// support, never as a replacement for it.
import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page, type Response } from "@playwright/test";

const VARIANTS = [
  { variant: "none", port: 3301 },
  { variant: "B", port: 3302 },
] as const;
type Variant = (typeof VARIANTS)[number]["variant"];
const WORK = "/en/work/fixture-complete-project/";
const PAGEHIDE_KEY = "__spf3_pagehide";
const CHARSET = '<meta charSet="utf-8"/>';
const META_CSP = '<meta http-equiv="Content-Security-Policy" content="';

type Check = boolean | null;
type Checks = Record<string, Check>;
type Head = {
  theme?: {
    ranAt: number;
    bodyWasNull: boolean;
    value: string;
    source: string;
    stored: string | null;
    lang: string;
    error: string | null;
    failed?: string;
  };
  locale?: {
    ranAt: number;
    bodyWasNull: boolean;
    value: string | null;
    stored: string | null;
    redirect: boolean;
    error: string | null;
    failed?: string;
  };
};
type Violation = { directive: string; blocked: string; sample: string };
type Mutation = { attr: string; old: string | null; value: string | null; hydrated: boolean };
type PagehideRecord = {
  url: string;
  persisted: boolean;
  readyState: string;
  bodyExisted: boolean;
  paint: { name: string; startTime: number }[];
  head: Head | null;
  violations: Violation[];
};

function record(engine: string, variant: string, row: Record<string, unknown>) {
  const dir = path.join(__dirname, "results", engine);
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, `${variant}.jsonl`), JSON.stringify(row) + "\n");
}

function storage(origin: string, items: Record<string, string>) {
  return {
    cookies: [],
    origins: [{ origin, localStorage: Object.entries(items).map(([name, value]) => ({ name, value })) }],
  };
}

// Installed in every document before its own scripts: CSP violation events,
// every change to data-theme or lang on <html>, and a pagehide record (paint
// entries at unload) kept in sessionStorage so the next document can read it.
function probe(key: string) {
  const w = window as unknown as {
    __spf3Probe: { violations: Violation[]; mutations: Mutation[] };
    __spf3?: Head;
  };
  const p = (w.__spf3Probe = { violations: [] as Violation[], mutations: [] as Mutation[] });
  document.addEventListener("securitypolicyviolation", (e) => {
    p.violations.push({
      directive: e.effectiveDirective || e.violatedDirective,
      blocked: e.blockedURI,
      sample: (e.sample || "").slice(0, 60),
    });
  });
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.target !== document.documentElement || !r.attributeName) continue;
      p.mutations.push({
        attr: r.attributeName,
        old: r.oldValue,
        value: document.documentElement.getAttribute(r.attributeName),
        hydrated: document.documentElement.dataset.hydrated === "1",
      });
    }
  }).observe(document, {
    subtree: true,
    attributes: true,
    attributeOldValue: true,
    attributeFilter: ["data-theme", "lang"],
  });
  addEventListener("pagehide", (e) => {
    try {
      const list = JSON.parse(sessionStorage.getItem(key) || "[]");
      list.push({
        url: location.pathname + location.search + location.hash,
        persisted: e.persisted,
        readyState: document.readyState,
        bodyExisted: document.body !== null,
        paint: performance.getEntriesByType("paint").map((x) => ({ name: x.name, startTime: x.startTime })),
        head: w.__spf3 ?? null,
        violations: p.violations,
      });
      sessionStorage.setItem(key, JSON.stringify(list));
    } catch {
      // a missing record makes the paint check inconclusive
    }
  });
}

// Unavailable storage: the localStorage getter throws, as in a blocked or
// sandboxed context.
function blockLocalStorage() {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("The operation is insecure.", "SecurityError");
    },
  });
}

function capture(page: Page) {
  let c = { consoleErrors: [] as string[], consoleCsp: [] as string[], pageErrors: [] as string[] };
  page.on("console", (m) => {
    const text = m.text().slice(0, 240);
    if (/content.security.policy/i.test(text)) c.consoleCsp.push(text);
    if (m.type() === "error") c.consoleErrors.push(`${text} @ ${m.location().url}`);
  });
  page.on("pageerror", (e) => c.pageErrors.push(e.message.slice(0, 240)));
  return {
    take() {
      const out = c;
      c = { consoleErrors: [], consoleCsp: [], pageErrors: [] };
      return out;
    },
  };
}
type Capture = ReturnType<typeof capture>;

// A page Response or an APIResponse (page.request): both expose text() and headers().
type BodySource = { text(): Promise<string>; headers(): Record<string, string> };

async function bodyInfo(response: BodySource | null) {
  const html = response ? await response.text().catch(() => null) : null;
  const cspHeader = response?.headers()["content-security-policy"] ?? null;
  if (html === null) {
    return { cspHeader, metaCspChars: null, metaHasScriptSrc: null, metaFollowsCharset: null, metaBeforeScripts: null };
  }
  const meta = html.indexOf(META_CSP);
  const firstScript = html.indexOf("<script");
  const metaContent = meta === -1 ? null : html.slice(meta + META_CSP.length, html.indexOf('"', meta + META_CSP.length));
  return {
    cspHeader,
    metaCspChars: metaContent?.length ?? 0,
    metaHasScriptSrc: metaContent ? /script-src/.test(metaContent) : false,
    metaFollowsCharset: meta !== -1 && meta === html.indexOf(CHARSET) + CHARSET.length,
    metaBeforeScripts: meta !== -1 && (firstScript === -1 || meta < firstScript),
  };
}

async function observe(page: Page) {
  await page
    .waitForFunction(() => document.documentElement.dataset.hydrated === "1", null, { timeout: 10_000 })
    .catch(() => undefined);
  await page
    .waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0, null, {
      timeout: 5_000,
    })
    .catch(() => undefined);
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const w = window as unknown as {
      __spf3Probe?: { violations: Violation[]; mutations: Mutation[] };
      __spf3?: Head;
    };
    return {
      url: location.pathname + location.search + location.hash,
      head: w.__spf3 ?? null,
      violations: w.__spf3Probe?.violations ?? null,
      mutations: w.__spf3Probe?.mutations ?? null,
      dataTheme: document.documentElement.getAttribute("data-theme"),
      lang: document.documentElement.getAttribute("lang"),
      hydrated: document.documentElement.dataset.hydrated === "1",
      fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
      paint: performance.getEntriesByType("paint").map((x) => x.name),
      // Next's default not-found body (apps/site has no custom one yet).
      notFoundHeading: document.querySelector(".next-error-h1")?.textContent ?? null,
    };
  });
}

type Load = Awaited<ReturnType<typeof observe>> &
  Awaited<ReturnType<typeof bodyInfo>> &
  ReturnType<Capture["take"]> & { status: number | null; label: string };

async function load(page: Page, cap: Capture, label: string, nav: () => Promise<Response | null>): Promise<Load> {
  cap.take();
  const response = await nav();
  const body = await bodyInfo(response);
  const seen = await observe(page);
  return { label, status: response?.status() ?? null, ...body, ...seen, ...cap.take() };
}

const validFcp = (fcp: unknown): fcp is number => typeof fcp === "number" && fcp > 0;
// null when the engine reported no usable FCP: never a pass.
function beforeFcp(ranAt: number | undefined, fcp: number | null): Check {
  if (!validFcp(fcp)) return null;
  return typeof ranAt === "number" && ranAt < fcp;
}

type BodyInfo = Awaited<ReturnType<typeof bodyInfo>>;

// B: the meta policy (with script-src) directly follows the charset meta and
// precedes every script, and no header carries script-src. Control: no CSP.
function cspDeliveryOk(variant: Variant, b: BodyInfo): boolean {
  return variant === "B"
    ? b.metaFollowsCharset === true &&
        b.metaBeforeScripts === true &&
        b.metaHasScriptSrc === true &&
        !/script-src/.test(b.cspHeader ?? "")
    : b.metaCspChars === 0 && b.cspHeader === null;
}

// The assertions every page carries.
function pageChecks(variant: Variant, l: Load): Checks {
  const t = l.head?.theme;
  const lo = l.head?.locale;
  const themeMutations = (l.mutations ?? []).filter((m) => m.attr === "data-theme");
  const langMutations = (l.mutations ?? []).filter((m) => m.attr === "lang");
  return {
    headScriptsRan: Boolean(t && !t.failed && lo && !lo.failed),
    headScriptsBeforeBody: Boolean(t?.bodyWasNull && lo?.bodyWasNull),
    noCspViolations: l.violations !== null && l.violations.length === 0 && l.consoleCsp.length === 0,
    cspDelivery: cspDeliveryOk(variant, l),
    hydrated: l.hydrated,
    noConsoleErrors: l.consoleErrors.length === 0,
    noPageErrors: l.pageErrors.length === 0,
    // One data-theme write (the head script's), nothing after it.
    dataThemeUnchanged: Boolean(
      t && l.dataTheme === t.value && themeMutations.length === 1 && themeMutations[0].value === t.value,
    ),
    langUnchanged: l.lang === "en" && t?.lang === "en" && langMutations.length === 0,
  };
}

function prefixed(prefix: string, checks: Checks): Checks {
  return Object.fromEntries(Object.entries(checks).map(([k, v]) => [`${prefix}.${k}`, v]));
}

function finish(
  engine: string,
  browserVersion: string,
  variant: Variant,
  row: string,
  data: Record<string, unknown>,
  checks: Checks,
) {
  const failed = Object.keys(checks).filter((k) => checks[k] === false);
  const inconclusive = Object.keys(checks).filter((k) => checks[k] === null);
  const outcome = failed.length ? "fail" : inconclusive.length ? "inconclusive" : "pass";
  record(engine, variant, { row, variant, engine, browserVersion, outcome, failed, inconclusive, checks, ...data });
  expect
    .soft(outcome, `${row}: failed [${failed.join(", ")}] inconclusive [${inconclusive.join(", ")}]`)
    .toBe("pass");
}

// Strips the bulky fields a row does not need to keep.
const slim = (l: Load) => ({
  label: l.label,
  url: l.url,
  status: l.status,
  head: l.head,
  fcp: l.fcp,
  paint: l.paint,
  dataTheme: l.dataTheme,
  lang: l.lang,
  hydrated: l.hydrated,
  mutations: l.mutations,
  violations: l.violations,
  consoleCsp: l.consoleCsp,
  consoleErrors: l.consoleErrors,
  pageErrors: l.pageErrors,
  cspHeader: l.cspHeader,
  metaCspChars: l.metaCspChars,
  metaFollowsCharset: l.metaFollowsCharset,
  metaBeforeScripts: l.metaBeforeScripts,
});

for (const { variant, port } of VARIANTS) {
  const base = `http://127.0.0.1:${port}`;

  test.describe(`${variant}: stored theme`, () => {
    // System dark, stored light: data-theme=light can only come from storage.
    test.use({ colorScheme: "dark", storageState: storage(base, { theme: "light" }) });
    for (const p of ["/", WORK]) {
      test(`${variant} stored theme ${p}`, async ({ page, browserName, browser }) => {
        const cap = capture(page);
        await page.addInitScript(probe, PAGEHIDE_KEY);
        const first = await load(page, cap, "first load", () => page.goto(base + p, { waitUntil: "load" }));
        const reload = await load(page, cap, "reload", () => page.reload({ waitUntil: "load" }));
        const checks: Checks = {};
        for (const [name, l] of [
          ["first", first],
          ["reload", reload],
        ] as const) {
          Object.assign(
            checks,
            prefixed(name, {
              ...pageChecks(variant, l),
              status200: l.status === 200,
              storedThemeApplied: l.head?.theme?.value === "light" && l.head?.theme?.source === "stored",
              themeBeforeFcp: beforeFcp(l.head?.theme?.ranAt, l.fcp),
              lightAfterHydration: l.hydrated && l.dataTheme === "light",
            }),
          );
        }
        finish(browserName, browser.version(), variant, `stored-theme ${p}`, { path: p, loads: [first, reload].map(slim) }, checks);
      });
    }
  });

  for (const scheme of ["light", "dark"] as const) {
    test.describe(`${variant}: system theme ${scheme}`, () => {
      test.use({ colorScheme: scheme });
      test(`${variant} system theme ${scheme}`, async ({ page, browserName, browser }) => {
        const cap = capture(page);
        await page.addInitScript(probe, PAGEHIDE_KEY);
        const l = await load(page, cap, "load", () => page.goto(`${base}/`, { waitUntil: "load" }));
        const checks: Checks = {
          ...pageChecks(variant, l),
          status200: l.status === 200,
          followsSystem: l.dataTheme === scheme && l.head?.theme?.source === "system",
        };
        finish(browserName, browser.version(), variant, `system-theme ${scheme}`, { path: "/", loads: [slim(l)] }, checks);
      });
    });
  }

  // Both fallback rows run with a dark system theme, so a stored or default
  // light value would be visible.
  test.describe(`${variant}: invalid storage`, () => {
    test.use({ colorScheme: "dark", storageState: storage(base, { theme: "blue", locale: "fr" }) });
    test(`${variant} invalid storage`, async ({ page, browserName, browser }) => {
      const cap = capture(page);
      await page.addInitScript(probe, PAGEHIDE_KEY);
      const l = await load(page, cap, "load", () => page.goto(`${base}/`, { waitUntil: "load" }));
      const checks: Checks = {
        ...pageChecks(variant, l),
        status200: l.status === 200,
        systemFallback: l.dataTheme === "dark" && l.head?.theme?.source === "system",
        noRedirect: l.url === "/" && l.head?.locale?.redirect === false && l.head?.locale?.value === null,
        storedValuesSeen: l.head?.theme?.stored === "blue" && l.head?.locale?.stored === "fr",
      };
      finish(browserName, browser.version(), variant, "invalid-storage", { path: "/", loads: [slim(l)] }, checks);
    });
  });

  test.describe(`${variant}: unavailable storage`, () => {
    // Valid values are stored, but the getter throws: a working guard ignores
    // them (system theme, no redirect).
    test.use({ colorScheme: "dark", storageState: storage(base, { theme: "light", locale: "uk" }) });
    test(`${variant} unavailable storage`, async ({ page, browserName, browser }) => {
      const cap = capture(page);
      await page.addInitScript(blockLocalStorage);
      await page.addInitScript(probe, PAGEHIDE_KEY);
      const l = await load(page, cap, "load", () => page.goto(`${base}/`, { waitUntil: "load" }));
      const checks: Checks = {
        ...pageChecks(variant, l),
        status200: l.status === 200,
        systemFallback: l.dataTheme === "dark" && l.head?.theme?.source === "system",
        noRedirect: l.url === "/" && l.head?.locale?.redirect === false && l.head?.locale?.value === null,
        getterThrew: /SecurityError/.test(l.head?.theme?.error ?? "") && /SecurityError/.test(l.head?.locale?.error ?? ""),
      };
      finish(browserName, browser.version(), variant, "unavailable-storage", { path: "/", loads: [slim(l)] }, checks);
    });
  });

  test.describe(`${variant}: paint-probe control`, () => {
    test(`${variant} paint-probe control`, async ({ page, browserName, browser }) => {
      const cap = capture(page);
      await page.addInitScript(probe, PAGEHIDE_KEY);
      const l = await load(page, cap, "load /", () => page.goto(`${base}/`, { waitUntil: "load" }));
      await page.goto(base + WORK, { waitUntil: "load" });
      const records: PagehideRecord[] = await page.evaluate(
        (k) => JSON.parse(sessionStorage.getItem(k) || "[]"),
        PAGEHIDE_KEY,
      );
      const rec = records.find((r) => r.url === "/") ?? null;
      const fcpInRecord = rec?.paint.find((x) => x.name === "first-contentful-paint")?.startTime;
      const checks: Checks = {
        ...pageChecks(variant, l),
        status200: l.status === 200,
        pagehideRecorded: rec !== null,
        fcpInPagehideRecord: rec ? validFcp(fcpInRecord) : null,
      };
      finish(browserName, browser.version(), variant, "paint-probe-control", { path: "/", loads: [slim(l)], pagehide: rec }, checks);
    });
  });

  test.describe(`${variant}: stored uk, locale-less`, () => {
    test.use({ storageState: storage(base, { locale: "uk" }) });
    test(`${variant} stored uk redirects /?q=1#f`, async ({ page, browserName, browser }) => {
      const cap = capture(page);
      await page.addInitScript(probe, PAGEHIDE_KEY);
      let gotoError: string | null = null;
      await page.goto(`${base}/?q=1#f`, { waitUntil: "load" }).catch((e: Error) => {
        gotoError = e.message.slice(0, 200);
      });
      await page
        .waitForURL((u) => u.pathname === "/uk/" && u.search === "?q=1" && u.hash === "#f", { timeout: 10_000 })
        .catch(() => undefined);
      await page.waitForLoadState("load").catch(() => undefined);
      // The destination stands in for 6.6's /uk/ page (here the root 404
      // body): recorded as data, not judged by this row.
      const destination = await observe(page);
      const errors = cap.take();
      const records: PagehideRecord[] = await page.evaluate(
        (k) => JSON.parse(sessionStorage.getItem(k) || "[]"),
        PAGEHIDE_KEY,
      );
      const rec = records.find((r) => r.url === "/?q=1#f") ?? null;
      const finalUrl = new URL(page.url());
      const locale = rec?.head?.locale;
      // The / document's own body, fetched again (the navigation's response
      // is superseded by the redirect), for the every-page CSP delivery rule.
      const rootBody = await bodyInfo(await page.request.get(`${base}/?q=1`));
      // Console errors located in the / document (destination errors belong to
      // 6.6's /uk/ page). An error without a parseable location counts against /.
      const rootConsoleErrors = errors.consoleErrors.filter((m) => {
        try {
          return new URL(m.slice(m.lastIndexOf(" @ ") + 3)).pathname === "/";
        } catch {
          return true;
        }
      });
      const checks: Checks = {
        replacedToUkWithQueryAndHash: finalUrl.pathname + finalUrl.search + finalUrl.hash === "/uk/?q=1#f",
        redirectDecidedBeforeBody: Boolean(locale && !locale.failed && locale.redirect && locale.bodyWasNull),
        pagehideRecorded: rec !== null,
        // Any paint entry of the / document before pagehide is a paint.
        noPaintBeforePagehide: rec ? rec.paint.length === 0 : null,
        noCspViolationsOnRoot: rec ? rec.violations.length === 0 : null,
        noPageErrors: errors.pageErrors.length === 0,
        noConsoleErrorsOnRoot: rootConsoleErrors.length === 0,
        cspDeliveryOnRoot: cspDeliveryOk(variant, rootBody),
      };
      finish(
        browserName,
        browser.version(),
        variant,
        "stored-uk-locale-less",
        {
          path: "/?q=1#f",
          gotoError,
          finalUrl: finalUrl.pathname + finalUrl.search + finalUrl.hash,
          pagehide: rec,
          rootBody,
          rootConsoleErrors,
          historyLength: await page.evaluate(() => history.length),
          errors,
          destination: {
            url: destination.url,
            hydrated: destination.hydrated,
            violations: destination.violations,
            dataTheme: destination.dataTheme,
            notFoundHeading: destination.notFoundHeading,
          },
        },
        checks,
      );
    });
  });

  test.describe(`${variant}: stored uk, explicit URL`, () => {
    test.use({ storageState: storage(base, { locale: "uk" }) });
    test(`${variant} stored uk keeps ${WORK}`, async ({ page, browserName, browser }) => {
      const cap = capture(page);
      await page.addInitScript(probe, PAGEHIDE_KEY);
      const l = await load(page, cap, "load", () => page.goto(base + WORK, { waitUntil: "load" }));
      const checks: Checks = {
        ...pageChecks(variant, l),
        status200: l.status === 200,
        noRedirect: l.url === WORK && l.head?.locale?.redirect === false && l.head?.locale?.value === "uk",
        localeDecisionBeforeFcp: beforeFcp(l.head?.locale?.ranAt, l.fcp),
      };
      finish(browserName, browser.version(), variant, "stored-uk-explicit-url", { path: WORK, loads: [slim(l)] }, checks);
    });
  });

  test.describe(`${variant}: 404 body`, () => {
    test(`${variant} 404 body /x`, async ({ page, browserName, browser }) => {
      const cap = capture(page);
      await page.addInitScript(probe, PAGEHIDE_KEY);
      const l = await load(page, cap, "load", () => page.goto(`${base}/x`, { waitUntil: "load" }));
      const checks: Checks = {
        ...pageChecks(variant, l),
        status404: l.status === 404,
        notFoundBody: l.notFoundHeading === "404",
      };
      // Not a check: whether every console error is the browser's own network
      // log of this document's intended 404 status (Chromium and WebKit log it).
      const ownStatusLog = `Failed to load resource: the server responded with a status of 404 (Not Found) @ ${base}/x`;
      const consoleErrorsBesidesOwnStatusLog = l.consoleErrors.filter((m) => m !== ownStatusLog);
      finish(
        browserName,
        browser.version(),
        variant,
        "404-body /x",
        { path: "/x", loads: [slim(l)], consoleErrorsBesidesOwnStatusLog },
        checks,
      );
    });
  });
}
